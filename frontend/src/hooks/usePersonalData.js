import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { normalizarOps } from '../config/personal';
import useCategoriasFijas from './useCategoriasFijas';

// Datos de la cuenta personal compartidos por escritorio y móvil.
// Una sola descarga del historial: el mes se filtra en el navegador
// (antes se pedían el mes y el historial completo en cada cambio de mes).
const usePersonalData = ({ conCobee }) => {
  const [operaciones, setOperaciones] = useState([]);
  const [presupuestos, setPresupuestos] = useState([]);
  const [metas, setMetas] = useState([]);
  const [cobeeConfig, setCobeeConfig] = useState(null);
  const [revision, setRevision] = useState({ mesesRevisados: [], recurrentesDescartados: [], duplicadosIgnorados: [] });
  const [cargando, setCargando] = useState(true);
  const categoriasFijas = useCategoriasFijas();

  const recargar = useCallback(async () => {
    const seguro = (p, fallback) => p.then(r => r.data).catch(err => { console.error(err); return fallback; });
    const [ops, budgets, goals, cobee, rev] = await Promise.all([
      seguro(api.get('/api/user/operations'), null),
      seguro(api.get('/api/user/budgets'), []),
      seguro(api.get('/api/user/goals'), []),
      conCobee ? seguro(api.get('/api/user/cobee'), null) : Promise.resolve(null),
      seguro(api.get('/api/user/revision'), null)
    ]);
    if (ops) setOperaciones(normalizarOps(ops));
    setPresupuestos(budgets || []);
    setMetas(goals || []);
    setCobeeConfig(cobee?.enabled ? cobee : null);
    if (rev) setRevision(rev);
    setCargando(false);
  }, [conCobee]);

  useEffect(() => { recargar(); }, [recargar]);

  // Presupuesto del mes: { valores: { categoria: cantidad }, heredadoDe: 'YYYY-MM' | null }.
  // Si un mes no tiene presupuesto se usa el del último mes que lo tenga, para
  // no tener que volver a escribirlo cada mes.
  const presupuestoDeMes = useCallback((y, m) => {
    const clave = `${y}-${String(m + 1).padStart(2, '0')}`;
    const delMes = presupuestos.filter(p => p.mes === clave);
    let filas = delMes;
    let heredadoDe = null;
    if (!delMes.some(p => parseFloat(p.cantidad) > 0)) {
      const anterior = presupuestos
        .filter(p => p.mes < clave && parseFloat(p.cantidad) > 0)
        .map(p => p.mes)
        .sort()
        .pop();
      if (anterior) {
        filas = presupuestos.filter(p => p.mes === anterior);
        heredadoDe = anterior;
      }
    }
    return { valores: Object.fromEntries(filas.map(p => [p.categoria, parseFloat(p.cantidad) || 0])), heredadoDe };
  }, [presupuestos]);

  const acciones = useMemo(() => ({
    marcarMesRevisado: async (mes, revisado) => {
      await api.put(`/api/user/revision/meses/${mes}`, { revisado });
      setRevision(r => ({
        ...r,
        mesesRevisados: revisado ? Array.from(new Set([...r.mesesRevisados, mes])) : r.mesesRevisados.filter(x => x !== mes)
      }));
    },
    descartarRecurrente: async (clave) => {
      await api.post('/api/user/revision/recurrentes', { clave });
      setRevision(r => ({ ...r, recurrentesDescartados: [...r.recurrentesDescartados, clave] }));
    },
    restaurarRecurrente: async (clave) => {
      await api.delete('/api/user/revision/recurrentes', { data: { clave } });
      setRevision(r => ({ ...r, recurrentesDescartados: r.recurrentesDescartados.filter(x => x !== clave) }));
    },
    ignorarDuplicado: async (clave) => {
      await api.post('/api/user/revision/duplicados', { clave });
      setRevision(r => ({ ...r, duplicadosIgnorados: [...r.duplicadosIgnorados, clave] }));
    },
    recategorizar: async (cambios) => {
      if (!cambios.length) return;
      await api.patch('/api/user/operations/categoria', { cambios });
      setOperaciones(ops => ops.map(op => {
        const c = cambios.find(x => x.id === op.id);
        return c ? { ...op, category: c.category } : op;
      }));
    },
    crearOperacion: (payload) => api.post('/api/user/operations', payload)
  }), []);

  return {
    fijas: categoriasFijas.fijas,
    fijasVersion: categoriasFijas.version,
    guardarFijas: categoriasFijas.guardarFijas,
    operaciones, presupuestos, metas, cobeeConfig, setCobeeConfig, revision,
    cargando, recargar, presupuestoDeMes, ...acciones
  };
};

export default usePersonalData;
