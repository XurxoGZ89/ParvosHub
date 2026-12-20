import {
  parseImporte, extraerEtiquetas, conceptoSinEtiquetas, claveConcepto, resumenMes,
  mediaMesesAnteriores, ritmoMes, detectarRecurrentes, posiblesDuplicados, sugerirCategoria,
  historialConceptos, sugerirConceptos, progresoMeta, saldosAcumulados, patrimonioSerie, sinCategorizar
} from './personal';

let id = 0;
const op = (date, type, amount, description, category = '', account_name = 'Santander') =>
  ({ id: ++id, date, type, amount: String(amount), description, category, account_name });

const ops = [
  op('2026-09-01', 'ingreso', 2000, 'Nómina FCB'),
  op('2026-10-01', 'ingreso', 2000, 'Nómina FCB'),
  op('2026-11-01', 'ingreso', 2000, 'Nómina FCB'),
  op('2026-12-01', 'ingreso', 2000, 'Nómina FCB'),
  op('2026-09-05', 'gasto', 12.99, 'Netflix', 'Ocio'),
  op('2026-10-05', 'gasto', 12.99, 'Netflix', 'Ocio'),
  op('2026-11-05', 'gasto', 12.99, 'Netflix', 'Ocio'),
  op('2026-12-05', 'gasto', 15.99, 'Netflix', 'Ocio'),
  op('2026-10-03', 'gasto', 700, 'Alquiler piso', 'Alquiler'),
  op('2026-11-03', 'gasto', 700, 'Alquiler piso', 'Alquiler'),
  ...['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-10-02', '2026-10-09', '2026-10-16'].map(d => op(d, 'gasto', 45, 'Mercadona', 'Alimentación')),
  op('2026-12-07', 'gasto', 30, 'Restaurante La Tasca #cumple', 'Ocio'),
  op('2026-12-08', 'gasto', 30, 'Restaurante la tasca', 'Ocio'),
  op('2026-12-10', 'gasto', 50, 'Ajuste saldo banco', 'Ajuste'),
  op('2026-12-11', 'hucha', -300, 'Ahorro', '', 'Santander'),
  op('2026-12-11', 'hucha', 300, 'Ahorro', '', 'Ahorro'),
  op('2026-12-12', 'gasto', 20, 'Cosas varias', 'Extra')
];

test('parseImporte acepta coma y miles', () => {
  expect(parseImporte('12,50')).toBe(12.5);
  expect(parseImporte('1.234,56')).toBe(1234.56);
  expect(parseImporte('7.5')).toBe(7.5);
  expect(Number.isNaN(parseImporte(''))).toBe(true);
});

test('etiquetas y clave de concepto', () => {
  expect(extraerEtiquetas('Cena #viaje-galicia #Cumple')).toEqual(['viaje-galicia', 'cumple']);
  expect(conceptoSinEtiquetas('Cena  #viaje con amigos')).toBe('Cena con amigos');
  expect(claveConcepto('Recibo Luz 11/2026 #casa')).toBe('recibo luz');
  expect(claveConcepto('Nómina')).toBe('nomina');
});

test('resumenMes excluye ajustes y separa fijos/variables', () => {
  const r = resumenMes(ops, 2026, 11, { cuentasDinero: ['Santander'] });
  expect(r.ingresos).toBe(2000);
  expect(r.gastos).toBeCloseTo(15.99 + 60 + 20);
  expect(r.fijos).toBe(0);
  expect(r.ahorroMes).toBe(300);
  const nov = resumenMes(ops, 2026, 10, { cuentasDinero: ['Santander'] });
  expect(nov.fijos).toBe(700);
  expect(nov.porCategoria.Alimentación.total).toBe(180);
});

test('media de meses anteriores', () => {
  const media = mediaMesesAnteriores(ops, 2026, 11, { cuentasDinero: ['Santander'] });
  expect(media.n).toBe(3);
  expect(media.ingresos).toBe(2000);
});

test('ritmo y proyección solo en el mes en curso', () => {
  const r = resumenMes(ops, 2026, 11, {});
  const ritmo = ritmoMes(r, 2026, 11, { hoy: new Date(2026, 11, 15), presupuesto: 1000, fijosPendientes: 700 });
  expect(ritmo.esActual).toBe(true);
  expect(ritmo.proyeccion).toBeCloseTo(700 + (r.variables / 15) * 31);
  expect(ritmoMes(r, 2026, 10, { hoy: new Date(2026, 11, 15) }).esActual).toBe(false);
});

test('recurrentes: mensuales sí, compra semanal no', () => {
  const rec = detectarRecurrentes(ops, 2026, 11, { hoy: new Date(2026, 11, 20) });
  const claves = rec.map(r => r.clave);
  expect(claves).toContain('gasto|netflix');
  expect(claves).toContain('gasto|alquiler piso');
  expect(claves).toContain('ingreso|nomina fcb');
  expect(claves).not.toContain('gasto|mercadona');
  const netflix = rec.find(r => r.clave === 'gasto|netflix');
  expect(netflix.estado).toBe('registrado');
  expect(netflix.subida).toBeCloseTo(3);
  const alquiler = rec.find(r => r.clave === 'gasto|alquiler piso');
  expect(alquiler.estado).toBe('pendiente');
  expect(alquiler.vencido).toBe(true);
});

test('duplicados', () => {
  const dic = ops.filter(o => o.date.startsWith('2026-12'));
  const pares = posiblesDuplicados(dic);
  expect(pares).toHaveLength(1);
  expect(posiblesDuplicados(dic, [pares[0].clave])).toHaveLength(0);
});

test('sugerencia de categoría', () => {
  expect(sugerirCategoria(op('2026-12-01', 'gasto', 10, 'Restaurante La Tasca', 'Extra'))).toBe('Ocio');
  expect(sugerirCategoria(op('2026-12-01', 'gasto', 10, 'Restaurante La Tasca', 'Ocio'))).toBe(null);
  expect(sugerirCategoria(op('2026-12-01', 'gasto', 10, 'Netflix', 'Ocio'))).toBe('Suscripciones');
  expect(sugerirCategoria(op('2026-12-01', 'gasto', 10, 'Barcelona entradas', 'Ocio'))).toBe(null);
  expect(sugerirCategoria(op('2026-12-01', 'gasto', 10, 'Netflix', 'Recibos'))).toBe(null);
  expect(sugerirCategoria(op('2026-12-01', 'gasto', 10, 'Cena bar', 'Ocio', 'Cobee Transporte'))).toBe(null);
});

test('sugerencias de concepto', () => {
  const h = historialConceptos(ops);
  const s = sugerirConceptos(h, 'merc');
  expect(s[0].concepto).toBe('Mercadona');
  expect(s[0].categoria).toBe('Alimentación');
  expect(sugerirConceptos(h, 'tasca')[0].concepto).toBe('Restaurante la tasca');
  expect(sugerirConceptos(h, 'ajuste')).toHaveLength(0);
});

test('meta conectada a la hucha', () => {
  const p = progresoMeta({ cantidad_objetivo: 1000, modo_progreso: 'hucha', fecha_objetivo: '2027-05-31' }, ops, { hoy: new Date(2026, 11, 20) });
  expect(p.actual).toBe(300);
  expect(p.mesesRestantes).toBe(6);
  expect(p.necesarioMes).toBeCloseTo(700 / 6);
  const manual = progresoMeta({ cantidad_objetivo: 1000, cantidad_actual: '50', modo_progreso: 'manual' }, ops);
  expect(manual.actual).toBe(50);
});

test('saldos acumulados y patrimonio', () => {
  const s = saldosAcumulados(ops, ['Santander', 'Prepago'], 15);
  const ultima = ops[ops.length - 1];
  expect(s[ultima.id].cuenta).toBeCloseTo(8000 - 12.99 * 3 - 15.99 - 1400 - 45 * 7 - 60 - 50 - 300 - 20);
  const serie = patrimonioSerie(ops, ['Santander'], { meses: 2, hoy: new Date(2026, 11, 20) });
  expect(serie[1].valor).toBeCloseTo(s[ultima.id].cuenta + 300);
});

test('sin categorizar', () => {
  expect(sinCategorizar(ops.filter(o => o.date.startsWith('2026-12'))).map(o => o.description)).toEqual(['Cosas varias']);
});
