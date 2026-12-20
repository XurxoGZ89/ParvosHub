// Cálculos de la cuenta personal compartidos por Mi Cuenta (escritorio y móvil)
// y el Resumen Anual. Son funciones puras: reciben las operaciones (con los
// tipos en español: gasto, ingreso, hucha, retirada-hucha) y devuelven cifras.
//
// Principio de diseño: nada de esto pide datos nuevos al dar de alta un
// movimiento. Fijo/variable sale de la categoría, las etiquetas del concepto
// (#viaje), los recurrentes del historial y las sugerencias del alta también.

import { esCobee, fechaISO, periodoCobee, CATEGORIAS_COBEE } from './cuentasPersonales';
import { agruparPorMes, claveMes, esMovimientoHucha, mesDeFecha } from './ahorro';
import {
  CATEGORIAS,
  CATEGORIA_AJUSTE,
  REGLAS_CATEGORIA,
  categoriaAnalisis,
  esCategoriaFija
} from './categorias';

// ---------------------------------------------------------------------------
// Tipos y utilidades básicas
// ---------------------------------------------------------------------------
const TIPOS_EN_ES = { expense: 'gasto', income: 'ingreso', savings: 'hucha', savings_withdrawal: 'retirada-hucha' };
const TIPOS_ES_EN = { gasto: 'expense', ingreso: 'income', hucha: 'savings', 'retirada-hucha': 'savings_withdrawal' };
export const tipoEnToEs = (t) => TIPOS_EN_ES[t] || t;
export const tipoEsToEn = (t) => TIPOS_ES_EN[t] || t;
export const normalizarOps = (ops) => (ops || []).map(op => ({ ...op, type: tipoEnToEs(op.type) }));

const num = (v) => parseFloat(v || 0) || 0;
const pad2 = (n) => String(n).padStart(2, '0');

// '12,50' / '12.5' / '1.234,56' -> número (NaN si no es válido)
export const parseImporte = (valor) => {
  if (typeof valor === 'number') return valor;
  let s = String(valor || '').trim().replace(/\s|€/g, '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  return Number(s);
};

export const diasDelMes = (y, m) => new Date(y, m + 1, 0).getDate();
const mesAnterior = (y, m) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 });
const diaDe = (date) => Number(fechaISO(date).slice(8, 10));
const enMes = (op, y, m) => {
  const f = mesDeFecha(op.date);
  return f.y === y && f.m === m;
};
export const opsDeMes = (ops, y, m) => (ops || []).filter(op => op.date && enMes(op, y, m));

export const esAjuste = (op) => op.category === CATEGORIA_AJUSTE;
// Cargas y ajustes automáticos de Cobee: no son movimientos que tecleas tú
export const esAutomatico = (op) => /^(Carga Cobee|Ajuste saldo)/i.test(op.description || '');

// ---------------------------------------------------------------------------
// Concepto y etiquetas (#viaje-galicia dentro del concepto)
// ---------------------------------------------------------------------------
export const extraerEtiquetas = (desc) =>
  Array.from(new Set((String(desc || '').match(/#[\p{L}\p{N}_-]+/gu) || []).map(t => t.slice(1).toLowerCase())));

export const conceptoSinEtiquetas = (desc) => String(desc || '').replace(/#[\p{L}\p{N}_-]+/gu, '').replace(/\s{2,}/g, ' ').trim();

const sinAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Clave para agrupar conceptos parecidos: «Recibo Luz 11/2026 #casa» -> «recibo luz»
export const claveConcepto = (desc) =>
  sinAcentos(conceptoSinEtiquetas(desc).toLowerCase())
    .replace(/[0-9]/g, ' ')
    .replace(/[^a-z&ñ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// ---------------------------------------------------------------------------
// Saldos
// ---------------------------------------------------------------------------
// Cambio que produce una operación en el saldo de su cuenta (el backend ya
// guarda con signo ahorros y traspasos; los gastos llegan en positivo)
export const efectoEnCuenta = (op) => (op.type === 'gasto' || op.type === 'expense' ? -num(op.amount) : num(op.amount));

export const saldoCuenta = (ops, cuenta) =>
  (ops || []).filter(op => op.account_name === cuenta).reduce((s, op) => s + efectoEnCuenta(op), 0);

export const huchaTotal = (ops) => (ops || []).filter(esMovimientoHucha).reduce((s, op) => s + num(op.amount), 0);

// Saldo tras cada operación (para la tabla de movimientos). Siempre con TODO el
// historial: antes el móvil lo calculaba solo con el mes y salía mal.
export const saldosAcumulados = (ops, cuentasSaldo, diaCarga) => {
  const ordenadas = [...(ops || [])].sort((a, b) => {
    const fa = fechaISO(a.date);
    const fb = fechaISO(b.date);
    if (fa !== fb) return fa < fb ? -1 : 1;
    return a.id - b.id;
  });
  const saldos = {};
  const porCuenta = {};
  const cobee = {};
  ordenadas.forEach(op => {
    let saldoOp = 0;
    if (cuentasSaldo.includes(op.account_name)) {
      porCuenta[op.account_name] = (porCuenta[op.account_name] || 0) + efectoEnCuenta(op);
      saldoOp = porCuenta[op.account_name];
    } else if (esCobee(op.account_name)) {
      const clave = `${op.account_name}|${periodoCobee(op.date, diaCarga).inicio}`;
      cobee[clave] = (cobee[clave] || 0) + efectoEnCuenta(op);
      saldoOp = cobee[clave];
    }
    saldos[op.id] = {
      cuenta: saldoOp,
      total: cuentasSaldo.reduce((s, c) => s + (porCuenta[c] || 0), 0)
    };
  });
  return saldos;
};

// Patrimonio (dinero + hucha, sin Cobee) al cierre de los últimos N meses
export const patrimonioSerie = (ops, cuentasSaldo, { meses = 12, hoy = new Date() } = {}) => {
  const delta = {};
  (ops || []).forEach(op => {
    if (!op.date) return;
    let d = 0;
    if (cuentasSaldo.includes(op.account_name)) d = efectoEnCuenta(op);
    else if (esMovimientoHucha(op)) d = num(op.amount);
    if (!d) return;
    const { y, m } = mesDeFecha(op.date);
    const k = claveMes(y, m);
    delta[k] = (delta[k] || 0) + d;
  });
  const claves = Object.keys(delta).sort();
  const serie = [];
  let cursor = { y: hoy.getFullYear(), m: hoy.getMonth() };
  for (let i = 0; i < meses; i++) {
    serie.unshift({ ...cursor, clave: claveMes(cursor.y, cursor.m) });
    cursor = mesAnterior(cursor.y, cursor.m);
  }
  return serie.map(p => ({
    ...p,
    valor: claves.filter(k => k <= p.clave).reduce((s, k) => s + delta[k], 0)
  }));
};

// ---------------------------------------------------------------------------
// Resumen de un mes
// ---------------------------------------------------------------------------
const filaCategorias = () => Object.fromEntries(CATEGORIAS.map(c => [c.nombre, { total: 0, cobee: 0, n: 0 }]));

export const resumenMes = (ops, y, m, { cuentasDinero = [] } = {}) => {
  const delMes = opsDeMes(ops, y, m);
  const r = {
    ingresos: 0, ingresosCobee: 0, ingresosDinero: 0,
    gastos: 0, gastosCobee: 0, gastosDinero: 0,
    fijos: 0, variables: 0,
    ahorroMes: 0,
    porCategoria: filaCategorias(),
    movimientos: delMes.length
  };
  delMes.forEach(op => {
    const cantidad = num(op.amount);
    if (op.type === 'ingreso' && !esAjuste(op)) {
      r.ingresos += cantidad;
      if (esCobee(op.account_name)) r.ingresosCobee += cantidad; else r.ingresosDinero += cantidad;
    } else if (op.type === 'gasto' && !esAjuste(op)) {
      r.gastos += cantidad;
      if (esCobee(op.account_name)) r.gastosCobee += cantidad; else r.gastosDinero += cantidad;
      const cat = r.porCategoria[categoriaAnalisis(op.category)];
      cat.total += cantidad;
      cat.n += 1;
      if (esCobee(op.account_name)) cat.cobee += cantidad;
      if (esCategoriaFija(op.category)) r.fijos += cantidad; else r.variables += cantidad;
    } else if (op.type === 'hucha' && (op.account_name === 'Ahorro' || op.account_name === null)) {
      r.ahorroMes += cantidad;
    }
  });
  const fila = agruparPorMes(delMes, cuentasDinero)[claveMes(y, m)];
  r.desdeHucha = fila ? fila.desdeHucha : 0;
  r.resultado = r.ingresos + r.desdeHucha - r.gastos - r.ahorroMes;
  r.capacidad = r.ingresosDinero - r.gastosDinero;
  return r;
};

// Media de los N meses anteriores con datos (sin contar el mes de referencia)
export const mediaMesesAnteriores = (ops, y, m, { cuentasDinero = [], meses = 6 } = {}) => {
  const filas = [];
  const primera = (ops || []).reduce((min, op) => (op.date && fechaISO(op.date) < min ? fechaISO(op.date) : min), '9999-99-99');
  let cursor = mesAnterior(y, m);
  for (let i = 0; i < 24 && filas.length < meses; i++) {
    const r = resumenMes(ops, cursor.y, cursor.m, { cuentasDinero });
    if (r.gastos > 0 || r.ingresos > 0) filas.push(r);
    cursor = mesAnterior(cursor.y, cursor.m);
    // No buscar más atrás del primer movimiento registrado
    if (`${claveMes(cursor.y, cursor.m)}-32` < primera) break;
  }
  if (!filas.length) return null;
  const media = (f) => filas.reduce((s, x) => s + f(x), 0) / filas.length;
  return {
    n: filas.length,
    ingresos: media(x => x.ingresos),
    gastos: media(x => x.gastos),
    capacidad: media(x => x.capacidad),
    fijos: media(x => x.fijos),
    variables: media(x => x.variables),
    porCategoria: Object.fromEntries(CATEGORIAS.map(c => [c.nombre, media(x => x.porCategoria[c.nombre].total)]))
  };
};

// Diferencia en € y % entre un valor y su referencia (pct null si no hay base)
export const comparar = (actual, base) => {
  if (base === null || base === undefined) return null;
  return { dif: actual - base, pct: base !== 0 ? ((actual - base) / Math.abs(base)) * 100 : null };
};

// Ritmo de gasto del mes en curso y proyección al cierre.
// Los fijos se cuentan enteros (ya pagados + recurrentes pendientes); solo lo
// variable se extrapola según los días transcurridos.
export const ritmoMes = (resumen, y, m, { hoy = new Date(), presupuesto = 0, fijosPendientes = 0 } = {}) => {
  const esActual = hoy.getFullYear() === y && hoy.getMonth() === m;
  if (!esActual) return { esActual: false };
  const dias = diasDelMes(y, m);
  const dia = hoy.getDate();
  const pctMes = (dia / dias) * 100;
  const proyeccion = resumen.fijos + fijosPendientes + (resumen.variables / dia) * dias;
  return {
    esActual: true,
    dia,
    dias,
    pctMes,
    pctPresupuesto: presupuesto > 0 ? (resumen.gastos / presupuesto) * 100 : null,
    proyeccion,
    sobrePresupuesto: presupuesto > 0 ? proyeccion - presupuesto : null
  };
};

export const topGastos = (opsMes, n = 5) =>
  (opsMes || []).filter(op => op.type === 'gasto' && !esAjuste(op))
    .sort((a, b) => num(b.amount) - num(a.amount))
    .slice(0, n);

// ---------------------------------------------------------------------------
// Sugerencias al escribir el concepto (alta rápida)
// ---------------------------------------------------------------------------
// Agrupa el historial por concepto: el más reciente manda (categoría, cuenta).
export const historialConceptos = (ops) => {
  const grupos = {};
  (ops || []).forEach(op => {
    if (!['gasto', 'ingreso'].includes(op.type) || esAjuste(op) || esAutomatico(op)) return;
    const clave = claveConcepto(op.description);
    if (!clave) return;
    const k = `${op.type}|${clave}`;
    const g = grupos[k] || (grupos[k] = { clave: k, veces: 0, ultimo: null });
    g.veces += 1;
    if (!g.ultimo || fechaISO(op.date) > fechaISO(g.ultimo.date) || (fechaISO(op.date) === fechaISO(g.ultimo.date) && op.id > g.ultimo.id)) g.ultimo = op;
  });
  return Object.values(grupos).map(g => ({
    clave: g.clave,
    concepto: conceptoSinEtiquetas(g.ultimo.description),
    tipo: g.ultimo.type,
    categoria: g.ultimo.category || '',
    cuenta: g.ultimo.account_name,
    importe: num(g.ultimo.amount),
    veces: g.veces,
    fecha: fechaISO(g.ultimo.date)
  }));
};

export const sugerirConceptos = (historial, texto, { limite = 6 } = {}) => {
  const q = claveConcepto(texto);
  if (!q) return [];
  return (historial || [])
    .map(h => {
      const base = h.clave.split('|')[1];
      let score = 0;
      if (base.startsWith(q)) score = 3;
      else if (base.split(' ').some(t => t.startsWith(q))) score = 2;
      else if (base.includes(q)) score = 1;
      return { ...h, score };
    })
    .filter(h => h.score > 0)
    .sort((a, b) => b.score - a.score || b.veces - a.veces || (a.fecha < b.fecha ? 1 : -1))
    .slice(0, limite);
};

// ---------------------------------------------------------------------------
// Recurrentes: mismo concepto ~1 vez al mes en los últimos meses con importe parecido
// ---------------------------------------------------------------------------
const mediana = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export const detectarRecurrentes = (ops, y, m, { descartados = [], ventana = 4, hoy = new Date() } = {}) => {
  const limiteInf = (() => { let c = { y, m }; for (let i = 0; i < ventana; i++) c = mesAnterior(c.y, c.m); return claveMes(c.y, c.m); })();
  const claveRef = claveMes(y, m);
  const grupos = {};
  (ops || []).forEach(op => {
    if (!['gasto', 'ingreso'].includes(op.type) || esAjuste(op) || esAutomatico(op) || !op.date) return;
    const base = claveConcepto(op.description);
    if (!base) return;
    const { y: oy, m: om } = mesDeFecha(op.date);
    const km = claveMes(oy, om);
    if (km < limiteInf || km > claveRef) return;
    const k = `${op.type}|${base}`;
    const g = grupos[k] || (grupos[k] = { previos: [], delMes: [] });
    if (km === claveRef) g.delMes.push(op); else g.previos.push({ op, km });
  });
  const anterior = mesAnterior(y, m);
  const claveAnterior = claveMes(anterior.y, anterior.m);
  const claveDosAntes = (() => { const a = mesAnterior(anterior.y, anterior.m); return claveMes(a.y, a.m); })();
  const esActual = hoy.getFullYear() === y && hoy.getMonth() === m;
  const esFuturo = y > hoy.getFullYear() || (y === hoy.getFullYear() && m > hoy.getMonth());

  return Object.entries(grupos)
    .map(([clave, g]) => {
      const meses = new Set(g.previos.map(p => p.km));
      if (meses.size < 2) return null;
      // Sigue vivo: aparece en alguno de los dos meses anteriores
      if (!meses.has(claveAnterior) && !meses.has(claveDosAntes)) return null;
      // ~1 vez al mes (descarta la compra semanal)
      if (g.previos.length / meses.size > 1.34) return null;
      const importes = g.previos.map(p => num(p.op.amount));
      const med = mediana(importes);
      if (med <= 0 || importes.some(v => Math.abs(v - med) / med > 0.35)) return null;
      const ultimo = g.previos.reduce((a, b) => (fechaISO(b.op.date) > fechaISO(a.op.date) ? b : a)).op;
      const dia = Math.round(mediana(g.previos.map(p => diaDe(p.op.date))));
      const importeMes = g.delMes.reduce((s, op) => s + num(op.amount), 0);
      const importeAnterior = num(ultimo.amount);
      let estado = 'pendiente';
      if (g.delMes.length) estado = 'registrado';
      else if (!esActual && !esFuturo) estado = 'falta';
      return {
        clave,
        concepto: conceptoSinEtiquetas(ultimo.description),
        tipo: ultimo.type,
        categoria: ultimo.category || '',
        cuenta: ultimo.account_name,
        importe: importeAnterior,
        dia: Math.min(dia, diasDelMes(y, m)),
        meses: meses.size,
        estado,
        importeMes,
        subida: g.delMes.length > 0 && importeMes > importeAnterior * 1.05 && importeMes - importeAnterior >= 1
          ? importeMes - importeAnterior : 0,
        vencido: estado === 'pendiente' && esActual && hoy.getDate() > dia + 3,
        descartado: descartados.includes(clave)
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.dia - b.dia);
};

// Fecha propuesta para registrar un recurrente en el mes (y, m)
export const fechaRecurrente = (rec, y, m, hoy = new Date()) => {
  if (hoy.getFullYear() === y && hoy.getMonth() === m) return fechaISO(hoy);
  return `${y}-${pad2(m + 1)}-${pad2(Math.min(rec.dia || 1, diasDelMes(y, m)))}`;
};

// ---------------------------------------------------------------------------
// Revisión del mes
// ---------------------------------------------------------------------------
const tokens = (s) => s.split(' ').filter(Boolean);

// Sugiere categoría por palabras del concepto (solo para Ocio, Extra o vacías)
export const sugerirCategoria = (op) => {
  if (op.type !== 'gasto' || esAjuste(op)) return null;
  if (!['Ocio', 'Extra', '', null, undefined].includes(op.category)) return null;
  const clave = claveConcepto(op.description);
  if (!clave) return null;
  const padded = ` ${clave} `;
  const toks = tokens(clave);
  const permitidas = CATEGORIAS_COBEE[op.account_name];
  for (const regla of REGLAS_CATEGORIA) {
    if (regla.categoria === op.category) continue;
    if (permitidas && !permitidas.includes(regla.categoria)) continue;
    const coincide = regla.palabras.some(p => {
      const w = sinAcentos(p.toLowerCase()).trim();
      if (w.includes(' ')) return padded.includes(` ${w} `);
      if (w.length <= 3) return toks.includes(w);
      return toks.some(t => t.startsWith(w));
    });
    if (coincide) return regla.categoria;
  }
  return null;
};

export const sugerenciasRecategorizacion = (ops) =>
  (ops || []).map(op => ({ op, categoria: sugerirCategoria(op) })).filter(x => x.categoria);

// Gastos o ingresos casi iguales en la misma cuenta con ≤ 2 días de diferencia
export const posiblesDuplicados = (opsMes, ignorados = []) => {
  const candidatas = (opsMes || []).filter(op => ['gasto', 'ingreso'].includes(op.type) && !esAutomatico(op));
  const pares = [];
  for (let i = 0; i < candidatas.length; i++) {
    for (let j = i + 1; j < candidatas.length; j++) {
      const a = candidatas[i];
      const b = candidatas[j];
      if (a.type !== b.type || a.account_name !== b.account_name) continue;
      if (Math.abs(num(a.amount) - num(b.amount)) > 0.004) continue;
      const dias = Math.abs(new Date(fechaISO(a.date)) - new Date(fechaISO(b.date))) / 86400000;
      if (dias > 2) continue;
      const ca = claveConcepto(a.description);
      const cb = claveConcepto(b.description);
      if (ca && cb && ca !== cb) continue;
      const clave = [a.id, b.id].sort((p, q) => p - q).join('-');
      if (ignorados.includes(clave)) continue;
      pares.push({ clave, a, b });
    }
  }
  return pares;
};

export const sinCategorizar = (opsMes) =>
  (opsMes || []).filter(op => op.type === 'gasto' && !esAjuste(op) && (!op.category || op.category === 'Extra' || !CATEGORIAS.some(c => c.nombre === op.category)));

// ---------------------------------------------------------------------------
// Meta conectada a la hucha
// ---------------------------------------------------------------------------
// modo_progreso: 'hucha' (saldo total de la hucha), 'hucha_desde_inicio'
// (lo que ha crecido la hucha desde la fecha de inicio) o 'manual'.
export const progresoMeta = (meta, ops, { hoy = new Date(), cuentasDinero = [] } = {}) => {
  if (!meta) return null;
  const objetivo = num(meta.cantidad_objetivo);
  const modo = meta.modo_progreso || 'manual';
  let actual = num(meta.cantidad_actual);
  if (modo === 'hucha') actual = huchaTotal(ops);
  if (modo === 'hucha_desde_inicio') {
    const inicio = meta.fecha_inicio ? fechaISO(meta.fecha_inicio) : '0000-00-00';
    actual = (ops || []).filter(op => esMovimientoHucha(op) && fechaISO(op.date) >= inicio).reduce((s, op) => s + num(op.amount), 0);
  }
  const falta = Math.max(0, objetivo - actual);
  const pct = objetivo > 0 ? (actual / objetivo) * 100 : 0;

  let mesesRestantes = null;
  let necesarioMes = null;
  if (meta.fecha_objetivo) {
    const [fy, fm] = fechaISO(meta.fecha_objetivo).split('-').map(Number);
    mesesRestantes = Math.max(1, (fy - hoy.getFullYear()) * 12 + (fm - 1 - hoy.getMonth()) + 1);
    necesarioMes = falta / mesesRestantes;
  }
  // Ritmo: media neta de la hucha en los 3 últimos meses cerrados
  const porMes = agruparPorMes(ops, cuentasDinero);
  let c = mesAnterior(hoy.getFullYear(), hoy.getMonth());
  const netos = [];
  for (let i = 0; i < 3; i++) { netos.push(porMes[claveMes(c.y, c.m)]?.neto || 0); c = mesAnterior(c.y, c.m); }
  const ritmo = netos.reduce((s, v) => s + v, 0) / netos.length;
  return {
    modo,
    objetivo,
    actual,
    falta,
    pct,
    completada: actual >= objetivo,
    mesesRestantes,
    necesarioMes,
    ritmo,
    alDia: necesarioMes === null ? null : ritmo >= necesarioMes - 0.005
  };
};

// ---------------------------------------------------------------------------
// Ritmo de gasto de Cobee en el periodo (para el gráfico de la tarjeta)
// ---------------------------------------------------------------------------
// Devuelve el gasto acumulado por día del periodo, lo previsto a hoy si se
// reparte la carga por igual entre todos los días, y cuánto puedes gastar al día.
export const ritmoCobee = (ops, cuenta, periodo, { hoy = new Date() } = {}) => {
  const inicio = new Date(`${periodo.inicio}T00:00:00Z`);
  const fin = new Date(`${periodo.fin}T00:00:00Z`);
  const dias = Math.round((fin - inicio) / 86400000) + 1;
  const hoyUTC = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()));
  const diaHoy = Math.min(dias, Math.max(1, Math.round((hoyUTC - inicio) / 86400000) + 1));
  const porDia = new Array(dias).fill(0);
  let cargado = 0;
  (ops || []).forEach(op => {
    if (op.account_name !== cuenta || !op.date) return;
    const f = fechaISO(op.date);
    if (f < periodo.inicio || f > periodo.fin) return;
    const v = num(op.amount);
    if (op.type === 'gasto') {
      const i = Math.round((new Date(`${f}T00:00:00Z`) - inicio) / 86400000);
      porDia[Math.min(dias - 1, Math.max(0, i))] += v;
    } else {
      cargado += v;
    }
  });
  const acumulado = [];
  porDia.reduce((s, v, i) => { acumulado[i] = s + v; return s + v; }, 0);
  const usado = acumulado[diaHoy - 1] || 0;
  const previsto = cargado * (diaHoy / dias);
  const restantes = dias - diaHoy + 1;
  return {
    dias, diaHoy, cargado, usado, previsto,
    acumulado: acumulado.slice(0, diaHoy),
    diferencia: usado - previsto,
    porDiaDisponible: restantes > 0 ? Math.max(0, cargado - usado) / restantes : 0
  };
};
