// Cálculos de ahorro de la cuenta personal, compartidos por Mi Cuenta (escritorio
// y móvil) y el Resumen Anual para que todas las vistas den las mismas cifras.
//
// Dos conceptos distintos:
// - HUCHA (saldo): lo que hay guardado en la cuenta «Ahorro». Cambia por
//   aportaciones (entran) y retiradas (salen). Neto del mes = aportado − retirado.
// - CAPACIDAD DE AHORRO (flujo): lo que te sobra del mes con tu dinero.
//   = ingresos de dinero − gastos pagados con dinero.
//   No cuenta las retiradas de la hucha (no son ingresos, es tu propio ahorro
//   volviendo) ni Cobee (es en especie y lo no usado se pierde).
//
// Las operaciones llegan con los tipos en español (gasto, ingreso, hucha, retirada-hucha).

import { esCobee } from './cuentasPersonales';

const pad2 = (n) => String(n).padStart(2, '0');

// Mes de una operación sin problemas de zona horaria: { y, m } con m 0-11
export const mesDeFecha = (date) => {
  const match = String(date).match(/^(\d{4})-(\d{2})/);
  if (match) return { y: Number(match[1]), m: Number(match[2]) - 1 };
  const d = new Date(date);
  return { y: d.getFullYear(), m: d.getMonth() };
};

export const claveMes = (y, m) => `${y}-${pad2(m + 1)}`;

const mesAnterior = (y, m) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 });

// Operación que mueve el saldo de la hucha (cuenta Ahorro)
export const esMovimientoHucha = (op) =>
  ((op.type === 'hucha' || op.type === 'savings') && (op.account_name === 'Ahorro' || op.account_name === null)) ||
  ((op.type === 'retirada-hucha' || op.type === 'savings_withdrawal') && op.account_name === 'Ahorro');

const esRetiradaTipo = (op) => op.type === 'retirada-hucha' || op.type === 'savings_withdrawal';

const filaVacia = () => ({
  aportado: 0,        // entradas a la hucha
  retirado: 0,        // salidas de la hucha (en positivo)
  neto: 0,            // aportado − retirado = cambio del saldo de la hucha
  ingresosDinero: 0,  // ingresos a cuentas de dinero (sin Cobee, sin retiradas)
  gastosDinero: 0,    // gastos pagados con dinero
  ingresosCobee: 0,
  gastosCobee: 0,
  desdeHucha: 0       // lo retirado de la hucha que llegó a tus cuentas de dinero
});

// Agrupa las operaciones por mes. Devuelve { porMes: { 'YYYY-MM': fila } }
export const agruparPorMes = (ops, cuentasDinero = []) => {
  const porMes = {};
  (ops || []).forEach(op => {
    if (!op.date) return;
    const { y, m } = mesDeFecha(op.date);
    const clave = claveMes(y, m);
    const fila = porMes[clave] || (porMes[clave] = filaVacia());
    const cantidad = parseFloat(op.amount || 0);

    if (esMovimientoHucha(op)) {
      // El backend ya guarda el signo: positivo entra en la hucha, negativo sale
      if (cantidad >= 0) fila.aportado += cantidad;
      else fila.retirado += -cantidad;
      fila.neto += cantidad;
    } else if (op.category === 'Ajuste' && (op.type === 'ingreso' || op.type === 'income' || op.type === 'gasto' || op.type === 'expense')) {
      // Ajustes de saldo (cuadrar con el banco): mueven el saldo pero no son ingresos ni gastos
    } else if (op.type === 'ingreso' || op.type === 'income') {
      if (esCobee(op.account_name)) fila.ingresosCobee += cantidad;
      else fila.ingresosDinero += cantidad;
    } else if (op.type === 'gasto' || op.type === 'expense') {
      if (esCobee(op.account_name)) fila.gastosCobee += cantidad;
      else fila.gastosDinero += cantidad;
    } else if (esRetiradaTipo(op) && cuentasDinero.includes(op.account_name) && cantidad > 0) {
      // Entrada en una cuenta de dinero. Solo cuenta como «desde la hucha» si
      // su contrapartida salió de Ahorro (los traspasos entre cuentas se anulan).
      fila._entradasTraspaso = (fila._entradasTraspaso || 0) + cantidad;
    } else if (esRetiradaTipo(op) && cuentasDinero.includes(op.account_name) && cantidad < 0) {
      fila._salidasTraspaso = (fila._salidasTraspaso || 0) + -cantidad;
    }
  });
  Object.values(porMes).forEach(fila => {
    // Entradas a cuentas de dinero que no salieron de otra cuenta de dinero = venían de la hucha
    fila.desdeHucha = Math.max(0, (fila._entradasTraspaso || 0) - (fila._salidasTraspaso || 0));
    delete fila._entradasTraspaso;
    delete fila._salidasTraspaso;
  });
  return porMes;
};

// Saldo de la hucha al cierre de cada mes (acumulado desde el primer movimiento)
const saldoHastaMes = (porMes, y, m) => {
  const limite = claveMes(y, m);
  return Object.entries(porMes)
    .filter(([clave]) => clave <= limite)
    .reduce((s, [, fila]) => s + fila.neto, 0);
};

// Variación en % respecto a un saldo base. null cuando no hay base con la que comparar.
export const variacionPct = (actual, base) => (base > 0 ? ((actual - base) / base) * 100 : null);

const capacidadDe = (fila) => fila.ingresosDinero - fila.gastosDinero;
const tasaDe = (fila) => (fila.ingresosDinero > 0 ? (capacidadDe(fila) / fila.ingresosDinero) * 100 : null);

// Resumen para la tarjeta del mes seleccionado
export const resumenAhorroMes = (ops, y, m, { cuentasDinero = [], mesesSerie = 6 } = {}) => {
  const porMes = agruparPorMes(ops, cuentasDinero);
  const fila = porMes[claveMes(y, m)] || filaVacia();
  const ant = mesAnterior(y, m);
  const saldo = saldoHastaMes(porMes, y, m);
  const saldoAnterior = saldoHastaMes(porMes, ant.y, ant.m);

  // Serie de los últimos N meses (el último es el seleccionado)
  const serie = [];
  let cursor = { y, m };
  for (let i = 0; i < mesesSerie; i++) {
    const f = porMes[claveMes(cursor.y, cursor.m)] || filaVacia();
    serie.unshift({ y: cursor.y, m: cursor.m, neto: f.neto, saldo: saldoHastaMes(porMes, cursor.y, cursor.m) });
    cursor = mesAnterior(cursor.y, cursor.m);
  }

  return {
    saldo,
    saldoAnterior,
    diferencia: saldo - saldoAnterior, // = neto del mes
    porcentaje: variacionPct(saldo, saldoAnterior),
    aportado: fila.aportado,
    retirado: fila.retirado,
    neto: fila.neto,
    ingresosDinero: fila.ingresosDinero,
    gastosDinero: fila.gastosDinero,
    capacidad: capacidadDe(fila),
    tasa: tasaDe(fila),
    desdeHucha: fila.desdeHucha,
    mesAnterior: ant,
    serie
  };
};

// Evolución mes a mes de un año para el Resumen Anual
export const evolucionAnual = (ops, anio, { cuentasDinero = [], hoy = new Date() } = {}) => {
  const porMes = agruparPorMes(ops, cuentasDinero);
  const saldoInicio = saldoHastaMes(porMes, anio - 1, 11); // saldo a 31 dic del año anterior
  const hoyY = hoy.getFullYear();
  const hoyM = hoy.getMonth();

  let saldoPrevio = saldoInicio;
  const meses = Array.from({ length: 12 }, (_, m) => {
    const fila = porMes[claveMes(anio, m)] || filaVacia();
    const futuro = anio > hoyY || (anio === hoyY && m > hoyM);
    const saldoFin = saldoPrevio + fila.neto;
    const res = {
      m,
      ...fila,
      capacidad: capacidadDe(fila),
      tasa: tasaDe(fila),
      saldoFin,
      porcentaje: variacionPct(saldoFin, saldoPrevio),
      futuro
    };
    saldoPrevio = saldoFin;
    return res;
  });

  const transcurridos = meses.filter(x => !x.futuro);
  // Para la media, contar desde el primer mes con datos (si empezaste a registrar a mitad de año)
  const tieneDatos = (x) => x.aportado || x.retirado || x.ingresosDinero || x.gastosDinero || x.ingresosCobee || x.gastosCobee;
  const primerConDatos = saldoInicio !== 0 ? 0 : transcurridos.findIndex(tieneDatos);
  const mesesMedia = primerConDatos < 0 ? 0 : transcurridos.length - primerConDatos;
  const saldoFin = transcurridos.length ? transcurridos[transcurridos.length - 1].saldoFin : saldoInicio;
  const sum = (k) => meses.reduce((s, x) => s + x[k], 0);
  const aportado = sum('aportado');
  const retirado = sum('retirado');
  const ingresosDinero = sum('ingresosDinero');
  const gastosDinero = sum('gastosDinero');
  const capacidad = ingresosDinero - gastosDinero;
  const conMovimiento = transcurridos.filter(x => x.aportado > 0 || x.retirado > 0);
  const mejorMes = conMovimiento.reduce((best, x) => (!best || x.neto > best.neto ? x : best), null);
  const peorMes = conMovimiento.reduce((worst, x) => (!worst || x.neto < worst.neto ? x : worst), null);

  return {
    meses,
    saldoInicio,
    saldoFin,
    crecimiento: saldoFin - saldoInicio,
    crecimientoPct: variacionPct(saldoFin, saldoInicio),
    aportado,
    retirado,
    neto: aportado - retirado,
    mediaNeta: mesesMedia ? (saldoFin - saldoInicio) / mesesMedia : 0,
    mesesMedia,
    mesesTranscurridos: transcurridos.length,
    mesesConRetirada: transcurridos.filter(x => x.retirado > 0).length,
    mejorMes,
    peorMes: peorMes && peorMes.neto < 0 ? peorMes : null,
    ingresosDinero,
    gastosDinero,
    capacidad,
    tasa: ingresosDinero > 0 ? (capacidad / ingresosDinero) * 100 : null
  };
};

// '+5,6 %' / '−2,1 %' / '—'
export const formatoPct = (p) => {
  if (p === null || p === undefined || !Number.isFinite(p)) return '—';
  const txt = Math.abs(p).toFixed(1).replace('.', ',');
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${txt} %`;
};
