const { Pool } = require('pg');
require('dotenv').config();

// Configurar la conexión desde variable de entorno o valores locales
const connectionConfig = {
  connectionString: process.env.DATABASE_URL || `postgresql://${process.env.DB_USER || 'postgres'}:${process.env.DB_PASSWORD || 'password'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'gastos_db'}`,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 5,                         // Reducir más para Render free tier
  min: 0,                         // Permitir 0 conexiones mínimas
  idleTimeoutMillis: 60000,       // 60 segundos antes de cerrar conexión idle
  connectionTimeoutMillis: 20000, // 20 segundos para conectar (DB puede estar dormida)
  statement_timeout: 30000,       // 30 segundos para queries
  query_timeout: 30000,           // 30 segundos timeout general
  keepAlive: true,                // Mantener conexión viva
  keepAliveInitialDelayMillis: 10000 // 10 segundos para keepalive
};

console.log('📦 Inicializando conexión a PostgreSQL...');
if (process.env.DATABASE_URL) {
  console.log('✅ Usando DATABASE_URL de variables de entorno');
} else {
  console.log('⚠️  DATABASE_URL no configurado, usando valores locales');
}

const pool = new Pool(connectionConfig);

pool.on('error', (err) => {
  console.error('❌ Error inesperado en la conexión a PostgreSQL:', err.message);
});

pool.on('connect', () => {
  console.log('✅ Conexión a PostgreSQL establecida');
});

// Verificar conexión inicial
pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ Error al conectar a la base de datos:', err.message);
    console.error('Stack:', err.stack);
  } else {
    console.log('✅ Conexión inicial a PostgreSQL verificada');
    release();
  }
});

// Función para inicializar la tabla
async function initDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS operaciones (
        id SERIAL PRIMARY KEY,
        fecha TEXT NOT NULL,
        tipo TEXT NOT NULL,
        cantidad REAL NOT NULL,
        info TEXT,
        categoria TEXT,
        usuario TEXT,
        cuenta TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabla operaciones lista');
    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS presupuestos (
        id SERIAL PRIMARY KEY,
        mes TEXT NOT NULL,
        categoria TEXT NOT NULL,
        cantidad REAL NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(mes, categoria)
      );
    `);
    console.log('Tabla presupuestos lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS calendar_events (
        id SERIAL PRIMARY KEY,
        nombre TEXT NOT NULL,
        dia_mes INTEGER NOT NULL CHECK (dia_mes >= 1 AND dia_mes <= 31),
        cantidad_min REAL NOT NULL,
        cantidad_max REAL,
        categoria TEXT NOT NULL,
        recurrencia JSONB NOT NULL,
        activo BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabla calendar_events lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS dismissed_warnings (
        id SERIAL PRIMARY KEY,
        evento_id INTEGER NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
        mes_ano TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(evento_id, mes_ano)
      );
    `);
    console.log('Tabla dismissed_warnings lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(100) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabla users lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_accounts (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        account_name VARCHAR(50) NOT NULL,
        account_type VARCHAR(20) DEFAULT 'checking',
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT unique_user_account UNIQUE(user_id, account_name)
      );
    `);
    console.log('Tabla user_accounts lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token VARCHAR(500) NOT NULL UNIQUE,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabla user_sessions lista');

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions(token);
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
    `);
    console.log('Índices de user_sessions listos');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_budgets (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        mes TEXT NOT NULL,
        categoria TEXT NOT NULL,
        cantidad REAL NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, mes, categoria)
      );
    `);
    console.log('Tabla user_budgets lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS comidas_planificadas (
        id SERIAL PRIMARY KEY,
        comida_id INTEGER,
        comida_nombre VARCHAR(255),
        fecha DATE NOT NULL,
        tipo_comida VARCHAR(50),
        notas TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabla comidas_planificadas lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS comidas_congeladas (
        id SERIAL PRIMARY KEY,
        nombre VARCHAR(255) NOT NULL,
        categoria VARCHAR(100),
        fecha_congelacion DATE,
        notas TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabla comidas_congeladas lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS metas (
        id SERIAL PRIMARY KEY,
        nombre VARCHAR(255) NOT NULL,
        cantidad_objetivo REAL NOT NULL,
        cantidad_actual REAL DEFAULT 0,
        fecha_inicio DATE NOT NULL,
        fecha_objetivo DATE,
        categoria VARCHAR(100),
        notas TEXT,
        completada BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabla metas lista');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS actividad_reciente (
        id SERIAL PRIMARY KEY,
        tipo VARCHAR(50) NOT NULL,
        descripcion TEXT NOT NULL,
        usuario_id INTEGER REFERENCES users(id),
        metadata JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabla actividad_reciente lista');

    // Colección de cromos compartida (álbum Panini LALIGA)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cromos_coleccion (
        coleccion VARCHAR(40) NOT NULL,
        cromo_id VARCHAR(40) NOT NULL,
        cantidad INTEGER NOT NULL DEFAULT 1 CHECK (cantidad >= 0),
        updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (coleccion, cromo_id)
      );
    `);
    console.log('Tabla cromos_coleccion lista');

    // Nombres de cromo editados a mano (correcciones menores del checklist), compartidos por toda la casa
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cromos_nombres (
        coleccion VARCHAR(40) NOT NULL,
        cromo_id VARCHAR(40) NOT NULL,
        nombre VARCHAR(80) NOT NULL,
        updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (coleccion, cromo_id)
      );
    `);
    console.log('Tabla cromos_nombres lista');

    // Cromos retirados/restaurados a mano (sobrescribe lo que dice el checklist), compartido por toda la casa
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cromos_retirados (
        coleccion VARCHAR(40) NOT NULL,
        cromo_id VARCHAR(40) NOT NULL,
        retirado BOOLEAN NOT NULL,
        updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (coleccion, cromo_id)
      );
    `);
    console.log('Tabla cromos_retirados lista');

    // Checklist 3ª edición: el álbum empieza de cero con una colección nueva ('liga-2026-27-3ed').
    // Se borran los checks de la colección anterior ('liga-2026-27'). Es idempotente: si ya no hay filas, no hace nada.
    const limpieza = await pool.query("DELETE FROM cromos_coleccion WHERE coleccion = 'liga-2026-27'");
    if (limpieza.rowCount > 0) {
      console.log(`Cromos: eliminados ${limpieza.rowCount} checks de la colección anterior`);
    }

    // Cobee (retribución flexible): configuración de la carga mensual por usuario
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_cobee_config (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        comida REAL NOT NULL DEFAULT 0,
        transporte REAL NOT NULL DEFAULT 0,
        meses JSONB NOT NULL DEFAULT '[1,1,1,1,1,1,1,1,1,1,1,1]',
        dia_carga INTEGER NOT NULL DEFAULT 1,
        fecha_inicio DATE NOT NULL DEFAULT date_trunc('month', CURRENT_DATE),
        activo BOOLEAN NOT NULL DEFAULT true,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Registro de cargas Cobee ya generadas (evita duplicados y no recrea las borradas)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_cobee_cargas (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        mes TEXT NOT NULL,
        subcuenta TEXT NOT NULL,
        operation_id INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, mes, subcuenta)
      );
    `);

    // Configuración inicial de Cobee para Xurxo (FC Barcelona):
    // carga el día 15 · 220 € comida · transporte contado como 2 T-usual (2 x 22,80 €)
    await pool.query(`
      INSERT INTO user_cobee_config (user_id, comida, transporte, meses, dia_carga, fecha_inicio)
      SELECT id, 220, 45.60, '[1,1,1,1,1,1,0,0,1,1,1,1]'::jsonb, 15, DATE '2026-09-01'
      FROM users WHERE username = 'xurxo'
      ON CONFLICT (user_id) DO NOTHING;
    `);

    // Migración única: periodo Cobee del 15 al 14 (antes se cargaba el día 1)
    await pool.query(`ALTER TABLE user_cobee_config ADD COLUMN IF NOT EXISTS periodo_v2 BOOLEAN NOT NULL DEFAULT false;`);
    const pendientes = await pool.query(`
      SELECT c.user_id, c.transporte, c.fecha_inicio
      FROM user_cobee_config c JOIN users u ON u.id = c.user_id
      WHERE u.username = 'xurxo' AND c.periodo_v2 = false AND c.dia_carga = 1
    `);
    for (const row of pendientes.rows) {
      // Quitar cargas automáticas creadas con el día 1 para regenerarlas el día 15
      await pool.query(
        `DELETE FROM user_operations WHERE id IN (
           SELECT operation_id FROM user_cobee_cargas WHERE user_id = $1 AND operation_id IS NOT NULL
         )`,
        [row.user_id]
      );
      await pool.query('DELETE FROM user_cobee_cargas WHERE user_id = $1', [row.user_id]);
      await pool.query(
        `UPDATE user_cobee_config SET
           dia_carga = 15,
           transporte = CASE WHEN transporte = 133 THEN 45.60 ELSE transporte END,
           fecha_inicio = CASE WHEN fecha_inicio = DATE '2026-10-01' THEN DATE '2026-09-01' ELSE fecha_inicio END,
           periodo_v2 = true,
           updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $1`,
        [row.user_id]
      );
      console.log('Cobee: configuración migrada a periodo 15→14');
    }
    await pool.query(`UPDATE user_cobee_config SET periodo_v2 = true WHERE periodo_v2 = false AND dia_carga <> 1`);
    console.log('Tablas Cobee listas');

    // Cuenta personal v2: revisión del mes y recurrentes descartados
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_meses_revisados (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        mes TEXT NOT NULL,
        revisado_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, mes)
      );
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_recurrentes_descartados (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        clave TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, clave)
      );
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_duplicados_ignorados (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        clave TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, clave)
      );
    `);
    // Metas conectadas a la hucha: 'hucha' | 'hucha_desde_inicio' | 'manual'
    await pool.query(`
      DO $$ BEGIN
        IF to_regclass('public.user_goals') IS NOT NULL THEN
          ALTER TABLE user_goals ADD COLUMN IF NOT EXISTS modo_progreso VARCHAR(20) NOT NULL DEFAULT 'hucha';
        END IF;
      END $$;
    `);
    // Cobee transporte «según uso»: la carga se crea sola al registrar un gasto
    // de transporte (mismo importe y fecha) y va vinculada a ese gasto.
    await pool.query(`ALTER TABLE user_cobee_config ADD COLUMN IF NOT EXISTS transporte_modo VARCHAR(10) NOT NULL DEFAULT 'fijo';`);
    await pool.query(`ALTER TABLE user_operations ADD COLUMN IF NOT EXISTS cobee_vinculada_a INTEGER REFERENCES user_operations(id) ON DELETE CASCADE;`);
    // Restaurantes vuelve a Ocio (categoría unificada, también en el histórico
    // y en los presupuestos). Idempotente: tras la primera vez no cambia nada.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const presu = await client.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'user_budgets' AND column_name = 'category'`);
      if (presu.rows.length) {
        await client.query(`
          UPDATE user_budgets o SET amount = o.amount + r.amount
          FROM user_budgets r
          WHERE r.user_id = o.user_id AND r.month = o.month AND r.category = 'Restaurantes' AND o.category = 'Ocio'`);
        await client.query(`
          INSERT INTO user_budgets (user_id, month, category, amount)
          SELECT r.user_id, r.month, 'Ocio', r.amount FROM user_budgets r
          WHERE r.category = 'Restaurantes'
            AND NOT EXISTS (SELECT 1 FROM user_budgets o WHERE o.user_id = r.user_id AND o.month = r.month AND o.category = 'Ocio')`);
        await client.query(`DELETE FROM user_budgets WHERE category = 'Restaurantes'`);
      }
      const ops = await client.query(`UPDATE user_operations SET category = 'Ocio', updated_at = CURRENT_TIMESTAMP WHERE category = 'Restaurantes'`);
      await client.query('COMMIT');
      if (ops.rowCount) console.log(`Restaurantes → Ocio: ${ops.rowCount} movimientos`);
    } catch (e) {
      await client.query('ROLLBACK');
      console.error('Error unificando Restaurantes en Ocio:', e.message);
    } finally {
      client.release();
    }
    // Categorías fijas elegidas por cada usuario (lista de nombres)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_categorias_config (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        fijas JSONB NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    // «Salud» pasa a llamarse «Salud & Cuidado» (movimientos y presupuestos)
    await pool.query(`UPDATE user_operations SET category = 'Salud & Cuidado' WHERE category = 'Salud'`);
    await pool.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_budgets' AND column_name = 'category') THEN
          UPDATE user_budgets SET category = 'Salud & Cuidado' WHERE category = 'Salud';
        END IF;
      END $$;
    `);
    // Xurxo: Hogar (aportación a la cuenta común) y Salud & Cuidado son fijos
    await pool.query(`
      INSERT INTO user_categorias_config (user_id, fijas)
      SELECT id, '["Alquiler","Recibos","Suscripciones","Hogar","Salud & Cuidado"]'::jsonb FROM users WHERE username = 'xurxo'
      ON CONFLICT (user_id) DO NOTHING;
    `);
    console.log('Tablas cuenta personal v2 listas');
  } catch (err) {
    console.error('Error al crear tabla:', err.message);
  }
}

// Inicializar BD al cargar el módulo
initDatabase();

module.exports = pool;
