import { useMemo } from 'react';
import { resumenAhorroMes } from '../config/ahorro';
import { COBEE_COMIDA, COBEE_TRANSPORTE, esCobee, fechaISO, resumenCobeePeriodo } from '../config/cuentasPersonales';
import {
  detectarRecurrentes, historialConceptos, huchaTotal, mediaMesesAnteriores, opsDeMes,
  patrimonioSerie, posiblesDuplicados, resumenMes, ritmoMes, saldoCuenta, saldosAcumulados,
  sinCategorizar, sugerenciasRecategorizacion
} from '../config/personal';

// Todas las cifras de Mi Cuenta para el mes elegido, calculadas una vez y
// compartidas por escritorio y móvil.
const useResumenPersonal = ({ operaciones, y, m, cuentasSaldo, diaCarga, revision, presupuesto, fijasVersion = 0 }) => {
  const base = useMemo(() => {
    const saldos = Object.fromEntries(cuentasSaldo.map(c => [c, saldoCuenta(operaciones, c)]));
    const dinero = cuentasSaldo.reduce((s, c) => s + saldos[c], 0);
    const hucha = huchaTotal(operaciones);
    const periodoComida = resumenCobeePeriodo(operaciones, COBEE_COMIDA, new Date(), diaCarga);
    const periodoTransporte = resumenCobeePeriodo(operaciones, COBEE_TRANSPORTE, new Date(), diaCarga);
    // Cobee aprovechado en el año en curso (cargado frente a usado)
    const anio = new Date().getFullYear();
    const cobeeAnio = (operaciones || []).filter(op => esCobee(op.account_name) && fechaISO(op.date).startsWith(`${anio}-`))
      .reduce((acc, op) => {
        const v = parseFloat(op.amount || 0);
        if (op.type === 'gasto') acc.usado += v; else acc.cargado += v;
        return acc;
      }, { anio, cargado: 0, usado: 0 });
    cobeeAnio.pct = cobeeAnio.cargado > 0 ? Math.min(100, (cobeeAnio.usado / cobeeAnio.cargado) * 100) : 0;
    return {
      cobeeAnio,
      saldos,
      dinero,
      hucha,
      patrimonio: dinero + hucha,
      patrimonioSerie: patrimonioSerie(operaciones, cuentasSaldo, { meses: 12 }),
      periodoComida,
      periodoTransporte,
      cobeeTotal: periodoComida.saldo + periodoTransporte.saldo,
      historial: historialConceptos(operaciones),
      saldosAcumulados: saldosAcumulados(operaciones, cuentasSaldo, diaCarga),
      sugerencias: sugerenciasRecategorizacion(operaciones)
    };
  }, [operaciones, cuentasSaldo, diaCarga]);

  const mes = useMemo(() => {
    const opsMes = opsDeMes(operaciones, y, m);
    const resumen = resumenMes(operaciones, y, m, { cuentasDinero: cuentasSaldo });
    const ant = m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 };
    const anterior = resumenMes(operaciones, ant.y, ant.m, { cuentasDinero: cuentasSaldo });
    const media = mediaMesesAnteriores(operaciones, y, m, { cuentasDinero: cuentasSaldo });
    const recurrentes = detectarRecurrentes(operaciones, y, m, { descartados: revision.recurrentesDescartados });
    const fijosPendientes = recurrentes
      .filter(r => !r.descartado && r.estado === 'pendiente' && r.tipo === 'gasto')
      .reduce((s, r) => s + r.importe, 0);
    const presupuestoTotal = Object.values(presupuesto || {}).reduce((s, v) => s + (v || 0), 0);
    const ritmo = ritmoMes(resumen, y, m, { presupuesto: presupuestoTotal, fijosPendientes });
    const duplicados = posiblesDuplicados(opsMes, revision.duplicadosIgnorados);
    const sinCat = sinCategorizar(opsMes);
    const recurrentesSinRegistrar = recurrentes.filter(r => !r.descartado && (r.estado === 'falta' || r.vencido)).length;
    const ahorro = resumenAhorroMes(operaciones, y, m, { cuentasDinero: cuentasSaldo });
    return {
      opsMes, resumen, anterior, media, recurrentes, ritmo, presupuestoTotal, duplicados, sinCat,
      recurrentesSinRegistrar, ahorro,
      avisos: duplicados.length + sinCat.length + recurrentesSinRegistrar
    };
  // fijasVersion: recalcular cuando cambian las categorías fijas
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operaciones, y, m, cuentasSaldo, revision, presupuesto, fijasVersion]);

  return { ...base, ...mes };
};

export default useResumenPersonal;
