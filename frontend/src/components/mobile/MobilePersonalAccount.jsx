import React, { useMemo, useRef, useState } from 'react';
import { Plus, PiggyBank, TrendingUp, TrendingDown, ArrowDownLeft, ArrowLeftRight, ChevronLeft, ChevronRight, ChevronDown, Trash2, Edit2, Settings, Bus, BarChart3, Utensils, Copy, CheckCircle2, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import MobileHeader from './MobileHeader';
import MobileSheet from './MobileSheet';
import api from '../../lib/api';
import useAuthStore from '../../stores/authStore';
import { usePrivacyFormatter } from '../../utils/privacyFormatter';
import CobeeConfigModal from '../user/CobeeConfigModal';
import { formatoPct } from '../../config/ahorro';
import {
  esCobee, cuentaLabel, tieneCobee, getCuentasSaldo, getCuentasDinero,
  DIA_CARGA_COBEE, diasRestantesPeriodo, fechaCorta, fechaISO, hoyISO, estiloCobee
} from '../../config/cuentasPersonales';
import { CATEGORIAS, CLASES_COLOR, esCategoriaFija, getCategoria } from '../../config/categorias';
import { comparar, conceptoSinEtiquetas, extraerEtiquetas, fechaRecurrente, parseImporte, tipoEsToEn } from '../../config/personal';
import { getMesRecordado, guardarMesRecordado } from '../../utils/mesRecordado';
import usePersonalData from '../../hooks/usePersonalData';
import useResumenPersonal from '../../hooks/useResumenPersonal';
import FormularioOperacion from '../user/personal/FormularioOperacion';
import AnalisisGasto from '../user/personal/AnalisisGasto';
import Recurrentes from '../user/personal/Recurrentes';
import RevisionMes from '../user/personal/RevisionMes';
import { MetaWidget, MetaEditor } from '../user/personal/Meta';
import { Delta, Etiquetas, InsigniaHoy, MiniLinea } from '../user/personal/ui';

const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const corto = (i) => meses[i].slice(0, 3);
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const FILTROS = [
  { v: 'todos', l: 'Todos' }, { v: 'gasto', l: 'Gastos' }, { v: 'ingreso', l: 'Ingresos' }, { v: 'hucha', l: 'Ahorro' },
  { v: 'retirada-hucha', l: 'Traspasos' }, { v: 'fijos', l: 'Fijos' }, { v: 'variables', l: 'Variables' },
  { v: 'cobee', l: 'Cobee', soloCobee: true }, { v: 'revisar', l: 'Por revisar' }
];

const tipoColor = (type) => (type === 'ingreso' ? 'text-green-600' : type === 'gasto' ? 'text-red-600' : type === 'hucha' ? 'text-emerald-600' : 'text-blue-600');
const tipoSign = (type) => (type === 'gasto' ? '-' : type === 'hucha' ? '→' : '+');

const MobilePersonalAccount = () => {
  const { user } = useAuthStore();
  const username = user?.username;
  const formatAmount = usePrivacyFormatter();
  const navigate = useNavigate();
  const cuentasUsuario = useMemo(() => getCuentasSaldo(username), [username]);
  const cuentasDinero = useMemo(() => getCuentasDinero(username), [username]);
  const conCobee = tieneCobee(username);

  const datos = usePersonalData({ conCobee });
  const { operaciones, metas, cobeeConfig, setCobeeConfig, revision, recargar, cargando, presupuestoDeMes } = datos;
  const diaCarga = cobeeConfig?.dia_carga || DIA_CARGA_COBEE;

  const [mesIdx, setMesIdx] = useState(() => getMesRecordado().mesIdx);
  const [año, setAño] = useState(() => getMesRecordado().año);
  const mesSeleccionado = meses[mesIdx];
  const claveMesSel = `${año}-${String(mesIdx + 1).padStart(2, '0')}`;
  const cambiarMes = (dir) => {
    let m = mesIdx + dir; let y = año;
    if (m < 0) { m = 11; y -= 1; } else if (m > 11) { m = 0; y += 1; }
    setMesIdx(m); setAño(y); guardarMesRecordado(m, y);
  };

  const presupuestoMes = useMemo(() => presupuestoDeMes(año, mesIdx), [presupuestoDeMes, año, mesIdx]);
  const r = useResumenPersonal({ operaciones, y: año, m: mesIdx, cuentasSaldo: cuentasUsuario, diaCarga, revision, presupuesto: presupuestoMes.valores });
  const { resumen, anterior, media, ritmo, ahorro } = r;
  const mesRevisado = revision.mesesRevisados.includes(claveMesSel);

  const [vista, setVista] = useState('resumen');
  const [filtro, setFiltro] = useState('todos');
  const [busqueda, setBusqueda] = useState('');
  const [sheet, setSheet] = useState(null); // null cerrado | { operacion }
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [showCategorias, setShowCategorias] = useState(false);
  const [toast, setToast] = useState(null);
  const [showEditBudget, setShowEditBudget] = useState(false);
  const [editBudgets, setEditBudgets] = useState({});
  const [showCobeeConfig, setShowCobeeConfig] = useState(false);
  const [metaEditando, setMetaEditando] = useState(undefined);
  const recurrentesRef = useRef(null);

  const avisar = (texto, ms = 2500) => { setToast(texto); setTimeout(() => setToast(null), ms); };

  const guardarOperacion = async (payload, { id } = {}) => {
    const res = id ? await api.put(`/api/user/operations/${id}`, payload) : await api.post('/api/user/operations', payload);
    await recargar();
    return res.data;
  };
  const eliminar = async (id) => { await api.delete(`/api/user/operations/${id}`); await recargar(); };
  const registrarRecurrente = async (rec, importe) => {
    await api.post('/api/user/operations', {
      type: tipoEsToEn(rec.tipo), date: fechaRecurrente(rec, año, mesIdx), amount: importe,
      description: rec.concepto, category: rec.tipo === 'gasto' ? rec.categoria : '', account_name: rec.cuenta
    });
    await recargar();
    avisar(`✓ ${rec.concepto} registrado`);
  };
  const ajusteBanco = async (cuenta, dif) => {
    await api.post('/api/user/operations', {
      type: dif > 0 ? 'income' : 'expense', date: hoyISO(), amount: Math.abs(dif),
      description: 'Ajuste saldo banco', category: 'Ajuste', account_name: cuenta
    });
    await recargar();
  };
  const guardarMeta = async (meta) => {
    if (meta.id) await api.put(`/api/user/goals/${meta.id}`, meta); else await api.post('/api/user/goals', meta);
    setMetaEditando(undefined); await recargar();
  };

  const idsRevisar = useMemo(() => new Set([...r.sinCat.map(o => o.id), ...r.duplicados.flatMap(d => [d.a.id, d.b.id])]), [r.sinCat, r.duplicados]);
  const q = busqueda.trim().toLowerCase();
  const opsFiltradas = r.opsMes.filter(op => {
    if (['gasto', 'ingreso', 'hucha', 'retirada-hucha'].includes(filtro) && op.type !== filtro) return false;
    if (filtro === 'fijos' && !(op.type === 'gasto' && esCategoriaFija(op.category))) return false;
    if (filtro === 'variables' && !(op.type === 'gasto' && !esCategoriaFija(op.category) && op.category !== 'Ajuste')) return false;
    if (filtro === 'cobee' && !esCobee(op.account_name)) return false;
    if (filtro === 'revisar' && !idsRevisar.has(op.id)) return false;
    if (q) {
      if (q.startsWith('#')) return extraerEtiquetas(op.description).some(t => t.startsWith(q.slice(1)));
      const imp = parseImporte(q);
      const okImporte = /^[0-9.,]+$/.test(q) && Number.isFinite(imp) && Math.abs(Math.abs(parseFloat(op.amount)) - imp) < 0.005;
      if (!`${op.description || ''} ${op.category || ''}`.toLowerCase().includes(q) && !okImporte) return false;
    }
    return true;
  }).sort((a, b) => fechaISO(b.date).localeCompare(fechaISO(a.date)) || b.id - a.id);

  const serieP = r.patrimonioSerie;
  const cambioPatrimonio = serieP.length > 1 ? serieP[serieP.length - 1].valor - serieP[serieP.length - 2].valor : 0;
  const maxSerie = Math.max(1, ...ahorro.serie.map(x => Math.abs(x.neto)));

  const cardCls = 'bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <MobileHeader title={`Cuenta ${username === 'xurxo' ? 'Xurxo' : 'Sonia'}`} />

      {toast && (
        <div className={`fixed top-16 left-4 right-4 z-[200] py-3 px-4 rounded-xl text-sm font-semibold text-center shadow-lg animate-fadeIn ${toast.startsWith('✓') ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>{toast}</div>
      )}

      {cargando && !operaciones.length ? (
        <div className="flex items-center justify-center py-20"><div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" /></div>
      ) : (
      <div className="px-4 py-4 pb-6 space-y-4">
        {/* Selector de mes */}
        <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-xl px-2 py-1.5 border border-slate-200 dark:border-slate-800">
          <button onClick={() => cambiarMes(-1)} className="p-2 text-slate-400 active:scale-90" aria-label="Mes anterior"><ChevronLeft className="w-5 h-5" /></button>
          <span className="text-sm font-bold text-slate-800 dark:text-white capitalize flex items-center gap-1.5">
            {mesSeleccionado} {año}
            {mesRevisado ? <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-label="Mes revisado" /> : r.avisos > 0 && <span className="w-2 h-2 rounded-full bg-amber-400" />}
          </span>
          <button onClick={() => cambiarMes(1)} className="p-2 text-slate-400 active:scale-90" aria-label="Mes siguiente"><ChevronRight className="w-5 h-5" /></button>
        </div>

        {/* Vistas: menos scroll y lo que toca en cada momento */}
        <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl sticky top-0 z-20" role="tablist">
          {[
            { v: 'resumen', l: 'Resumen', n: 0 },
            { v: 'movimientos', l: 'Movimientos', n: r.recurrentes.filter(x => !x.descartado && x.estado !== 'registrado').length },
            { v: 'revisar', l: 'Revisar', n: mesRevisado ? 0 : r.avisos }
          ].map(t => (
            <button key={t.v} role="tab" aria-selected={vista === t.v} onClick={() => setVista(t.v)}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 ${vista === t.v ? 'bg-white dark:bg-slate-800 text-purple-600 shadow-sm' : 'text-slate-500'}`}>
              {t.l}
              {t.n > 0 && <span className="min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-[9px] text-white flex items-center justify-center">{t.n}</span>}
            </button>
          ))}
        </div>

        {vista === 'resumen' && (<>
        {/* Hoy: patrimonio y cuentas */}
        <div className={cardCls}>
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Patrimonio neto</p>
            <InsigniaHoy />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">{formatAmount(r.patrimonio)}€</p>
              <p className="text-[11px] text-slate-400"><span className={cambioPatrimonio >= 0 ? 'text-emerald-600 font-semibold' : 'text-red-500 font-semibold'}>{cambioPatrimonio > 0 ? '+' : ''}{formatAmount(cambioPatrimonio)}€</span> este mes · dinero + hucha</p>
            </div>
            <div className="w-24 text-emerald-500"><MiniLinea valores={serieP.map(p => p.valor)} alto={28} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            {cuentasUsuario
              .map((c, i) => ({ c, saldo: r.saldos[c] || 0, i }))
              .filter(({ saldo, i }) => !conCobee || i === 0 || Math.abs(saldo) > 0.005)
              .map(({ c, saldo, i }) => (
                <div key={c} className="bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg flex justify-between">
                  <span className="text-xs font-medium text-slate-500">{c}{conCobee && i > 0 ? ' (sin uso)' : ''}</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">{formatAmount(saldo)}€</span>
                </div>
              ))}
            <div className="bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 rounded-lg flex justify-between">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Hucha</span>
              <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">{formatAmount(r.hucha)}€</span>
            </div>
          </div>
          {conCobee && (
            <div className="mt-2 rounded-lg bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/40 p-2">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-gradient-to-br from-purple-500 to-violet-700 text-white text-[11px] font-extrabold flex items-center justify-center">C</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-white">Cobee</span>
                  <span className="text-[8px] font-extrabold tracking-wider px-1.5 py-0.5 rounded-full bg-purple-600 text-white">RESTRINGIDO</span>
                </div>
                <button onClick={() => setShowCobeeConfig(true)} className="p-1.5 text-purple-600 active:scale-90" aria-label="Configurar Cobee"><Settings className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Comida', Icon: Utensils, p: r.periodoComida, color: '#f97316' },
                  { label: 'Transporte', Icon: Bus, p: r.periodoTransporte, color: '#0d9488' }
                ].map(({ label, Icon, p, color }) => (
                  <div key={label} className="bg-white dark:bg-slate-900 rounded-md px-2.5 py-1.5">
                    <span className="flex items-center gap-1 text-[10px] text-slate-500"><Icon className="w-3 h-3" />{label}</span>
                    <span className="block text-xs font-bold text-slate-900 dark:text-white">{formatAmount(p.saldo)}€ <span className="font-normal text-[10px] text-slate-400">de {formatAmount(p.cargado)}€</span></span>
                    <span className="block h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1">
                      <span className="block h-full rounded-full" style={{ width: `${p.cargado > 0 ? Math.max(0, Math.min(100, (p.saldo / p.cargado) * 100)) : 0}%`, backgroundColor: color }} />
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5">
                Periodo {fechaCorta(r.periodoComida.inicio)} – {fechaCorta(r.periodoComida.fin)} · quedan {diasRestantesPeriodo(r.periodoComida)} días · lo no usado se pierde
              </p>
            </div>
          )}
        </div>

        {/* El mes */}
        <div className={cardCls}>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Balance · {corto(mesIdx)}</p>
            <span className="text-[10px] text-slate-400">vs {corto(mesIdx === 0 ? 11 : mesIdx - 1)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-green-50 dark:bg-green-900/10 px-3 py-2 rounded-lg">
              <span className="text-[10px] font-bold text-green-600 uppercase block">Ingresos</span>
              <span className="text-sm font-bold text-green-700 tabular-nums">+{formatAmount(resumen.ingresos)}€</span>
              <span className="block"><Delta comp={comparar(resumen.ingresos, anterior.ingresos)} malo="baja" /></span>
              {resumen.ingresosCobee > 0 && <span className="block text-[10px] text-purple-600">Cobee +{formatAmount(resumen.ingresosCobee)}€</span>}
            </div>
            <div className="bg-red-50 dark:bg-red-900/10 px-3 py-2 rounded-lg">
              <span className="text-[10px] font-bold text-red-600 uppercase block">Gastos</span>
              <span className="text-sm font-bold text-red-700 tabular-nums">-{formatAmount(resumen.gastos)}€</span>
              <span className="block"><Delta comp={comparar(resumen.gastos, anterior.gastos)} malo="sube" /></span>
              {resumen.gastosCobee > 0 && <span className="block text-[10px] text-purple-600">Cobee {formatAmount(resumen.gastosCobee)}€</span>}
            </div>
          </div>
          {resumen.ahorroMes > 0 && (
            <div className="flex justify-between items-center mt-2 text-xs"><span className="text-emerald-600 font-semibold">A la hucha</span><span className="font-bold text-emerald-600 tabular-nums">-{formatAmount(resumen.ahorroMes)}€</span></div>
          )}
          {resumen.desdeHucha > 0 && (
            <div className="flex justify-between items-center mt-1 text-xs text-slate-500 dark:text-slate-400"><span>Desde la hucha (no es ingreso)</span><span className="font-bold tabular-nums">+{formatAmount(resumen.desdeHucha)}€</span></div>
          )}
          <div className="flex justify-between items-center mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Resultado</span>
            <span className={`text-sm font-extrabold tabular-nums ${resumen.resultado > 0 ? 'text-teal-600' : resumen.resultado === 0 ? 'text-amber-500' : 'text-orange-500'}`}>{resumen.resultado > 0 ? '+' : ''}{formatAmount(resumen.resultado)}€</span>
          </div>
          {media && (
            <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">Media {media.n} m: gastos {formatAmount(media.gastos)}€ <Delta comp={comparar(resumen.gastos, media.gastos)} malo="sube" /></p>
          )}
        </div>

        {/* Hucha */}
        <div className="bg-gradient-to-r from-emerald-50 to-green-50 dark:from-emerald-950/20 dark:to-green-950/20 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2"><PiggyBank className="w-4 h-4 text-emerald-600" /><span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Hucha · {corto(mesIdx)}</span></div>
            <div className="flex items-center gap-1">
              {ahorro.diferencia >= 0 ? <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> : <TrendingDown className="w-3.5 h-3.5 text-red-600" />}
              <span className={`text-xs font-bold ${ahorro.diferencia >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{ahorro.diferencia > 0 ? '+' : ''}{formatAmount(ahorro.diferencia)}€ · {formatoPct(ahorro.porcentaje)}</span>
            </div>
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <p className="text-xl font-extrabold text-emerald-900 dark:text-emerald-100">{formatAmount(ahorro.saldo)}€</p>
            <p className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">vs {corto(ahorro.mesAnterior.m)}: {formatAmount(ahorro.saldoAnterior)}€</p>
          </div>
          <div className="grid grid-cols-3 gap-1.5 mt-2 text-center">
            {[
              { label: 'Aportado', valor: `+${formatAmount(ahorro.aportado)}` },
              { label: 'Retirado', valor: `${ahorro.retirado > 0 ? '−' : ''}${formatAmount(ahorro.retirado)}` },
              { label: 'Neto', valor: `${ahorro.neto > 0 ? '+' : ''}${formatAmount(ahorro.neto)}` }
            ].map(({ label, valor }) => (
              <div key={label} className="bg-white/70 dark:bg-stone-900/50 rounded-md py-1">
                <span className="block text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{label}</span>
                <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">{valor}€</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1 h-9 mt-2" aria-label="Neto a la hucha de los últimos 6 meses">
            {ahorro.serie.map(x => {
              const h = Math.max(x.neto !== 0 ? 8 : 0, (Math.abs(x.neto) / maxSerie) * 50);
              return (
                <div key={`${x.y}-${x.m}`} className="flex-1 h-full flex flex-col">
                  <div className="flex-1 flex items-end"><div className="w-full rounded-t-sm bg-emerald-500" style={{ height: `${x.neto > 0 ? h * 2 : 0}%` }} /></div>
                  <div className="h-px bg-emerald-300 dark:bg-emerald-800" />
                  <div className="flex-1 flex items-start"><div className="w-full rounded-b-sm bg-red-400" style={{ height: `${x.neto < 0 ? h * 2 : 0}%` }} /></div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[9px] text-emerald-700/70 dark:text-emerald-400/70">
            <span>{corto(ahorro.serie[0].m)}</span><span>neto por mes</span><span>{corto(ahorro.serie[ahorro.serie.length - 1].m)}</span>
          </div>
          <div className="flex justify-between items-center mt-2 pt-2 border-t border-emerald-200 dark:border-emerald-800 text-xs">
            <span className="text-emerald-800 dark:text-emerald-300">Capacidad de ahorro</span>
            <span className="font-bold text-emerald-900 dark:text-emerald-100">{ahorro.capacidad > 0 ? '+' : ''}{formatAmount(ahorro.capacidad)}€ · {ahorro.tasa === null ? '—' : `${ahorro.tasa.toFixed(1).replace('.', ',')} %`}</span>
          </div>
        </div>

        {/* Presupuesto y ritmo */}
        {(() => {
          const valores = presupuestoMes.valores;
          const totalBudget = CATEGORIAS.reduce((s, c) => s + (valores[c.nombre] || 0), 0);
          const gastado = CATEGORIAS.reduce((s, c) => s + ((valores[c.nombre] || 0) > 0 || resumen.porCategoria[c.nombre].total > 0 ? resumen.porCategoria[c.nombre].total : 0), 0);
          const disponible = totalBudget - gastado;
          const porcentaje = totalBudget > 0 ? (gastado / totalBudget) * 100 : 0;
          const overBudget = gastado > totalBudget;
          const marca = ritmo.esActual ? ritmo.pctMes : null;
          return (
            <div className={cardCls}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-slate-500 uppercase">Presupuesto · ritmo</h3>
                <button onClick={() => { setEditBudgets({ ...valores }); setShowEditBudget(true); }} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 active:scale-95" aria-label="Editar presupuesto"><Edit2 className="w-3.5 h-3.5" /></button>
              </div>
              {presupuestoMes.heredadoDe && <p className="text-[10px] text-slate-400 -mt-1 mb-2">Usando el presupuesto de {meses[Number(presupuestoMes.heredadoDe.slice(5)) - 1]}.</p>}
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{formatAmount(totalBudget)}€</p>
                  <p className={`text-sm font-bold ${overBudget ? 'text-red-600' : 'text-slate-500 dark:text-slate-400'}`}>{formatAmount(gastado)}€ <span className="text-[10px] font-medium text-slate-400">gastado</span></p>
                </div>
                <div className="text-right">
                  <p className={`text-lg font-extrabold ${overBudget ? 'text-red-600' : (disponible === 0 ? 'text-amber-600' : 'text-green-600')}`}>{overBudget ? '-' : ''}{formatAmount(Math.abs(disponible))}€</p>
                  <p className="text-[10px] text-slate-400 font-medium">{overBudget ? 'sobrepasado' : (disponible === 0 ? 'exacto' : 'disponible')}</p>
                </div>
              </div>
              <div className="relative w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3">
                <div className={`h-3 rounded-full transition-all duration-700 ${overBudget ? 'bg-red-500' : porcentaje > (marca ?? 101) + 5 ? 'bg-amber-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(porcentaje, 100)}%` }} />
                {marca !== null && <div className="absolute -top-1 -bottom-1 w-0.5 bg-slate-800 dark:bg-white rounded" style={{ left: `${marca}%` }} />}
              </div>
              <div className="flex justify-between mt-1">
                <span className="text-[10px] font-bold text-slate-400">{Math.round(porcentaje)}%{marca !== null ? ` · mes al ${Math.round(marca)}%` : ''}</span>
                <span className={`text-[10px] font-bold ${overBudget ? 'text-red-500' : 'text-green-500'}`}>{overBudget ? '⚠️ Sobre presupuesto' : '✔️ Dentro'}</span>
              </div>
              {ritmo.esActual && (
                <p className={`mt-2 text-[11px] rounded-lg px-2.5 py-1.5 ${ritmo.sobrePresupuesto > 0 ? 'bg-amber-50 text-amber-800 dark:bg-amber-900/20 dark:text-amber-300' : 'bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                  A este ritmo cerrarás en <b>~{formatAmount(ritmo.proyeccion)}€</b>
                  {ritmo.sobrePresupuesto !== null && (ritmo.sobrePresupuesto > 0 ? <> · <b>{formatAmount(ritmo.sobrePresupuesto)}€ por encima</b></> : <> · {formatAmount(-ritmo.sobrePresupuesto)}€ por debajo</>)}
                </p>
              )}
              <button onClick={() => setShowCategorias(!showCategorias)} className="w-full flex items-center justify-between pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">Ver por categorías</span>
                <ChevronDown className={`w-4 h-4 text-purple-600 transition-transform duration-200 ${showCategorias ? 'rotate-180' : ''}`} />
              </button>
              {showCategorias && (
                <div className="mt-3 space-y-3">
                  {CATEGORIAS.map(cat => {
                    const CatIcon = cat.icon;
                    const budget = valores[cat.nombre] || 0;
                    const { total: spent, cobee: spentCobee } = resumen.porCategoria[cat.nombre];
                    if (budget === 0 && spent === 0) return null;
                    const remaining = budget - spent;
                    const pct = budget > 0 ? (spent / budget) * 100 : (spent > 0 ? 100 : 0);
                    const escala = budget > 0 ? budget : spent;
                    const pctDinero = escala > 0 ? ((spent - spentCobee) / escala) * 100 : 0;
                    const pctCobee = escala > 0 ? (spentCobee / escala) * 100 : 0;
                    const over = spent > budget;
                    return (
                      <div key={cat.nombre}>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${CLASES_COLOR[cat.color]}`}><CatIcon className="w-3 h-3" /></div>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{cat.nombre}</span>
                            {spentCobee > 0 && <span className="text-[9px] font-semibold text-purple-600">incl. {formatAmount(spentCobee)}€ Cobee</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold ${over ? 'text-red-600' : 'text-slate-900 dark:text-white'}`}>{formatAmount(spent)}€</span>
                            <span className="text-[10px] text-slate-400">/ {formatAmount(budget)}€</span>
                          </div>
                        </div>
                        <div className="relative w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2">
                          <div className="absolute inset-0 rounded-full overflow-hidden flex">
                            <div className="h-2" style={{ width: `${Math.min(pctDinero, 100)}%`, backgroundColor: cat.hex }} />
                            {pctCobee > 0 && <div className="h-2" style={{ width: `${Math.max(0, Math.min(pctCobee, 100 - Math.min(pctDinero, 100)))}%`, ...estiloCobee(cat.hex) }} />}
                          </div>
                          {marca !== null && budget > 0 && !cat.fija && <div className="absolute -top-0.5 -bottom-0.5 w-px bg-slate-500/70" style={{ left: `${marca}%` }} />}
                        </div>
                        <div className="flex justify-between mt-0.5">
                          <span className="text-[10px] text-slate-400">{Math.round(pct)}%</span>
                          <span className={`text-[10px] font-bold ${over ? 'text-red-500' : (remaining === 0 ? 'text-amber-600' : 'text-green-600')}`}>{over ? `-${formatAmount(Math.abs(remaining))}€` : (remaining === 0 ? 'exacto' : `${formatAmount(remaining)}€ libre`)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        <AnalisisGasto resumen={resumen} media={media} opsMes={r.opsMes} formatAmount={formatAmount} compacto
          onFiltrarCategoria={(cat) => { setFiltro('gasto'); setBusqueda(cat); setVista('movimientos'); }} />

        <MetaWidget metas={metas} operaciones={operaciones} cuentasDinero={cuentasUsuario} formatAmount={formatAmount} username={username} onEditar={(m) => setMetaEditando(m)} />

        <button onClick={() => navigate('/user-summary')} className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-purple-600 bg-purple-50 dark:bg-purple-900/20 active:scale-[0.98]">
          <BarChart3 className="w-4 h-4" /> Ver resumen anual personal
        </button>
        </>)}

        {vista === 'revisar' && (
        <RevisionMes
          mesNombre={capital(mesSeleccionado)} revisado={mesRevisado} onMarcar={(v) => datos.marcarMesRevisado(claveMesSel, v)}
          sinCat={r.sinCat} duplicados={r.duplicados} sugerencias={r.sugerencias} recurrentesSinRegistrar={r.recurrentesSinRegistrar}
          cuentasDinero={cuentasDinero} saldos={r.saldos} onAjuste={ajusteBanco}
          onRecategorizar={datos.recategorizar} onIgnorarDuplicado={datos.ignorarDuplicado} onEliminar={eliminar}
          onVerRecurrentes={() => setVista('movimientos')}
          formatAmount={formatAmount}
        />
        )}

        {vista === 'movimientos' && (<>
        {/* Recurrentes pendientes: registrar con un toque */}
        <div ref={recurrentesRef} className="scroll-mt-20">
          <Recurrentes recurrentes={r.recurrentes} mesNombre={capital(mesSeleccionado)} formatAmount={formatAmount}
            onRegistrar={registrarRecurrente} onDescartar={datos.descartarRecurrente} />
        </div>

        {/* Movimientos */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {FILTROS.filter(f => !f.soloCobee || conCobee).map(f => (
            <button key={f.v} onClick={() => setFiltro(f.v)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${filtro === f.v ? 'bg-purple-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-800'}`}>
              {f.l}{f.v === 'revisar' && idsRevisar.size ? ` · ${idsRevisar.size}` : ''}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar concepto, importe o #etiqueta"
            className="w-full h-10 pl-9 pr-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm" />
          {busqueda && <button onClick={() => setBusqueda('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400" aria-label="Borrar búsqueda"><X className="w-4 h-4" /></button>}
        </div>

        <div className="space-y-2">
          {opsFiltradas.length > 0 ? opsFiltradas.map((op) => {
            const cat = getCategoria(op.category);
            const CatIcon = op.type === 'gasto' ? cat.icon : op.type === 'ingreso' ? ArrowDownLeft : op.type === 'hucha' ? PiggyBank : ArrowLeftRight;
            const saldoInfo = r.saldosAcumulados[op.id] || {};
            const etiquetas = extraerEtiquetas(op.description);
            return (
              <div key={op.id} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-3 flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${op.type === 'gasto' ? CLASES_COLOR[cat.color] : op.type === 'ingreso' ? CLASES_COLOR.emerald : op.type === 'hucha' ? 'bg-teal-100 text-teal-600 dark:bg-teal-900/30' : CLASES_COLOR.blue}`}><CatIcon className="w-4 h-4" /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">{conceptoSinEtiquetas(op.description) || op.category || op.type}</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {fechaCorta(fechaISO(op.date))} · <span className={esCobee(op.account_name) ? 'text-purple-600 font-semibold' : ''}>{op.account_name === 'Ahorro' ? 'Hucha' : cuentaLabel(op.account_name)}</span>
                    {(cuentasUsuario.includes(op.account_name) || esCobee(op.account_name)) && <> · Saldo {formatAmount(saldoInfo.cuenta || 0)}€</>}
                  </p>
                  {etiquetas.length > 0 && <div className="flex flex-wrap gap-1 mt-0.5"><Etiquetas etiquetas={etiquetas} onClick={(t) => setBusqueda(`#${t}`)} /></div>}
                </div>
                <div className="text-right shrink-0">
                  <span className={`block text-sm font-bold tabular-nums ${tipoColor(op.type)}`}>{op.type !== 'gasto' && parseFloat(op.amount) < 0 ? '−' : tipoSign(op.type)}{formatAmount(Math.abs(parseFloat(op.amount)))}€</span>
                  <div className="flex items-center justify-end -mr-1 mt-0.5">
                    <button onClick={() => setSheet({ operacion: { ...op, id: undefined, date: hoyISO() } })} className="p-1.5 text-slate-300 active:text-sky-600" aria-label="Repetir hoy"><Copy className="w-4 h-4" /></button>
                    <button onClick={() => setSheet({ operacion: op })} className="p-1.5 text-slate-300 active:text-purple-600" aria-label="Editar movimiento"><Edit2 className="w-4 h-4" /></button>
                    <button onClick={() => setDeleteConfirm(op.id)} className="p-1.5 text-slate-300 active:text-red-500" aria-label="Eliminar movimiento"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>
            );
          }) : (
            <div className="text-center py-10"><p className="text-sm text-slate-400">{busqueda || filtro !== 'todos' ? 'Ningún movimiento con este filtro' : 'Sin operaciones este mes'}</p></div>
          )}
        </div>
        </>)}
      </div>
      )}

      {/* FAB */}
      <button onClick={() => setSheet({ operacion: null })} aria-label="Añadir movimiento"
        className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] z-[60] w-14 h-14 bg-purple-600 rounded-full shadow-lg shadow-purple-600/30 flex items-center justify-center text-white active:scale-90 transition-transform">
        <Plus className="w-6 h-6" />
      </button>

      {deleteConfirm && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-end justify-center" onClick={() => setDeleteConfirm(null)}>
          <div className="bg-white dark:bg-slate-900 rounded-t-2xl w-full p-5 space-y-3 safe-area-bottom animate-slideUp" onClick={e => e.stopPropagation()}>
            <p className="text-sm font-bold text-slate-900 dark:text-white text-center">¿Eliminar esta operación?</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold text-slate-600">Cancelar</button>
              <button onClick={async () => { try { await eliminar(deleteConfirm); avisar('✓ Eliminado'); } catch (e) { avisar('Error al eliminar', 3000); } setDeleteConfirm(null); }} className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-semibold">Eliminar</button>
            </div>
          </div>
        </div>
      )}

      {/* Alta / edición / repetir */}
      <MobileSheet isOpen={!!sheet} onClose={() => setSheet(null)} fullHeight
        title={sheet?.operacion?.id ? 'Editar movimiento' : sheet?.operacion ? 'Repetir movimiento' : 'Nuevo movimiento'}>
        {sheet && (
          <FormularioOperacion
            key={sheet.operacion?.id || (sheet.operacion ? 'repetir' : 'nuevo')}
            operacion={sheet.operacion}
            operaciones={operaciones}
            historial={r.historial}
            cuentasDinero={cuentasDinero}
            conCobee={conCobee}
            diaCarga={diaCarga}
            username={username}
            formatAmount={formatAmount}
            onGuardar={guardarOperacion}
            onDeshacer={eliminar}
            focoConcepto={!sheet.operacion}
            onGuardado={({ duplicado, editada }) => {
              setSheet(null);
              avisar(editada ? '✓ Movimiento actualizado'
                : duplicado ? `✓ Guardado · parece repetido del ${fechaCorta(fechaISO(duplicado.date))} (míralo en Revisión)` : '✓ Movimiento creado', duplicado ? 4500 : 2500);
            }}
            textoBoton={sheet.operacion?.id ? 'Guardar cambios' : 'Añadir movimiento'}
          />
        )}
      </MobileSheet>

      {conCobee && showCobeeConfig && (
        <CobeeConfigModal config={cobeeConfig} operaciones={operaciones} onClose={() => setShowCobeeConfig(false)}
          onSaved={(cfg) => { setCobeeConfig(cfg); setShowCobeeConfig(false); recargar(); }} />
      )}

      {metaEditando !== undefined && <MetaEditor meta={metaEditando} onGuardar={guardarMeta} onCerrar={() => setMetaEditando(undefined)} />}

      <MobileSheet isOpen={showEditBudget} onClose={() => setShowEditBudget(false)} title="Presupuesto por categoría" fullHeight>
        <div className="space-y-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Cuánto quieres gastar como máximo en cada categoría. Los meses siguientes lo usarán hasta que lo cambies.</p>
          <div className="space-y-3">
            {CATEGORIAS.map(cat => {
              const CatIcon = cat.icon;
              return (
                <div key={cat.nombre} className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${CLASES_COLOR[cat.color]}`}><CatIcon className="w-4 h-4" /></div>
                  <div className="flex-1 min-w-0">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">{cat.nombre}</label>
                    <div className="relative">
                      <input type="text" inputMode="decimal" value={editBudgets[cat.nombre] || ''}
                        onChange={(e) => setEditBudgets({ ...editBudgets, [cat.nombre]: parseImporte(e.target.value) || 0 })}
                        className="w-full h-11 px-3 pr-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold" placeholder="0" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">€</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="bg-purple-50 dark:bg-purple-950/20 rounded-xl p-3 border border-purple-200 dark:border-purple-800 flex items-center justify-between">
            <span className="text-xs font-bold text-purple-700 dark:text-purple-300 uppercase">Total presupuesto</span>
            <span className="text-base font-extrabold text-purple-700 dark:text-purple-300">{formatAmount(Object.values(editBudgets).reduce((s, v) => s + (v || 0), 0))}€</span>
          </div>
          <button
            onClick={async () => {
              try {
                await api.post(`/api/user/budgets/${año}/${mesIdx}`, { presupuestos: editBudgets });
                await recargar(); setShowEditBudget(false); avisar('✓ Presupuesto guardado');
              } catch (error) { avisar('Error al guardar presupuesto', 3000); }
            }}
            className="w-full py-3.5 bg-purple-600 text-white font-bold rounded-xl shadow-lg active:scale-[0.98] transition-transform text-sm">
            Guardar presupuesto
          </button>
        </div>
      </MobileSheet>
    </div>
  );
};

export default MobilePersonalAccount;
