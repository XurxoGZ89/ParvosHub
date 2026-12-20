import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactPaginate from 'react-paginate';
import {
  Edit,
  Trash2,
  Copy,
  ChevronLeft,
  ChevronRight,
  X,
  PiggyBank,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CreditCard,
  BarChart3,
  Utensils as UtensilsIcon,
  Bus,
  Plus,
  CheckCircle2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import useAuthStore from '../../stores/authStore';
import bbvaLogo from '../../assets/BBVA_2019.svg.png';
import santanderLogo from '../../assets/santander.png';
import { usePrivacyFormatter } from '../../utils/privacyFormatter';
import {
  COBEE_COMIDA,
  CUENTAS_COBEE,
  esCobee,
  cuentaLabel,
  tieneCobee,
  getCuentasSaldo,
  getCuentasDinero,
  DIA_CARGA_COBEE,
  fechaISO,
  hoyISO
} from '../../config/cuentasPersonales';
import { CATEGORIAS, CLASES_COLOR, esCategoriaFija, getCategoria } from '../../config/categorias';
import {
  conceptoSinEtiquetas,
  extraerEtiquetas,
  fechaRecurrente,
  parseImporte,
  tipoEsToEn
} from '../../config/personal';
import { getMesRecordado, guardarMesRecordado } from '../../utils/mesRecordado';
import usePersonalData from '../../hooks/usePersonalData';
import useResumenPersonal from '../../hooks/useResumenPersonal';
import CobeeConfigModal from './CobeeConfigModal';
import FormularioOperacion from './personal/FormularioOperacion';
import PresupuestoMes from './personal/PresupuestoMes';
import Recurrentes from './personal/Recurrentes';
import RevisionMes from './personal/RevisionMes';
import TarjetasResumen from './personal/TarjetasResumen';
import { MetaWidget, MetaEditor } from './personal/Meta';
import { Etiquetas, ToggleFijo } from './personal/ui';

const meses = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
];
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const tipoLabel = (tipo, op) => {
  if (tipo === 'retirada-hucha') return /^Traspaso Ahorro/.test(op?.description || '') ? 'Retirada' : 'Traspaso';
  return { gasto: 'Gasto', ingreso: 'Ingreso', hucha: 'Ahorro' }[tipo] || tipo;
};

// Filtros rápidos de la tabla de movimientos
const CHIPS = [
  { v: 'fijos', l: 'Fijos' },
  { v: 'variables', l: 'Variables' },
  { v: 'cobee', l: 'Cobee' },
  { v: 'revisar', l: 'Por revisar' }
];

const UserAccount = () => {
  const { user } = useAuthStore();
  const username = user?.username;
  const formatAmount = usePrivacyFormatter();
  const navigate = useNavigate();

  // Cuentas según usuario
  const cuentasUsuario = useMemo(() => getCuentasSaldo(username), [username]); // dinero (incluye cuentas antiguas)
  const cuentasDinero = useMemo(() => getCuentasDinero(username), [username]);  // seleccionables
  const conCobee = tieneCobee(username);

  const datos = usePersonalData({ conCobee });
  const { operaciones: todasLasOperaciones, metas, cobeeConfig, setCobeeConfig, revision, recargar } = datos;
  const diaCarga = cobeeConfig?.dia_carga || DIA_CARGA_COBEE;

  // Mes seleccionado (recordado entre pantallas)
  const [mesIdx, setMesIdx] = useState(() => getMesRecordado().mesIdx);
  const [año, setAño] = useState(() => getMesRecordado().año);
  const mesSeleccionado = meses[mesIdx];
  const claveMesSel = `${año}-${String(mesIdx + 1).padStart(2, '0')}`;
  const cambiarMes = (dir) => {
    let m = mesIdx + dir;
    let y = año;
    if (m < 0) { m = 11; y -= 1; } else if (m > 11) { m = 0; y += 1; }
    setMesIdx(m); setAño(y); setPaginaActual(0);
    guardarMesRecordado(m, y);
  };

  const { presupuestoDeMes } = datos;
  const presupuestoMes = useMemo(() => presupuestoDeMes(año, mesIdx), [presupuestoDeMes, año, mesIdx]);
  const r = useResumenPersonal({
    operaciones: todasLasOperaciones, y: año, m: mesIdx, cuentasSaldo: cuentasUsuario,
    diaCarga, revision, presupuesto: presupuestoMes.valores, fijasVersion: datos.fijasVersion
  });
  const { resumen, media, ritmo, ahorro } = r;
  const operacionesDelMes = r.opsMes;
  const saldosAcumulados = r.saldosAcumulados;
  const mesRevisado = revision.mesesRevisados.includes(claveMesSel);

  // Tabla de movimientos
  const [filtros, setFiltros] = useState({ tipo: 'todos', categoria: 'todas', cuenta: 'todas' });
  const [chip, setChip] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [ordenamiento, setOrdenamiento] = useState({ columna: 'fecha', direccion: 'desc' });
  const [paginaActual, setPaginaActual] = useState(0);
  const [itemsPorPagina, setItemsPorPagina] = useState(10);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1024);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Modales y formulario
  const [modalEliminar, setModalEliminar] = useState({ abierto: false, id: null });
  const [editando, setEditando] = useState(null);
  const [repetir, setRepetir] = useState(null);
  const [claveFoco, setClaveFoco] = useState(0);
  const [modalEditarPresupuesto, setModalEditarPresupuesto] = useState(false);
  const [presupuestosEditables, setPresupuestosEditables] = useState({});
  const [fijasEditables, setFijasEditables] = useState([]);
  const [metaEditando, setMetaEditando] = useState(undefined); // undefined = cerrado, null = nueva
  const [modalCobee, setModalCobee] = useState(false);
  const tablaRef = useRef(null);
  const formRef = useRef(null);
  const recurrentesRef = useRef(null);

  // ---------------------------------------------------------------------------
  // Acciones
  // ---------------------------------------------------------------------------
  const guardarOperacion = async (payload, { id } = {}) => {
    const res = id
      ? await api.put(`/api/user/operations/${id}`, payload)
      : await api.post('/api/user/operations', payload);
    await recargar();
    if (id) setEditando(null);
    setRepetir(null);
    return res.data;
  };
  const eliminarOperacion = async (id) => {
    await api.delete(`/api/user/operations/${id}`);
    await recargar();
  };
  const registrarRecurrente = async (rec, importe) => {
    await api.post('/api/user/operations', {
      type: tipoEsToEn(rec.tipo),
      date: fechaRecurrente(rec, año, mesIdx),
      amount: importe,
      description: rec.concepto,
      category: rec.tipo === 'gasto' ? rec.categoria : '',
      account_name: rec.cuenta
    });
    await recargar();
  };
  const ajusteBanco = async (cuenta, diferencia) => {
    await api.post('/api/user/operations', {
      type: diferencia > 0 ? 'income' : 'expense',
      date: hoyISO(),
      amount: Math.abs(diferencia),
      description: 'Ajuste saldo banco',
      category: 'Ajuste',
      account_name: cuenta
    });
    await recargar();
  };
  const repetirOperacion = (op) => {
    setRepetir({ ...op, id: undefined, date: hoyISO() });
    setClaveFoco(k => k + 1);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const guardarMeta = async (meta) => {
    if (meta.id) await api.put(`/api/user/goals/${meta.id}`, meta);
    else await api.post('/api/user/goals', meta);
    setMetaEditando(undefined);
    await recargar();
  };
  const handleGuardarPresupuestos = async () => {
    await api.post(`/api/user/budgets/${año}/${mesIdx}`, { presupuestos: presupuestosEditables });
    await datos.guardarFijas(fijasEditables);
    setModalEditarPresupuesto(false);
    await recargar();
  };
  const filtrarCategoria = (categoria) => {
    setFiltros({ tipo: 'gasto', categoria, cuenta: 'todas' });
    setChip(null);
    setPaginaActual(0);
    tablaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // ---------------------------------------------------------------------------
  // Filtrado, búsqueda (concepto, categoría, importe o #etiqueta) y orden
  // ---------------------------------------------------------------------------
  const idsRevisar = useMemo(() => new Set([
    ...r.sinCat.map(op => op.id),
    ...r.duplicados.flatMap(d => [d.a.id, d.b.id])
  ]), [r.sinCat, r.duplicados]);

  const operacionesFiltradas = operacionesDelMes.filter(op => {
    if (filtros.tipo !== 'todos' && op.type !== filtros.tipo) return false;
    if (filtros.categoria !== 'todas' && op.category !== filtros.categoria) return false;
    if (filtros.cuenta !== 'todas' && op.account_name !== filtros.cuenta) return false;
    if (chip === 'fijos' && !(op.type === 'gasto' && esCategoriaFija(op.category))) return false;
    if (chip === 'variables' && !(op.type === 'gasto' && !esCategoriaFija(op.category) && op.category !== 'Ajuste')) return false;
    if (chip === 'cobee' && !esCobee(op.account_name)) return false;
    if (chip === 'revisar' && !idsRevisar.has(op.id)) return false;
    const q = busqueda.trim().toLowerCase();
    if (q) {
      if (q.startsWith('#')) return extraerEtiquetas(op.description).some(t => t.startsWith(q.slice(1)));
      const importe = parseImporte(q);
      const coincideImporte = Number.isFinite(importe) && /^[0-9.,]+$/.test(q) &&
        (Math.abs(Math.abs(parseFloat(op.amount)) - importe) < 0.005 || String(Math.abs(parseFloat(op.amount))).startsWith(q.replace(',', '.')));
      const texto = `${op.description || ''} ${op.category || ''}`.toLowerCase();
      if (!texto.includes(q) && !coincideImporte) return false;
    }
    return true;
  });

  const operacionesOrdenadas = [...operacionesFiltradas].sort((a, b) => {
    let comparacion = 0;
    switch (ordenamiento.columna) {
      case 'fecha': comparacion = fechaISO(a.date).localeCompare(fechaISO(b.date)) || a.id - b.id; break;
      case 'tipo': comparacion = (a.type || '').localeCompare(b.type || ''); break;
      case 'cantidad': comparacion = Math.abs(parseFloat(a.amount || 0)) - Math.abs(parseFloat(b.amount || 0)); break;
      case 'categoria': comparacion = (a.category || '').localeCompare(b.category || ''); break;
      case 'cuenta': comparacion = (a.account_name || '').localeCompare(b.account_name || ''); break;
      default: comparacion = 0;
    }
    return ordenamiento.direccion === 'asc' ? comparacion : -comparacion;
  });

  const indexOfFirstItem = paginaActual * itemsPorPagina;
  const indexOfLastItem = indexOfFirstItem + itemsPorPagina;
  const operacionesPaginadas = operacionesOrdenadas.slice(indexOfFirstItem, indexOfLastItem);
  const totalPaginas = Math.ceil(operacionesFiltradas.length / itemsPorPagina);
  const hayFiltros = filtros.tipo !== 'todos' || filtros.categoria !== 'todas' || filtros.cuenta !== 'todas' || chip || busqueda;
  const limpiarFiltros = () => { setFiltros({ tipo: 'todos', categoria: 'todas', cuenta: 'todas' }); setChip(null); setBusqueda(''); setPaginaActual(0); };

  const handleOrdenar = (columna) => {
    setOrdenamiento(o => (o.columna === columna
      ? { columna, direccion: o.direccion === 'asc' ? 'desc' : 'asc' }
      : { columna, direccion: 'asc' }));
  };
  const formatearFecha = (fecha) => (fecha ? fechaISO(fecha) : '');

  const selectCls = (activo) => `bg-white dark:bg-stone-800 border-2 rounded-lg text-xs font-semibold px-2 py-1.5 cursor-pointer transition-all focus:outline-none ${activo ? 'border-purple-500 dark:border-purple-400 text-purple-700 dark:text-purple-300' : 'border-slate-200 dark:border-stone-700 hover:border-slate-300'}`;

  return (
    <div className="pb-8 lg:p-8 lg:space-y-8">
      {/* Cabecera con selector de mes */}
      <div className="sticky top-0 z-30 bg-white dark:bg-stone-950 lg:bg-transparent lg:relative p-4 lg:p-0 border-b lg:border-0 border-slate-200 dark:border-stone-800">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-3 lg:gap-4">
          <h1 className="text-xl lg:text-2xl font-bold tracking-tight lg:order-1">
            Mi Cuenta Personal - {username === 'xurxo' ? 'Xurxo' : 'Sonia'}
          </h1>
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-stone-900 p-1.5 rounded-xl shadow-sm lg:order-2 lg:mx-auto">
            <button onClick={() => cambiarMes(-1)} className="p-2.5 hover:bg-white dark:hover:bg-stone-800 rounded-lg transition-colors active:scale-95" aria-label="Mes anterior">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="px-6 py-2 text-sm lg:text-base font-bold whitespace-nowrap min-w-[160px] text-center flex items-center justify-center gap-1.5">
              {capital(mesSeleccionado)} {año}
              {mesRevisado
                ? <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-label="Mes revisado" />
                : r.avisos > 0 && <span className="w-2 h-2 rounded-full bg-amber-400" title={`${r.avisos} aviso(s) en la revisión del mes`} />}
            </div>
            <button onClick={() => cambiarMes(1)} className="p-2.5 hover:bg-white dark:hover:bg-stone-800 rounded-lg transition-colors active:scale-95" aria-label="Mes siguiente">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <div className="lg:order-3 lg:w-[120px] flex lg:justify-end">
            <button onClick={() => navigate('/user-summary')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-colors whitespace-nowrap">
              <BarChart3 className="w-4 h-4" /> Resumen anual
            </button>
          </div>
        </div>
      </div>

      {/* Fila 1: lo que tienes hoy · Cobee · el mes · hucha */}
      <div className="p-4 lg:p-0">
        <TarjetasResumen
          r={r}
          ahorro={ahorro}
          mesIdx={mesIdx}
          cuentasUsuario={cuentasUsuario}
          conCobee={conCobee}
          transporteSegunUso={cobeeConfig?.transporte_modo === 'uso'}
          operaciones={todasLasOperaciones}
          cargando={datos.cargando && !todasLasOperaciones.length}
          formatAmount={formatAmount}
          onCobee={() => setModalCobee(true)}
          onCuenta={(cuenta) => { setFiltros({ tipo: 'todos', categoria: 'todas', cuenta }); tablaRef.current?.scrollIntoView({ behavior: 'smooth' }); }}
        />
      </div>

      <div className="grid grid-cols-12 gap-4 lg:gap-6 p-4 lg:p-0">
        {/* Columna principal */}
        <div className="col-span-12 lg:col-span-8 space-y-4 lg:space-y-6">
          <PresupuestoMes
            resumen={resumen}
            media={media}
            ritmo={ritmo}
            presupuesto={presupuestoMes}
            opsMes={operacionesDelMes}
            formatAmount={formatAmount}
            mesIdx={mesIdx}
            onFiltrarCategoria={filtrarCategoria}
            onEditarPresupuesto={() => {
              setPresupuestosEditables(Object.fromEntries(CATEGORIAS.map(c => [c.nombre, presupuestoMes.valores[c.nombre] || 0])));
              setFijasEditables(datos.fijas);
              setModalEditarPresupuesto(true);
            }}
          />

          {/* Movimientos */}
          <div ref={tablaRef} className="bg-white dark:bg-stone-900 rounded-xl border border-slate-200 dark:border-stone-800 shadow-sm overflow-hidden scroll-mt-4">
            <div className="p-4 lg:p-5 border-b border-slate-100 dark:border-stone-800 bg-slate-50/50 dark:bg-stone-900/50">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <h3 className="font-bold text-base lg:text-lg">Movimientos <span className="text-xs font-semibold text-slate-400">{operacionesFiltradas.length}</span></h3>
                  {isMobile && (
                    <button onClick={() => setShowMobileFilters(!showMobileFilters)} className="px-4 py-2.5 bg-purple-600 text-white rounded-xl font-bold text-sm">Filtros</button>
                  )}
                  <div className={`${isMobile && !showMobileFilters ? 'hidden' : 'flex'} flex-wrap items-center gap-2`}>
                    <select value={filtros.tipo} onChange={(e) => { setFiltros({ ...filtros, tipo: e.target.value }); setPaginaActual(0); }} className={selectCls(filtros.tipo !== 'todos')}>
                      <option value="todos">Tipo: Todos</option>
                      <option value="gasto">Gasto</option>
                      <option value="ingreso">Ingreso</option>
                      <option value="hucha">Ahorro</option>
                      <option value="retirada-hucha">Traspaso / retirada</option>
                    </select>
                    <select value={filtros.categoria} onChange={(e) => { setFiltros({ ...filtros, categoria: e.target.value }); setPaginaActual(0); }} className={selectCls(filtros.categoria !== 'todas')}>
                      <option value="todas">Categoría: Todas</option>
                      {CATEGORIAS.map(cat => <option key={cat.nombre} value={cat.nombre}>{cat.nombre}</option>)}
                      <option value="Ajuste">Ajuste</option>
                    </select>
                    <select value={filtros.cuenta} onChange={(e) => { setFiltros({ ...filtros, cuenta: e.target.value }); setPaginaActual(0); }} className={selectCls(filtros.cuenta !== 'todas')}>
                      <option value="todas">Cuenta: Todas</option>
                      {[...cuentasUsuario, 'Ahorro', ...(conCobee ? CUENTAS_COBEE : [])].map(c => <option key={c} value={c}>{c === 'Ahorro' ? 'Hucha' : cuentaLabel(c)}</option>)}
                    </select>
                    {hayFiltros && (
                      <button onClick={limpiarFiltros} className="h-[34px] px-2 bg-red-100 hover:bg-red-200 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg flex items-center" title="Limpiar filtros">
                        <X className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CHIPS.map(c => {
                    const n = c.v === 'revisar' ? idsRevisar.size : null;
                    if (c.v === 'cobee' && !conCobee) return null;
                    return (
                      <button key={c.v} type="button" onClick={() => { setChip(chip === c.v ? null : c.v); setPaginaActual(0); }}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${chip === c.v ? 'bg-purple-600 text-white' : 'bg-white dark:bg-stone-800 border border-slate-200 dark:border-stone-700 text-slate-600 dark:text-slate-300 hover:border-purple-300'}`}>
                        {c.l}{n ? ` · ${n}` : ''}
                      </button>
                    );
                  })}
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input type="text" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPaginaActual(0); }}
                    placeholder="Buscar por concepto, categoría, importe o #etiqueta…"
                    className="w-full pl-10 pr-10 py-3 lg:py-2.5 bg-white dark:bg-stone-800 border border-slate-200 dark:border-stone-700 rounded-xl lg:rounded-lg text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500" />
                  {busqueda && (
                    <button onClick={() => setBusqueda('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1" aria-label="Borrar búsqueda"><X className="w-4 h-4" /></button>
                  )}
                </div>
              </div>
            </div>

            {/* Tabla Desktop / Cards Móvil */}
            {isMobile ? (
              /* Vista de Cards para Móvil */
              <div className="divide-y divide-slate-100 dark:divide-stone-800">
                {operacionesPaginadas.map((op) => {
                  const saldoInfo = saldosAcumulados[op.id] || {};
                  return (
                  <div key={op.id} className="p-4 hover:bg-slate-50 dark:hover:bg-stone-800/50 active:bg-slate-100 dark:active:bg-stone-800 transition-colors">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            op.type === 'gasto' ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' :
                            op.type === 'ingreso' ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' :
                            op.type === 'hucha' ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' :
                            'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                          }`}>
                            {tipoLabel(op.type, op)}
                          </span>
                          <span className="text-xs text-slate-400 font-medium">{formatearFecha(op.date)}</span>
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {conceptoSinEtiquetas(op.description) || op.category}
                        </p>
                        <div className="flex flex-wrap gap-1"><Etiquetas etiquetas={extraerEtiquetas(op.description)} onClick={(t) => setBusqueda(`#${t}`)} /></div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-slate-500 dark:text-slate-400">{op.category}</span>
                          <span className="text-xs text-slate-300 dark:text-slate-600">•</span>
                          <span className={`text-xs ${esCobee(op.account_name) ? 'text-purple-600 dark:text-purple-400 font-semibold' : 'text-slate-500 dark:text-slate-400'}`}>{cuentaLabel(op.account_name)}</span>
                          {(op.account_name === cuentasUsuario[0] || op.account_name === cuentasUsuario[1] || esCobee(op.account_name)) && op.type !== 'savings' && (
                            <>
                              <span className="text-xs text-slate-300 dark:text-slate-600">•</span>
                              <span className="text-[11px] font-semibold text-slate-400">
                                Saldo: {formatAmount(saldoInfo.cuenta || 0)}€
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <div className="flex flex-col items-end">
                          <span className={`text-lg font-bold ${
                            op.type === 'gasto' ? 'text-red-500' : 'text-emerald-500'
                          }`}>
                            {formatAmount(parseFloat(op.amount) || 0)} €
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400 mt-0.5">
                            {formatAmount(saldoInfo.total || 0)}€
                          </span>
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => repetirOperacion(op)}
                            className="p-2 rounded-lg bg-sky-50 dark:bg-sky-900/20 text-sky-600 dark:text-sky-400 active:scale-95 transition-all"
                            aria-label="Repetir hoy"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => setEditando(op)}
                            className="p-2 rounded-lg bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 active:scale-95 transition-all"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => setModalEliminar({ abierto: true, id: op.id })}
                            className="p-2 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 active:scale-95 transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
                })}
              </div>
            ) : (
              /* Vista de Tabla para Desktop */
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="sticky top-0 bg-slate-50/95 dark:bg-stone-800/95 backdrop-blur-sm z-10 border-b-2 border-slate-200 dark:border-stone-700">
                    <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      <th className="pl-5 pr-3 py-3 whitespace-nowrap">
                        <button 
                          onClick={() => handleOrdenar('fecha')}
                          className="flex items-center gap-1 hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
                        >
                          Fecha
                          {ordenamiento.columna === 'fecha' ? (
                            ordenamiento.direccion === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-30" />
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3 whitespace-nowrap">
                        <button 
                          onClick={() => handleOrdenar('tipo')}
                          className="flex items-center gap-1 hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
                        >
                          Tipo
                          {ordenamiento.columna === 'tipo' ? (
                            ordenamiento.direccion === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-30" />
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">
                        <button 
                          onClick={() => handleOrdenar('cantidad')}
                          className="inline-flex items-center gap-1 ml-auto hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
                        >
                          Importe
                          {ordenamiento.columna === 'cantidad' ? (
                            ordenamiento.direccion === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-30" />
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3 whitespace-nowrap">
                        <button 
                          onClick={() => handleOrdenar('cuenta')}
                          className="flex items-center gap-1 hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
                        >
                          Cuenta
                          {ordenamiento.columna === 'cuenta' ? (
                            ordenamiento.direccion === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-30" />
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3">
                        <button
                          onClick={() => handleOrdenar('categoria')}
                          className="flex items-center gap-1 hover:text-purple-600 dark:hover:text-purple-400 transition-colors"
                        >
                          Concepto
                          {ordenamiento.columna === 'categoria' ? (
                            ordenamiento.direccion === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-30" />
                          )}
                        </button>
                      </th>
                      <th className="pl-3 pr-5 py-3 text-right whitespace-nowrap">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-stone-800">
                    {operacionesPaginadas.map((op) => {
                      const saldoInfo = saldosAcumulados[op.id] || {};
                      const fechaFormateada = formatearFecha(op.date); // YYYY-MM-DD
                      const [anyo, , dia] = fechaFormateada.split('-').map(Number);
                      const fechaObj = new Date(fechaFormateada);
                      const mesNombre = fechaObj.toLocaleString('es-ES', { month: 'short' }).replace('.', '');
                      const anyoActual = new Date().getFullYear();
                      return (
                      <tr key={op.id} className={`group hover:bg-purple-50/30 dark:hover:bg-stone-800/40 transition-colors ${esCobee(op.account_name) ? 'bg-purple-50/40 dark:bg-purple-900/10' : ''}`}>
                        {/* Fecha */}
                        <td className="pl-5 pr-3 py-3 whitespace-nowrap">
                          <div className="flex items-baseline gap-1">
                            <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{dia}</span>
                            <span className="text-xs font-medium text-slate-400 dark:text-slate-500 capitalize">{mesNombre}</span>
                            {anyo !== anyoActual && (
                              <span className="text-[10px] text-slate-300 dark:text-slate-600">{anyo}</span>
                            )}
                          </div>
                        </td>
                        {/* Tipo */}
                        <td className="px-3 py-3">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${
                            op.type === 'gasto' ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' :
                            op.type === 'ingreso' ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' :
                            op.type === 'hucha' ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' :
                            'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                          }`}>
                            {tipoLabel(op.type, op)}
                          </span>
                        </td>
                        {/* Importe + Saldo total */}
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end">
                            <span className={`text-sm font-bold tabular-nums ${
                              op.type === 'gasto' ? 'text-red-500' : 
                              parseFloat(op.amount) < 0 ? 'text-slate-500' :
                              'text-emerald-500'
                            }`}>
                              {op.type === 'gasto' || parseFloat(op.amount) < 0 ? '−' : '+'}{formatAmount(Math.abs(parseFloat(op.amount)) || 0)} €
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums mt-0.5">
                              {formatAmount(saldoInfo.total || 0)}€
                            </span>
                          </div>
                        </td>
                        {/* Cuenta */}
                        <td className="px-3 py-3">
                          <div className="flex flex-col items-center gap-1">
                            {user?.username === 'xurxo' && op.account_name === 'Santander' ? (
                              <img src={santanderLogo} alt="Santander" className="w-6 h-6 object-contain" title="Santander" />
                            ) : user?.username !== 'xurxo' && op.account_name === 'BBVA' ? (
                              <img src={bbvaLogo} alt="BBVA" className="w-6 h-6 object-contain" title="BBVA" />
                            ) : op.account_name === 'Prepago' ? (
                              <div className="w-6 h-6 bg-purple-50 dark:bg-purple-900/20 rounded flex items-center justify-center border border-purple-100 dark:border-purple-800/30" title="Prepago">
                                <CreditCard className="w-3.5 h-3.5 text-purple-600" />
                              </div>
                            ) : esCobee(op.account_name) ? (
                              <div className="w-6 h-6 bg-gradient-to-br from-purple-500 to-violet-700 rounded flex items-center justify-center" title={cuentaLabel(op.account_name)}>
                                {op.account_name === COBEE_COMIDA
                                  ? <UtensilsIcon className="w-3.5 h-3.5 text-white" />
                                  : <Bus className="w-3.5 h-3.5 text-white" />}
                              </div>
                            ) : op.account_name === 'Ahorro' ? (
                              <div className="w-6 h-6 bg-emerald-50 dark:bg-emerald-900/20 rounded flex items-center justify-center border border-emerald-100 dark:border-emerald-800/30" title="Ahorro">
                                <PiggyBank className="w-3.5 h-3.5 text-emerald-600" />
                              </div>
                            ) : null}
                            {(op.account_name === cuentasUsuario[0] || op.account_name === cuentasUsuario[1] || esCobee(op.account_name)) && op.type !== 'savings' && (
                              <span className={`text-[10px] font-semibold tabular-nums ${esCobee(op.account_name) ? 'text-purple-500' : 'text-slate-400 dark:text-slate-500'}`}>
                                {formatAmount(saldoInfo.cuenta || 0)}€
                              </span>
                            )}
                          </div>
                        </td>
                        {/* Concepto + categoría */}
                        <td className="px-3 py-3">
                          <p className={`text-sm font-medium text-slate-800 dark:text-slate-200 ${
                            op.category ? 'truncate max-w-[240px]' : 'line-clamp-2 max-w-[280px]'
                          }`}>
                            {conceptoSinEtiquetas(op.description) || '-'}
                          </p>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            {op.category && (
                              <span className="flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getCategoria(op.category).hex }} />
                                {op.category}
                              </span>
                            )}
                            <Etiquetas etiquetas={extraerEtiquetas(op.description)} onClick={(t) => { setBusqueda(`#${t}`); setPaginaActual(0); }} />
                          </div>
                        </td>
                        {/* Acciones */}
                        <td className="pl-3 pr-5 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            <button
                              onClick={() => repetirOperacion(op)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-sky-100 dark:bg-stone-800 dark:hover:bg-sky-900/30 text-slate-500 hover:text-sky-600 dark:text-slate-400 transition-all active:scale-95"
                              title="Repetir hoy"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => setEditando(op)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-purple-100 dark:bg-stone-800 dark:hover:bg-purple-900/30 text-slate-500 hover:text-purple-600 dark:text-slate-400 dark:hover:text-purple-400 transition-all active:scale-95"
                              title="Editar"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => setModalEliminar({ abierto: true, id: op.id })}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 dark:bg-stone-800 dark:hover:bg-red-900/30 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 transition-all active:scale-95"
                              title="Eliminar"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Paginación */}
            <div className="p-4 border-t border-slate-100 dark:border-stone-800">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Mostrando <span className="font-semibold text-slate-700 dark:text-slate-300">{indexOfFirstItem + 1}-{Math.min(indexOfLastItem, operacionesFiltradas.length)}</span> de <span className="font-semibold text-slate-700 dark:text-slate-300">{operacionesFiltradas.length}</span> movimientos
                  </span>
                  <select
                    value={itemsPorPagina}
                    onChange={(e) => {
                      setItemsPorPagina(Number(e.target.value));
                      setPaginaActual(0);
                    }}
                    className="bg-white dark:bg-stone-800 border border-slate-200 dark:border-stone-700 rounded-lg text-xs font-medium py-1.5 px-3 cursor-pointer hover:border-purple-300 dark:hover:border-purple-700 transition-colors focus:ring-2 focus:ring-purple-500/20"
                  >
                    <option value={10}>10 por página</option>
                    <option value={20}>20 por página</option>
                    <option value={30}>30 por página</option>
                    <option value={50}>50 por página</option>
                    <option value={100}>100 por página</option>
                  </select>
                </div>
                <ReactPaginate
                  breakLabel="..."
                  nextLabel={<ChevronRight className="w-4 h-4" />}
                  onPageChange={(e) => setPaginaActual(e.selected)}
                  pageRangeDisplayed={3}
                  marginPagesDisplayed={1}
                  pageCount={totalPaginas}
                  previousLabel={<ChevronLeft className="w-4 h-4" />}
                  renderOnZeroPageCount={null}
                  forcePage={paginaActual}
                  containerClassName="flex gap-1 items-center"
                  pageClassName="w-9 h-9 flex items-center justify-center rounded-lg bg-white dark:bg-stone-800 border border-slate-200 dark:border-stone-700 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-50 dark:hover:bg-stone-700 hover:border-purple-300 dark:hover:border-purple-700 transition-all cursor-pointer"
                  pageLinkClassName="w-full h-full flex items-center justify-center"
                  previousClassName="w-9 h-9 flex items-center justify-center rounded-lg bg-white dark:bg-stone-800 border border-slate-200 dark:border-stone-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-stone-700 hover:border-purple-300 dark:hover:border-purple-700 transition-all cursor-pointer"
                  previousLinkClassName="w-full h-full flex items-center justify-center"
                  nextClassName="w-9 h-9 flex items-center justify-center rounded-lg bg-white dark:bg-stone-800 border border-slate-200 dark:border-stone-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-stone-700 hover:border-purple-300 dark:hover:border-purple-700 transition-all cursor-pointer"
                  nextLinkClassName="w-full h-full flex items-center justify-center"
                  breakClassName="w-9 h-9 flex items-center justify-center text-slate-400 dark:text-slate-500 text-sm"
                  breakLinkClassName="w-full h-full flex items-center justify-center"
                  activeClassName="!bg-purple-600 !border-purple-600 !text-white shadow-md"
                  disabledClassName="opacity-40 cursor-not-allowed pointer-events-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Columna lateral: alta rápida, recurrentes, revisión y meta */}
        <div className="col-span-12 lg:col-span-4 space-y-5">
          <div ref={formRef} className="bg-gradient-to-br from-purple-600 to-purple-700 p-4 rounded-xl shadow-lg text-white scroll-mt-4">
            <h3 className="font-bold text-sm mb-3.5 flex items-center gap-2">
              <Plus className="w-4 h-4" />
              {repetir ? 'Repetir movimiento' : 'Nueva operación'}
              {repetir && <button type="button" onClick={() => setRepetir(null)} className="ml-auto text-[10px] font-semibold underline opacity-80">Cancelar</button>}
            </h3>
            <FormularioOperacion
              variante="oscuro"
              operacion={repetir}
              claveFoco={claveFoco}
              operaciones={todasLasOperaciones}
              historial={r.historial}
              cuentasDinero={cuentasDinero}
              conCobee={conCobee}
              diaCarga={diaCarga}
              transporteSegunUso={cobeeConfig?.transporte_modo === 'uso'}
              username={username}
              formatAmount={formatAmount}
              onGuardar={guardarOperacion}
              onDeshacer={eliminarOperacion}
              textoBoton="Guardar operación"
            />
          </div>

          <div ref={recurrentesRef} className="scroll-mt-4">
            <Recurrentes
              recurrentes={r.recurrentes}
              mesNombre={capital(mesSeleccionado)}
              formatAmount={formatAmount}
              onRegistrar={registrarRecurrente}
              onDescartar={datos.descartarRecurrente}
            />
          </div>

          <RevisionMes
            mesNombre={capital(mesSeleccionado)}
            revisado={mesRevisado}
            onMarcar={(v) => datos.marcarMesRevisado(claveMesSel, v)}
            sinCat={r.sinCat}
            duplicados={r.duplicados}
            sugerencias={r.sugerencias}
            recurrentesSinRegistrar={r.recurrentesSinRegistrar}
            cuentasDinero={cuentasDinero}
            saldos={r.saldos}
            onAjuste={ajusteBanco}
            onRecategorizar={datos.recategorizar}
            onIgnorarDuplicado={datos.ignorarDuplicado}
            onEliminar={eliminarOperacion}
            onVerRecurrentes={() => recurrentesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            formatAmount={formatAmount}
          />

          <MetaWidget
            metas={metas}
            operaciones={todasLasOperaciones}
            cuentasDinero={cuentasUsuario}
            formatAmount={formatAmount}
            username={username}
            onEditar={(meta) => setMetaEditando(meta)}
          />
        </div>
      </div>

      {/* Modal eliminar */}
      {modalEliminar.abierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-stone-900 w-full max-w-sm rounded-2xl shadow-2xl border border-slate-200 dark:border-stone-800 p-6">
            <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6 text-red-600" />
            </div>
            <h2 className="text-xl font-bold text-center mb-2">Confirmar eliminación</h2>
            <p className="text-sm text-slate-500 text-center mb-6">¿Seguro que quieres eliminar esta operación? No se puede deshacer.</p>
            <div className="flex gap-3">
              <button onClick={() => setModalEliminar({ abierto: false, id: null })} className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">Cancelar</button>
              <button onClick={async () => { await eliminarOperacion(modalEliminar.id); setModalEliminar({ abierto: false, id: null }); }} className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700">Eliminar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal editar operación (mismo formulario que el alta) */}
      {editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={() => setEditando(null)}>
          <div className="bg-white dark:bg-stone-900 w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-stone-800 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-slate-100 dark:border-stone-800 flex justify-between items-center">
              <h2 className="text-lg font-bold">Editar operación</h2>
              <button onClick={() => setEditando(null)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full" aria-label="Cerrar"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5">
              <FormularioOperacion
                operacion={editando}
                operaciones={todasLasOperaciones}
                historial={r.historial}
                cuentasDinero={cuentasDinero}
                conCobee={conCobee}
                diaCarga={diaCarga}
                transporteSegunUso={cobeeConfig?.transporte_modo === 'uso'}
                username={username}
                formatAmount={formatAmount}
                onGuardar={guardarOperacion}
                onCancelar={() => setEditando(null)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal editar presupuesto */}
      {modalEditarPresupuesto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-stone-900 w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 dark:border-stone-800 overflow-hidden">
            <div className="p-6 border-b border-slate-100 dark:border-stone-800 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold">Presupuesto mensual</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {capital(mesSeleccionado)} {año}. Los meses siguientes usarán este presupuesto hasta que lo cambies. «Fijo» = se paga una vez al mes (alquiler, recibos…).
                </p>
              </div>
              <button onClick={() => setModalEditarPresupuesto(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full" aria-label="Cerrar"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 overflow-y-auto grid sm:grid-cols-2 gap-3" style={{ maxHeight: '60dvh' }}>
              {CATEGORIAS.map((cat) => {
                const Icon = cat.icon;
                return (
                  <div key={cat.nombre} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center ${CLASES_COLOR[cat.color]}`}><Icon className="w-4 h-4" /></div>
                      <span className="flex flex-col items-start gap-1">
                        <span className="font-semibold text-sm">{cat.nombre}</span>
                        <ToggleFijo nombre={cat.nombre} activo={fijasEditables.includes(cat.nombre)}
                          onChange={(v) => setFijasEditables(f => (v ? [...f, cat.nombre] : f.filter(n => n !== cat.nombre)))} />
                      </span>
                    </div>
                    <input type="text" inputMode="decimal" value={presupuestosEditables[cat.nombre] || ''} placeholder="0"
                      onChange={(e) => setPresupuestosEditables({ ...presupuestosEditables, [cat.nombre]: parseImporte(e.target.value) || 0 })}
                      className="w-24 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-stone-800 text-right font-bold" />
                  </div>
                );
              })}
            </div>
            <div className="p-6 border-t border-slate-100 dark:border-stone-800 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-500">Total: {formatAmount(Object.values(presupuestosEditables).reduce((s, v) => s + (v || 0), 0))} €</span>
              <div className="flex gap-3">
                <button onClick={() => setModalEditarPresupuesto(false)} className="px-6 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">Cancelar</button>
                <button onClick={handleGuardarPresupuestos} className="px-6 py-2.5 rounded-xl bg-purple-600 text-white font-semibold hover:bg-purple-700">Guardar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {metaEditando !== undefined && (
        <MetaEditor meta={metaEditando} onGuardar={guardarMeta} onCerrar={() => setMetaEditando(undefined)} />
      )}

      {conCobee && modalCobee && (
        <CobeeConfigModal
          config={cobeeConfig}
          operaciones={todasLasOperaciones}
          onClose={() => setModalCobee(false)}
          onSaved={(cfg) => { setCobeeConfig(cfg); setModalCobee(false); recargar(); }}
        />
      )}
    </div>
  );
};

export default UserAccount;
