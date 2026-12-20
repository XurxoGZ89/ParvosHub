const db = require('../db');

/**
 * Cuenta personal v2: estado de la revisión mensual.
 * - Meses marcados como revisados.
 * - Recurrentes descartados (conceptos que la app creyó recurrentes y no lo son).
 * - Pares de posibles duplicados marcados como «no es duplicado».
 * Los recurrentes y duplicados se detectan en el frontend a partir del historial:
 * aquí solo se guardan las decisiones del usuario.
 */

const MES_RE = /^\d{4}-\d{2}$/;

exports.getEstadoRevision = async (req, res) => {
  try {
    const userId = req.user.id;
    const [meses, recurrentes, duplicados] = await Promise.all([
      db.query('SELECT mes FROM user_meses_revisados WHERE user_id = $1 ORDER BY mes', [userId]),
      db.query('SELECT clave FROM user_recurrentes_descartados WHERE user_id = $1', [userId]),
      db.query('SELECT clave FROM user_duplicados_ignorados WHERE user_id = $1', [userId])
    ]);
    res.json({
      mesesRevisados: meses.rows.map(r => r.mes),
      recurrentesDescartados: recurrentes.rows.map(r => r.clave),
      duplicadosIgnorados: duplicados.rows.map(r => r.clave)
    });
  } catch (error) {
    console.error('Error al cargar estado de revisión:', error);
    res.status(500).json({ error: 'Error al cargar estado de revisión' });
  }
};

// PUT /api/user/revision/meses/:mes  { revisado: true|false }
exports.setMesRevisado = async (req, res) => {
  try {
    const userId = req.user.id;
    const { mes } = req.params;
    if (!MES_RE.test(mes)) return res.status(400).json({ error: 'Mes inválido (YYYY-MM)' });
    if (req.body?.revisado === false) {
      await db.query('DELETE FROM user_meses_revisados WHERE user_id = $1 AND mes = $2', [userId, mes]);
    } else {
      await db.query(
        'INSERT INTO user_meses_revisados (user_id, mes) VALUES ($1, $2) ON CONFLICT (user_id, mes) DO UPDATE SET revisado_at = CURRENT_TIMESTAMP',
        [userId, mes]
      );
    }
    res.json({ mes, revisado: req.body?.revisado !== false });
  } catch (error) {
    console.error('Error al marcar mes revisado:', error);
    res.status(500).json({ error: 'Error al marcar mes revisado' });
  }
};

const tablaDecision = { recurrentes: 'user_recurrentes_descartados', duplicados: 'user_duplicados_ignorados' };

// POST /api/user/revision/:tipo  { clave }   (tipo: recurrentes | duplicados)
exports.addDecision = async (req, res) => {
  try {
    const tabla = tablaDecision[req.params.tipo];
    const clave = String(req.body?.clave || '').slice(0, 300);
    if (!tabla || !clave) return res.status(400).json({ error: 'Petición inválida' });
    await db.query(`INSERT INTO ${tabla} (user_id, clave) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [req.user.id, clave]);
    res.status(201).json({ clave });
  } catch (error) {
    console.error('Error al guardar decisión de revisión:', error);
    res.status(500).json({ error: 'Error al guardar' });
  }
};

// DELETE /api/user/revision/:tipo  { clave }
exports.removeDecision = async (req, res) => {
  try {
    const tabla = tablaDecision[req.params.tipo];
    const clave = String(req.body?.clave || req.query?.clave || '');
    if (!tabla || !clave) return res.status(400).json({ error: 'Petición inválida' });
    await db.query(`DELETE FROM ${tabla} WHERE user_id = $1 AND clave = $2`, [req.user.id, clave]);
    res.json({ clave });
  } catch (error) {
    console.error('Error al borrar decisión de revisión:', error);
    res.status(500).json({ error: 'Error al borrar' });
  }
};

// PATCH /api/user/operations/categoria  { cambios: [{ id, category }] }
// Recategorización por lotes desde «Revisión del mes». Solo gastos del propio usuario.
exports.recategorizar = async (req, res) => {
  try {
    const userId = req.user.id;
    const cambios = Array.isArray(req.body?.cambios) ? req.body.cambios.slice(0, 500) : [];
    let actualizadas = 0;
    for (const { id, category } of cambios) {
      if (!Number.isInteger(Number(id)) || !category || String(category).length > 50) continue;
      const r = await db.query(
        `UPDATE user_operations SET category = $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2 AND user_id = $3 AND type = 'expense'`,
        [String(category), Number(id), userId]
      );
      actualizadas += r.rowCount;
    }
    res.json({ actualizadas });
  } catch (error) {
    console.error('Error al recategorizar:', error);
    res.status(500).json({ error: 'Error al recategorizar' });
  }
};

// GET /api/user/categorias → { fijas: [...] | null }  (null = las de por defecto)
exports.getCategoriasConfig = async (req, res) => {
  try {
    const r = await db.query('SELECT fijas FROM user_categorias_config WHERE user_id = $1', [req.user.id]);
    res.json({ fijas: r.rows[0]?.fijas || null });
  } catch (error) {
    console.error('Error al cargar categorías:', error);
    res.status(500).json({ error: 'Error al cargar categorías' });
  }
};

// PUT /api/user/categorias  { fijas: ['Alquiler', ...] }
exports.setCategoriasConfig = async (req, res) => {
  try {
    const fijas = Array.isArray(req.body?.fijas)
      ? Array.from(new Set(req.body.fijas.map(String).filter(n => n && n.length <= 50))).slice(0, 30)
      : null;
    if (!fijas) return res.status(400).json({ error: 'fijas debe ser una lista' });
    await db.query(
      `INSERT INTO user_categorias_config (user_id, fijas, updated_at) VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id) DO UPDATE SET fijas = EXCLUDED.fijas, updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, JSON.stringify(fijas)]
    );
    res.json({ fijas });
  } catch (error) {
    console.error('Error al guardar categorías:', error);
    res.status(500).json({ error: 'Error al guardar categorías' });
  }
};
