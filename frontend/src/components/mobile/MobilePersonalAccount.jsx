import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { ShoppingCart, Home as HomeIcon, Car, Plus, PiggyBank, TrendingUp, TrendingDown, ChevronLeft, ChevronRight, ChevronDown, Trash2, DollarSign, FileText, CreditCard, Utensils, Edit2, Settings, Bus, BarChart3 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import MobileHeader from './MobileHeader';
import MobileSheet from './MobileSheet';
import api from '../../lib/api';
import useAuthStore from '../../stores/authStore';
import { usePrivacyFormatter } from '../../utils/privacyFormatter';
import CobeeConfigModal from '../user/CobeeConfigModal';
import { resumenAhorroMes, formatoPct } from '../../config/ahorro';
import {
  COBEE_COMIDA,
  COBEE_TRANSPORTE,
  CUENTAS_COBEE,
  CATEGORIAS_COBEE,
  esCobee,
  cuentaLabel,
  tieneCobee,
  getCuentasSaldo,
  getCuentasDinero,
  DIA_CARGA_COBEE,
  periodoCobee,
  resumenCobeePeriodo,
  diasRestantesPeriodo,
  fechaCorta,
  estiloCobee
} from '../../config/cuentasPersonales';
import { getMesRecordado, guardarMesRecordado } from '../../utils/mesRecordado';

const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

const tipoEnToEs = (tipo) => {
  const map = { 'expense': 'gasto', 'income': 'ingreso', 'savings': 'hucha', 'savings_withdrawal': 'retirada-hucha' };
  return map[tipo] || tipo;
};

const categorias = [
  { nombre: 'Alimentación', icon: ShoppingCart, color: 'amber' },
  { nombre: 'Ocio', icon: Utensils, color: 'red' },
  { nombre: 'Hogar', icon: HomeIcon, color: 'emerald' },
  { nombre: 'Alquiler', icon: DollarSign, color: 'indigo' },
  { nombre: 'Extra', icon: Plus, color: 'purple' },
  { nombre: 'Recibos', icon: FileText, color: 'slate' },
  { nombre: 'Movilidad', icon: Car, color: 'blue' }
];

const colorMap = {
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-900/30', red: 'bg-red-100 text-red-600 dark:bg-red-900/30',
  emerald: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30', indigo: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30',
  purple: 'bg-purple-100 text-purple-600 dark:bg-purple-900/30', slate: 'bg-slate-100 text-slate-600 dark:bg-slate-700',
  blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/30'
};

const MobilePersonalAccount = () => {
  const { user } = useAuthStore();
  const formatAmount = usePrivacyFormatter();
  const [operaciones, setOperaciones] = useState([]);
  const [todasLasOperaciones, setTodasLasOperaciones] = useState([]);
  const [mesSeleccionado, setMesSeleccionado] = useState(() => meses[getMesRecordado().mesIdx]);
  const [añoSeleccionado, setAñoSeleccionado] = useState(() => getMesRecordado().año);
  useEffect(() => { guardarMesRecordado(meses.indexOf(mesSeleccionado), añoSeleccionado); }, [mesSeleccionado, añoSeleccionado]);
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [editingOperacion, setEditingOperacion] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [showCategorias, setShowCategorias] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [showEditBudget, setShowEditBudget] = useState(false);

  // Presupuestos por categoría - cargar del API
  const [categoryBudgets, setCategoryBudgets] = useState({});
  const [editBudgets, setEditBudgets] = useState({});

  // Cuentas de dinero para cálculos de saldo (incluye cuentas antiguas como Prepago)
  const cuentasUsuario = useMemo(() => getCuentasSaldo(user?.username), [user?.username]);
  // Cuentas de dinero seleccionables
  const cuentasDinero = useMemo(() => getCuentasDinero(user?.username), [user?.username]);
  const conCobee = tieneCobee(user?.username);
  const navigate = useNavigate();
  const [cobeeConfig, setCobeeConfig] = useState(null);
  const [showCobeeConfig, setShowCobeeConfig] = useState(false);
  const diaCarga = cobeeConfig?.dia_carga || DIA_CARGA_COBEE;

  const [formData, setFormData] = useState({
    fecha: new Date().toISOString().split('T')[0], tipo: 'gasto', cantidad: '',
    descripcion: '', categoria: 'Alimentación', cuenta: cuentasUsuario[0],
    cuentaOrigen: 'Ahorro', cuentaDestino: cuentasUsuario[0]
  });

  const resetForm = useCallback(() => {
    setFormData({
      fecha: new Date().toISOString().split('T')[0], tipo: 'gasto', cantidad: '',
      descripcion: '', categoria: 'Alimentación', cuenta: cuentasUsuario[0],
      cuentaOrigen: 'Ahorro', cuentaDestino: cuentasUsuario[0]
    });
    setEditingOperacion(null);
  }, [cuentasUsuario]);

  const cargarDatos = useCallback(async () => {
    try {
      setLoading(true);
      const mesIdx = meses.indexOf(mesSeleccionado);
      const mesFormato = `${añoSeleccionado}-${String(mesIdx + 1).padStart(2, '0')}`;
      const [opsRes, allOpsRes, budgetsRes] = await Promise.all([
        api.get('/api/user/operations', { params: { mes: mesFormato } }),
        api.get('/api/user/operations'),
        api.get(`/api/user/budgets/${añoSeleccionado}/${mesIdx}`)
      ]);
      setOperaciones((opsRes.data || []).map(op => ({ ...op, type: tipoEnToEs(op.type) })));
      setTodasLasOperaciones((allOpsRes.data || []).map(op => ({ ...op, type: tipoEnToEs(op.type) })));
      // Cargar presupuestos del API
      if (budgetsRes.data?.presupuestos) {
        setCategoryBudgets(budgetsRes.data.presupuestos);
      }
      if (conCobee) {
        try {
          const cobeeRes = await api.get('/api/user/cobee');
          setCobeeConfig(cobeeRes.data?.enabled ? cobeeRes.data : null);
        } catch (err) { console.error('Error Cobee:', err); }
      }
    } catch (error) { console.error('Error:', error); }
    finally { setLoading(false); }
  }, [mesSeleccionado, añoSeleccionado, conCobee]);

  useEffect(() => { cargarDatos(); }, [cargarDatos]);

  // Las operaciones ya vienen filtradas por mes desde el backend
  const operacionesDelMes = operaciones;

  // Totales
  const calcularTotales = () => {
    const calcCuenta = (nombre) => todasLasOperaciones.filter(op => op.account_name === nombre)
      .reduce((sum, op) => {
        if (op.type === 'ingreso' || op.type === 'income' || op.type === 'retirada-hucha' || op.type === 'savings_withdrawal') return sum + parseFloat(op.amount || 0);
        if (op.type === 'gasto' || op.type === 'expense') return sum - parseFloat(op.amount || 0);
        if (op.type === 'hucha' || op.type === 'savings') return sum + parseFloat(op.amount || 0);
        return sum;
      }, 0);
    const c1 = calcCuenta(cuentasUsuario[0]);
    const c2 = calcCuenta(cuentasUsuario[1]);
    // Ingresos del mes: solo ingresos reales. Lo que vuelve de la hucha va aparte (igual que web)
    const ingresos = operacionesDelMes.filter(op => op.type === 'ingreso').reduce((s, op) => s + parseFloat(op.amount || 0), 0);
    const desdeHucha = operacionesDelMes
      .filter(op => op.type === 'retirada-hucha' && (op.account_name === cuentasUsuario[0] || op.account_name === cuentasUsuario[1]))
      .reduce((s, op) => s + parseFloat(op.amount || 0), 0);
    const gastos = operacionesDelMes.filter(op => op.type === 'gasto').reduce((s, op) => s + parseFloat(op.amount || 0), 0);
    const ahorroMes = operacionesDelMes.filter(op => (op.type === 'hucha' || op.type === 'savings') && (op.account_name === 'Ahorro' || op.account_name === null)).reduce((s, op) => s + parseFloat(op.amount || 0), 0);
    const periodoComida = resumenCobeePeriodo(todasLasOperaciones, COBEE_COMIDA, new Date(), diaCarga);
    const periodoTransporte = resumenCobeePeriodo(todasLasOperaciones, COBEE_TRANSPORTE, new Date(), diaCarga);
    const cobeeComida = periodoComida.saldo;
    const cobeeTransporte = periodoTransporte.saldo;
    const ingresosCobee = operacionesDelMes.filter(op => op.type === 'ingreso' && esCobee(op.account_name)).reduce((s, op) => s + parseFloat(op.amount || 0), 0);
    const gastosCobee = operacionesDelMes.filter(op => op.type === 'gasto' && esCobee(op.account_name)).reduce((s, op) => s + parseFloat(op.amount || 0), 0);
    return { cuenta1: c1, cuenta2: c2, total: c1 + c2, ingresos, desdeHucha, gastos, ahorroMes, cobeeComida, cobeeTransporte, periodoComida, periodoTransporte, cobeeTotal: cobeeComida + cobeeTransporte, ingresosCobee, gastosCobee };
  };

  // Ahorro (hucha + capacidad de ahorro), mismo cálculo que la web: ver config/ahorro.js
  const calcularAhorro = () =>
    resumenAhorroMes(todasLasOperaciones, añoSeleccionado, meses.indexOf(mesSeleccionado), { cuentasDinero: cuentasUsuario });

  const totales = calcularTotales();
  const ahorro = calcularAhorro();

  const cambiarMes = (dir) => {
    const idx = meses.indexOf(mesSeleccionado) + dir;
    if (idx > 11) { setMesSeleccionado(meses[0]); setAñoSeleccionado(añoSeleccionado + 1); }
    else if (idx < 0) { setMesSeleccionado(meses[11]); setAñoSeleccionado(añoSeleccionado - 1); }
    else setMesSeleccionado(meses[idx]);
  };

  const opsFiltradas = operacionesDelMes.filter(op => filtroTipo === 'todos' || op.type === filtroTipo)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  // Calcular saldos acumulados para cada operación
  const calcularSaldosAcumulados = () => {
    // Ordenar por fecha y luego por ID (orden de inserción)
    const opsOrdenadas = [...operaciones].sort((a, b) => {
      const fechaA = new Date(a.date);
      const fechaB = new Date(b.date);
      if (fechaA.getTime() !== fechaB.getTime()) return fechaA - fechaB;
      return a.id - b.id;
    });
    
    const saldos = {};
    let saldoCuenta1 = 0;
    let saldoCuenta2 = 0;
    const saldosCobee = {}; // por subcuenta y periodo (lo no usado se pierde)
    
    opsOrdenadas.forEach(op => {
      if (op.account_name === cuentasUsuario[0] && op.type !== 'savings') {
        if (op.type === 'expense' || op.type === 'gasto') {
          saldoCuenta1 -= parseFloat(op.amount || 0);
        } else {
          saldoCuenta1 += parseFloat(op.amount || 0);
        }
      } else if (op.account_name === cuentasUsuario[1] && op.type !== 'savings') {
        if (op.type === 'expense' || op.type === 'gasto') {
          saldoCuenta2 -= parseFloat(op.amount || 0);
        } else {
          saldoCuenta2 += parseFloat(op.amount || 0);
        }
      } else if (esCobee(op.account_name)) {
        const clave = `${op.account_name}|${periodoCobee(op.date, diaCarga).inicio}`;
        saldosCobee[clave] = (saldosCobee[clave] || 0) + (op.type === 'gasto' ? -1 : 1) * parseFloat(op.amount || 0);
      }
      
      saldos[op.id] = {
        cuenta1: saldoCuenta1,
        cuenta2: saldoCuenta2,
        total: saldoCuenta1 + saldoCuenta2,
        cuenta: op.account_name === cuentasUsuario[0] ? saldoCuenta1
          : op.account_name === cuentasUsuario[1] ? saldoCuenta2
          : esCobee(op.account_name) ? saldosCobee[`${op.account_name}|${periodoCobee(op.date, diaCarga).inicio}`] : 0
      };
    });
    
    return saldos;
  };

  const saldosAcumulados = calcularSaldosAcumulados();

  const handleEliminar = async (id) => {
    try { await api.delete(`/api/user/operations/${id}`); cargarDatos(); setDeleteConfirm(null); setToast('✓ Eliminado'); setTimeout(() => setToast(null), 2500); }
    catch (e) { setToast('Error al eliminar'); setTimeout(() => setToast(null), 3000); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (esCobee(formData.cuenta) && formData.tipo === 'ahorro') {
      setToast('El saldo Cobee no se puede pasar a ahorro'); setTimeout(() => setToast(null), 3000);
      return;
    }
    if (esCobee(formData.cuenta) && formData.tipo === 'gasto') {
      const saldo = resumenCobeePeriodo(todasLasOperaciones, formData.cuenta, formData.fecha, diaCarga).saldo
        + (editingOperacion?.id && editingOperacion.account_name === formData.cuenta ? parseFloat(editingOperacion.amount || 0) : 0);
      if ((parseFloat(formData.cantidad) || 0) > saldo + 0.005) {
        setToast(`Saldo Cobee insuficiente (${formatAmount(saldo)}€)`); setTimeout(() => setToast(null), 3500);
        return;
      }
      if (!CATEGORIAS_COBEE[formData.cuenta].includes(formData.categoria)) {
        setToast(`Categoría no permitida para ${cuentaLabel(formData.cuenta)}`); setTimeout(() => setToast(null), 3500);
        return;
      }
    }
    try {
      let payload;
      if (formData.tipo === 'retirada-hucha') {
        payload = {
          type: 'savings_withdrawal',
          date: formData.fecha, amount: parseFloat(formData.cantidad),
          description: `Traspaso ${formData.cuentaOrigen} a ${formData.cuentaDestino}${formData.descripcion ? ' - ' + formData.descripcion : ''}`,
          category: '', account_name: formData.cuentaDestino
        };
      } else {
        payload = {
          type: formData.tipo === 'gasto' ? 'expense' : formData.tipo === 'ingreso' ? 'income' : 'savings',
          date: formData.fecha, amount: parseFloat(formData.cantidad), description: formData.descripcion,
          category: formData.tipo === 'gasto' ? formData.categoria : '', account_name: formData.cuenta
        };
      }
      if (editingOperacion?.id) {
        await api.put(`/api/user/operations/${editingOperacion.id}`, payload);
      } else {
        await api.post('/api/user/operations', payload);
      }
      setShowAddSheet(false);
      resetForm();
      cargarDatos();
      setToast(editingOperacion?.id ? '✓ Movimiento actualizado' : '✓ Movimiento creado');
      setTimeout(() => setToast(null), 2500);
    } catch (error) { setToast('Error al crear'); setTimeout(() => setToast(null), 3000); }
  };

  const handleEditar = (op) => {
    const tipo = op.type === 'hucha' ? 'ahorro' : op.type;
    setEditingOperacion(op);
    setFormData({
      fecha: op.date || new Date().toISOString().split('T')[0],
      tipo,
      cantidad: op.amount ?? '',
      descripcion: op.description || '',
      categoria: op.category || 'Alimentación',
      cuenta: op.account_name || cuentasUsuario[0],
      cuentaOrigen: 'Ahorro',
      cuentaDestino: op.account_name || cuentasUsuario[0]
    });
    setShowAddSheet(true);
  };

  const getCatInfo = (nombre) => {
    const cat = categorias.find(c => c.nombre === nombre);
    return cat || { icon: CreditCard, color: 'slate', nombre };
  };

  const tipoColor = (type) => {
    if (type === 'ingreso') return 'text-green-600';
    if (type === 'gasto') return 'text-red-600';
    if (type === 'hucha') return 'text-emerald-600';
    return 'text-blue-600';
  };

  const tipoSign = (type) => {
    if (type === 'gasto') return '-';
    if (type === 'hucha') return '→';
    return '+';
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <MobileHeader title={`Cuenta ${user?.username === 'xurxo' ? 'Xurxo' : 'Sonia'}`} />

      {/* Toast */}
      {toast && (
        <div className={`fixed top-16 left-4 right-4 z-[200] py-3 px-4 rounded-xl text-sm font-semibold text-center shadow-lg animate-fadeIn ${
          toast.startsWith('✓') ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
        }`}>{toast}</div>
      )}

      {loading && !operacionesDelMes.length ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
      <div className="px-4 py-4 pb-6 space-y-4">
        {/* Selector de mes */}
        <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-xl px-2 py-1.5 border border-slate-200 dark:border-slate-800">
          <button onClick={() => cambiarMes(-1)} className="p-2 text-slate-400 active:scale-90"><ChevronLeft className="w-5 h-5" /></button>
          <span className="text-sm font-bold text-slate-800 dark:text-white capitalize">{mesSeleccionado} {añoSeleccionado}</span>
          <button onClick={() => cambiarMes(1)} className="p-2 text-slate-400 active:scale-90"><ChevronRight className="w-5 h-5" /></button>
        </div>

        <button onClick={() => navigate('/user-summary')}
          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-purple-600 bg-purple-50 dark:bg-purple-900/20 active:scale-[0.98]">
          <BarChart3 className="w-4 h-4" /> Ver resumen anual personal
        </button>

        {/* Saldo total */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Saldo Total</p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{formatAmount(totales.total + (conCobee ? totales.cobeeTotal : 0))}€</p>
          {conCobee && (
            <p className="text-[11px] text-slate-400">{cuentasUsuario[0]} {formatAmount(totales.total)}€ + <span className="text-purple-600 font-semibold">Cobee {formatAmount(totales.cobeeTotal)}€</span></p>
          )}
          {(() => {
            const mesIdx = meses.indexOf(mesSeleccionado);
            const mesAnteriorIdx = mesIdx === 0 ? 11 : mesIdx - 1;
            const añoAnterior = mesIdx === 0 ? añoSeleccionado - 1 : añoSeleccionado;
            const operacionesHastaMesAnterior = todasLasOperaciones.filter(op => {
              const fecha = new Date(op.date);
              const mesOp = fecha.getMonth();
              const añoOp = fecha.getFullYear();
              if (añoOp < añoAnterior) return true;
              if (añoOp === añoAnterior && mesOp <= mesAnteriorIdx) return true;
              return false;
            });
            const totalCuenta1Anterior = operacionesHastaMesAnterior
              .filter(op => op.account_name === cuentasUsuario[0] && op.type !== 'hucha')
              .reduce((sum, op) => {
                if (op.type === 'ingreso' || op.type === 'retirada-hucha') return sum + parseFloat(op.amount || 0);
                if (op.type === 'gasto') return sum - parseFloat(op.amount || 0);
                return sum;
              }, 0);
            const totalCuenta2Anterior = operacionesHastaMesAnterior
              .filter(op => op.account_name === cuentasUsuario[1] && op.type !== 'hucha')
              .reduce((sum, op) => {
                if (op.type === 'ingreso' || op.type === 'retirada-hucha') return sum + parseFloat(op.amount || 0);
                if (op.type === 'gasto') return sum - parseFloat(op.amount || 0);
                return sum;
              }, 0);
            const saldoAnterior = totalCuenta1Anterior + totalCuenta2Anterior;
            const nombreMesAnterior = meses[mesAnteriorIdx].charAt(0).toUpperCase() + meses[mesAnteriorIdx].slice(1);
            return (
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                {formatAmount(saldoAnterior)}€ de {nombreMesAnterior}
              </p>
            );
          })()}
          {(() => {
            const huchaTotal = todasLasOperaciones
              .filter(op => op.account_name === 'Ahorro' && ['hucha', 'savings', 'retirada-hucha', 'savings_withdrawal'].includes(op.type))
              .reduce((sum, op) => sum + parseFloat(op.amount || 0), 0);
            return (
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-0.5">
                Patrimonio neto (dinero + hucha, sin Cobee): {formatAmount(totales.total + huchaTotal)}€
              </p>
            );
          })()}

          <div className="grid grid-cols-2 gap-2 mt-3">
            {cuentasUsuario
              .map((c, i) => ({ c, saldo: i === 0 ? totales.cuenta1 : totales.cuenta2, i }))
              .filter(({ saldo, i }) => !conCobee || i === 0 || Math.abs(saldo) > 0.005)
              .map(({ c, saldo, i }) => (
                <div key={c} className={`bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg flex justify-between ${conCobee && i === 0 ? 'col-span-2' : ''}`}>
                  <span className="text-xs font-medium text-slate-500">{c}{conCobee && i > 0 ? ' (sin uso)' : ''}</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{formatAmount(saldo)}€</span>
                </div>
              ))}
          </div>
          {conCobee && (
            <div className="mt-2 rounded-lg bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/40 p-2">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-gradient-to-br from-purple-500 to-violet-700 text-white text-[11px] font-extrabold flex items-center justify-center">C</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-white">Cobee</span>
                  <span className="text-[8px] font-extrabold tracking-wider px-1.5 py-0.5 rounded-full bg-purple-600 text-white">RESTRINGIDO</span>
                </div>
                <button onClick={() => setShowCobeeConfig(true)} className="p-1.5 text-purple-600 active:scale-90" aria-label="Configurar Cobee">
                  <Settings className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Comida', Icon: Utensils, saldo: totales.cobeeComida, carga: totales.periodoComida.cargado, color: '#f97316' },
                  { label: 'Transporte', Icon: Bus, saldo: totales.cobeeTransporte, carga: totales.periodoTransporte.cargado, color: '#0d9488' }
                ].map(({ label, Icon, saldo, carga, color }) => (
                  <div key={label} className="bg-white dark:bg-slate-900 rounded-md px-2.5 py-1.5">
                    <span className="flex items-center gap-1 text-[10px] text-slate-500"><Icon className="w-3 h-3" />{label}</span>
                    <span className="block text-xs font-bold text-slate-900 dark:text-white">{formatAmount(saldo)}€ <span className="font-normal text-[10px] text-slate-400">de {formatAmount(carga)}€</span></span>
                    <span className="block h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1">
                      <span className="block h-full rounded-full" style={{ width: `${carga > 0 ? Math.max(0, Math.min(100, (saldo / carga) * 100)) : 0}%`, backgroundColor: color }} />
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5">
                Periodo {fechaCorta(totales.periodoComida.inicio)} – {fechaCorta(totales.periodoComida.fin)} · quedan {diasRestantesPeriodo(totales.periodoComida)} días · lo no usado se pierde
              </p>
            </div>
          )}
          <div className={`grid gap-2 mt-3 ${totales.ahorroMes > 0 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <div className="bg-green-50 dark:bg-green-900/10 px-3 py-2 rounded-lg text-center">
              <span className="text-xs font-bold text-green-600 uppercase block">Ingresos</span>
              <span className="text-xs font-bold text-green-700">+{formatAmount(totales.ingresos)}€</span>
              {totales.ingresosCobee > 0 && <span className="block text-[10px] text-purple-600">Cobee +{formatAmount(totales.ingresosCobee)}€</span>}
            </div>
            <div className="bg-red-50 dark:bg-red-900/10 px-3 py-2 rounded-lg text-center">
              <span className="text-xs font-bold text-red-600 uppercase block">Gastos</span>
              <span className="text-xs font-bold text-red-700">-{formatAmount(totales.gastos)}€</span>
              {totales.gastosCobee > 0 && <span className="block text-[10px] text-purple-600">Cobee {formatAmount(totales.gastosCobee)}€</span>}
            </div>
            {totales.ahorroMes > 0 && (
              <div className="bg-teal-50 dark:bg-teal-900/10 px-3 py-2 rounded-lg text-center">
                <span className="text-xs font-bold text-emerald-500 uppercase block">Ahorro</span>
                <span className="text-xs font-bold text-emerald-500 dark:text-emerald-400">-{formatAmount(totales.ahorroMes)}€</span>
              </div>
            )}
          </div>
          {totales.desdeHucha > 0 && (
            <div className="flex justify-between items-center mt-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Desde la hucha (no es ingreso)</span>
              <span className="font-bold">+{formatAmount(totales.desdeHucha)}€</span>
            </div>
          )}
          {(() => {
            const resultado = totales.ingresos + totales.desdeHucha - totales.gastos - totales.ahorroMes;
            return (
              <div className="flex justify-between items-center mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Resultado</span>
                <span className={`text-sm font-extrabold ${resultado > 0 ? 'text-teal-600' : resultado === 0 ? 'text-amber-500' : 'text-orange-500'}`}>
                  {resultado > 0 ? '+' : ''}{formatAmount(resultado)}€
                </span>
              </div>
            );
          })()}
        </div>

        {/* Ahorro: hucha (saldo y evolución) + capacidad de ahorro */}
        {(() => {
          const corto = (i) => meses[i].slice(0, 3);
          const maxSerie = Math.max(1, ...ahorro.serie.map(x => Math.abs(x.neto)));
          return (
            <div className="bg-gradient-to-r from-emerald-50 to-green-50 dark:from-emerald-950/20 dark:to-green-950/20 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PiggyBank className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Hucha · {corto(meses.indexOf(mesSeleccionado))}</span>
                </div>
                <div className="flex items-center gap-1">
                  {ahorro.diferencia >= 0 ? <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> : <TrendingDown className="w-3.5 h-3.5 text-red-600" />}
                  <span className={`text-xs font-bold ${ahorro.diferencia >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {ahorro.diferencia > 0 ? '+' : ''}{formatAmount(ahorro.diferencia)}€ · {formatoPct(ahorro.porcentaje)}
                  </span>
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
                <span className="font-bold text-emerald-900 dark:text-emerald-100">
                  {ahorro.capacidad > 0 ? '+' : ''}{formatAmount(ahorro.capacidad)}€ · {ahorro.tasa === null ? '—' : `${ahorro.tasa.toFixed(1).replace('.', ',')} %`}
                </span>
              </div>
              <p className="text-[9px] text-emerald-700/70 dark:text-emerald-400/70 mt-0.5">Ingresos de dinero − gastos con dinero · sin Cobee ni retiradas</p>
            </div>
          );
        })()}

        {/* Presupuesto vs Real */}
        {(() => {
          // Calcular totalBudget solo de categorías definidas (igual que la web)
          const totalBudget = categorias.reduce((s, cat) => s + (parseFloat(categoryBudgets[cat.nombre]) || 0), 0);
          // Calcular gastado de todas las categorías (igual que la web: suma diferencia por categoría)
          const gastado = categorias.reduce((sum, cat) => {
            const budget = parseFloat(categoryBudgets[cat.nombre]) || 0;
            const spent = operacionesDelMes.filter(op => op.type === 'gasto' && op.category === cat.nombre)
              .reduce((s, op) => s + parseFloat(op.amount || 0), 0);
            return sum + (budget > 0 || spent > 0 ? spent : 0);
          }, 0);
          const disponible = totalBudget - gastado;
          const porcentaje = totalBudget > 0 ? (gastado / totalBudget) * 100 : 0;
          const overBudget = gastado > totalBudget;
          const catColorHex = { amber: '#f59e0b', red: '#ef4444', emerald: '#10b981', indigo: '#6366f1', purple: '#8b5cf6', slate: '#64748b', blue: '#3b82f6' };

          return (
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold text-slate-500 uppercase">Presupuesto Mensual</h3>
                <button onClick={() => { setEditBudgets({...categoryBudgets}); setShowEditBudget(true); }}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 active:scale-95">
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Barra principal única */}
              <div className="mb-3">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                      {formatAmount(totalBudget)}€
                    </p>
                    <p className={`text-sm font-bold ${overBudget ? 'text-red-600' : 'text-slate-500 dark:text-slate-400'}`}>
                      {formatAmount(gastado)}€ <span className="text-[10px] font-medium text-slate-400">gastado</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`text-lg font-extrabold ${overBudget ? 'text-red-600' : (disponible === 0 ? 'text-amber-600' : 'text-green-600')}`}>
                      {overBudget ? '-' : ''}{formatAmount(Math.abs(disponible))}€
                    </p>
                    <p className="text-[10px] text-slate-400 font-medium">{overBudget ? 'sobrepasado' : (disponible === 0 ? 'exacto' : 'disponible')}</p>
                  </div>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3 overflow-hidden">
                  <div
                    className={`h-3 rounded-full transition-all duration-700 ${overBudget ? 'bg-red-500' : 'bg-blue-500'}`}
                    style={{ width: `${Math.min(porcentaje, 100)}%` }}
                  />
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-[10px] font-bold text-slate-400">{Math.round(porcentaje)}%</span>
                  <span className={`text-[10px] font-bold ${overBudget ? 'text-red-500' : 'text-green-500'}`}>
                    {overBudget ? '⚠️ Sobre presupuesto' : '✔️ Dentro del presupuesto'}
                  </span>
                </div>
              </div>

              {/* Desglose por categorías */}
              <button onClick={() => setShowCategorias(!showCategorias)}
                className="w-full flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">Ver por categorías</span>
                <ChevronDown className={`w-4 h-4 text-purple-600 dark:text-purple-400 transition-transform duration-200 ${showCategorias ? 'rotate-180' : ''}`} />
              </button>

              {showCategorias && (
                <div className="mt-3 space-y-3">
                  {categorias.map(cat => {
                    const CatIcon = cat.icon;
                    const budget = parseFloat(categoryBudgets[cat.nombre]) || 0;
                    const spent = operacionesDelMes.filter(op => op.type === 'gasto' && op.category === cat.nombre)
                      .reduce((s, op) => s + parseFloat(op.amount || 0), 0);
                    if (budget === 0 && spent === 0) return null;
                    const spentCobee = operacionesDelMes.filter(op => op.type === 'gasto' && op.category === cat.nombre && esCobee(op.account_name))
                      .reduce((s, op) => s + parseFloat(op.amount || 0), 0);
                    const remaining = budget - spent;
                    const pct = budget > 0 ? (spent / budget) * 100 : (spent > 0 ? 100 : 0);
                    const escala = budget > 0 ? budget : spent;
                    const pctDinero = escala > 0 ? ((spent - spentCobee) / escala) * 100 : 0;
                    const pctCobee = escala > 0 ? (spentCobee / escala) * 100 : 0;
                    const colorCat = catColorHex[cat.color] || '#8b5cf6';
                    const over = spent > budget;
                    return (
                      <div key={cat.nombre}>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${colorMap[cat.color] || colorMap.slate}`}>
                              <CatIcon className="w-3 h-3" />
                            </div>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{cat.nombre}</span>
                            {spentCobee > 0 && <span className="text-[9px] font-semibold text-purple-600">incl. {formatAmount(spentCobee)}€ Cobee</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold ${over ? 'text-red-600' : 'text-slate-900 dark:text-white'}`}>{formatAmount(spent)}€</span>
                            <span className="text-[10px] text-slate-400">/ {formatAmount(budget)}€</span>
                          </div>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden flex">
                          <div className="h-2 transition-all duration-500" style={{ width: `${Math.min(pctDinero, 100)}%`, backgroundColor: colorCat }} />
                          {pctCobee > 0 && (
                            <div className="h-2 transition-all duration-500" style={{ width: `${Math.max(0, Math.min(pctCobee, 100 - Math.min(pctDinero, 100)))}%`, ...estiloCobee(colorCat) }} />
                          )}
                        </div>
                        <div className="flex justify-between mt-0.5">
                          <span className="text-[10px] text-slate-400">{Math.round(pct)}%</span>
                          <span className={`text-[10px] font-bold ${over ? 'text-red-500' : (remaining === 0 ? 'text-amber-600' : 'text-green-600')}`}>
                            {over ? `-${formatAmount(Math.abs(remaining))}€` : (remaining === 0 ? 'exacto' : `${formatAmount(remaining)}€ libre`)}
                          </span>
                        </div>
                      </div>
                    );
                  }).filter(Boolean)}
                  {categorias.every(cat => {
                    const budget = parseFloat(categoryBudgets[cat.nombre]) || 0;
                    const spent = operacionesDelMes.filter(op => op.type === 'gasto' && op.category === cat.nombre)
                      .reduce((s, op) => s + parseFloat(op.amount || 0), 0);
                    return budget === 0 && spent === 0;
                  }) && <p className="text-xs text-slate-400 text-center py-2">Sin gastos este mes</p>}
                  {conCobee && operacionesDelMes.some(op => op.type === 'gasto' && esCobee(op.account_name)) && (
                    <p className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="inline-block w-5 h-2 rounded-sm" style={estiloCobee('#94a3b8')} />
                      Parte rayada: pagado con Cobee
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Filtros */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {[{ v: 'todos', l: 'Todos' }, { v: 'gasto', l: 'Gastos' }, { v: 'ingreso', l: 'Ingresos' }, { v: 'hucha', l: 'Ahorro' }, { v: 'retirada-hucha', l: 'Retiradas' }].map(f => (
            <button key={f.v}
              onClick={() => setFiltroTipo(f.v)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                filtroTipo === f.v ? 'bg-purple-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {f.l}
            </button>
          ))}
        </div>

        {/* Lista de operaciones como cards */}
        <div className="space-y-2">
          {opsFiltradas.length > 0 ? opsFiltradas.map((op) => {
            const cat = getCatInfo(op.category);
            const CatIcon = cat.icon;
            const saldoInfo = saldosAcumulados[op.id] || {};
            return (
              <div key={op.id} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center gap-3 active:bg-slate-50 dark:active:bg-slate-800 transition-colors">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${colorMap[cat.color] || colorMap.slate}`}>
                  <CatIcon className="w-4.5 h-4.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">{op.description || op.category || op.type}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <p className="text-[11px] text-slate-400">
                      {new Date(op.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · <span className={esCobee(op.account_name) ? 'text-purple-600 font-semibold' : ''}>{cuentaLabel(op.account_name)}</span>
                    </p>
                    {(op.account_name === cuentasUsuario[0] || op.account_name === cuentasUsuario[1] || esCobee(op.account_name)) && op.type !== 'savings' && (
                      <>
                        <span className="text-[11px] text-slate-300 dark:text-slate-600">•</span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          Saldo: {formatAmount(saldoInfo.cuenta || 0)}€
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0 flex items-center gap-2">
                  <div className="flex flex-col items-end">
                    <span className={`text-sm font-bold ${tipoColor(op.type)}`}>
                      {tipoSign(op.type)}{formatAmount(op.amount)}€
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 mt-0.5">
                      {formatAmount(saldoInfo.total || 0)}€
                    </span>
                  </div>
                  <button onClick={() => handleEditar(op)} className="p-2 text-slate-300 active:text-purple-600" aria-label="Editar movimiento">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button onClick={() => setDeleteConfirm(op.id)} className="p-2 -mr-1 text-slate-300 active:text-red-500" aria-label="Eliminar movimiento">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          }) : (
            <div className="text-center py-10">
              <p className="text-sm text-slate-400">Sin operaciones este mes</p>
            </div>
          )}
        </div>
      </div>
      )}

      {/* FAB */}
      <button onClick={() => setShowAddSheet(true)}
        aria-label="Añadir movimiento"
        className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] z-[60] w-14 h-14 bg-purple-600 rounded-full shadow-lg shadow-purple-600/30 flex items-center justify-center text-white active:scale-90 transition-transform">
        <Plus className="w-6 h-6" />
      </button>

      {/* Confirm Delete */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-end justify-center" onClick={() => setDeleteConfirm(null)}>
          <div className="bg-white dark:bg-slate-900 rounded-t-2xl w-full p-5 space-y-3 safe-area-bottom animate-slideUp" onClick={e => e.stopPropagation()}>
            <p className="text-sm font-bold text-slate-900 dark:text-white text-center">¿Eliminar esta operación?</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold text-slate-600">Cancelar</button>
              <button onClick={() => handleEliminar(deleteConfirm)} className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-semibold">Eliminar</button>
            </div>
          </div>
        </div>
      )}

      {/* Add Sheet */}
      <MobileSheet isOpen={showAddSheet} onClose={() => {
        setShowAddSheet(false);
        resetForm();
      }} title={editingOperacion ? 'Editar Movimiento Personal' : 'Nuevo Movimiento Personal'} fullHeight>
        <form onSubmit={handleSubmit} className="space-y-5 pb-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 bg-slate-100 dark:bg-slate-800 rounded-xl p-1 gap-1">
            {['ingreso','gasto','ahorro','retirada-hucha'].map(t => (
              <button key={t} type="button" onClick={() => setFormData({...formData, tipo: t, cuenta: (t === 'ahorro' || t === 'retirada-hucha') && esCobee(formData.cuenta) ? cuentasDinero[0] : formData.cuenta})}
                className={`py-2.5 rounded-lg text-xs font-semibold transition-all text-center ${formData.tipo === t ? 'bg-white dark:bg-slate-700 text-purple-600 shadow-sm' : 'text-slate-500'}`}>
                {t === 'retirada-hucha' ? 'Retirada' : t === 'ahorro' ? 'Ahorro' : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 block">Fecha</label>
              <input type="date" value={formData.fecha} onChange={(e) => setFormData({...formData, fecha: e.target.value})}
                className="w-full h-12 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm" required />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 block">Importe</label>
              <input type="number" step="0.01" inputMode="decimal" value={formData.cantidad} onChange={(e) => setFormData({...formData, cantidad: e.target.value})}
                className="w-full h-12 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold" placeholder="0,00" required />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 block">Descripción</label>
            <input type="text" value={formData.descripcion} onChange={(e) => setFormData({...formData, descripcion: e.target.value})}
              className="w-full h-12 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm" placeholder="Ej. Compra semanal" />
          </div>
          {formData.tipo === 'gasto' && (
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2 block">Categoría</label>
              <div className="grid grid-cols-3 gap-2">
                {categorias
                  .filter(cat => !esCobee(formData.cuenta) || CATEGORIAS_COBEE[formData.cuenta].includes(cat.nombre))
                  .map(cat => (
                  <button key={cat.nombre} type="button" onClick={() => setFormData({...formData, categoria: cat.nombre})}
                    className={`py-2.5 rounded-xl text-[11px] font-semibold ${formData.categoria === cat.nombre ? 'bg-purple-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                    {cat.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
          {formData.tipo !== 'retirada-hucha' && (
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 block">
              {formData.tipo === 'ahorro' ? 'Cuenta de origen' : 'Cuenta'}
            </label>
            <div className="flex flex-wrap gap-2">
              {[...cuentasDinero, ...(conCobee && formData.tipo !== 'ahorro' ? CUENTAS_COBEE : [])].map(c => (
                <button key={c} type="button" onClick={() => {
                    const permitidas = CATEGORIAS_COBEE[c];
                    setFormData({
                      ...formData,
                      cuenta: c,
                      categoria: permitidas && !permitidas.includes(formData.categoria) ? permitidas[0] : formData.categoria
                    });
                  }}
                  className={`flex-1 min-w-[30%] py-3 rounded-xl text-sm font-semibold ${formData.cuenta === c ? 'bg-purple-600 text-white' : esCobee(c) ? 'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                  {cuentaLabel(c)}
                </button>
              ))}
            </div>
            {esCobee(formData.cuenta) && ['gasto', 'ingreso'].includes(formData.tipo) && (
              <p className="text-[11px] text-purple-600 dark:text-purple-400 mt-2">
                Saldo disponible: <b>{formatAmount(resumenCobeePeriodo(todasLasOperaciones, formData.cuenta, formData.fecha, diaCarga).saldo)}€</b> (hasta el {fechaCorta(periodoCobee(formData.fecha, diaCarga).fin)}) · {formData.cuenta === COBEE_COMIDA ? 'solo Ocio / Alimentación' : 'solo Movilidad'}
              </p>
            )}
          </div>
          )}
          {formData.tipo === 'retirada-hucha' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 block">Origen</label>
                <div className="grid grid-cols-3 gap-2">
                  {['Ahorro', ...cuentasDinero].map(c => (
                    <button key={c} type="button" onClick={() => setFormData({...formData, cuentaOrigen: c})}
                      className={`py-3 rounded-xl text-sm font-semibold transition-all ${
                        formData.cuentaOrigen === c ? 'bg-purple-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}>{c}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 block">Destino</label>
                <div className="grid grid-cols-2 gap-2">
                  {cuentasDinero.map(c => (
                    <button key={c} type="button" onClick={() => setFormData({...formData, cuentaDestino: c})}
                      className={`py-3 rounded-xl text-sm font-semibold transition-all ${
                        formData.cuentaDestino === c ? 'bg-purple-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}>{c}</button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <div className="pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.25rem)] bg-white dark:bg-slate-900 -mx-5 px-5 border-t border-slate-100 dark:border-slate-800 mt-2">
            <button type="submit" className="w-full py-3.5 bg-purple-600 text-white font-bold rounded-xl shadow-lg active:scale-[0.98] transition-transform text-sm">
              {editingOperacion ? 'Guardar cambios' : 'Añadir Movimiento'}
            </button>
          </div>
        </form>
      </MobileSheet>

      {conCobee && showCobeeConfig && (
        <CobeeConfigModal
          config={cobeeConfig}
          operaciones={todasLasOperaciones}
          onClose={() => setShowCobeeConfig(false)}
          onSaved={(cfg) => { setCobeeConfig(cfg); setShowCobeeConfig(false); cargarDatos(); }}
        />
      )}

      {/* Edit Budget Sheet - por categoría */}
      <MobileSheet isOpen={showEditBudget} onClose={() => setShowEditBudget(false)} title="Presupuesto por Categoría" fullHeight>
        <div className="space-y-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Define cuánto quieres gastar como máximo en cada categoría este mes.
          </p>

          <div className="space-y-3">
            {categorias.map(cat => {
              const CatIcon = cat.icon;
              return (
                <div key={cat.nombre} className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${colorMap[cat.color] || colorMap.slate}`}>
                    <CatIcon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">{cat.nombre}</label>
                    <div className="relative">
                      <input
                        type="number" step="1" inputMode="numeric"
                        value={editBudgets[cat.nombre] || ''}
                        onChange={(e) => setEditBudgets({...editBudgets, [cat.nombre]: parseFloat(e.target.value) || 0})}
                        className="w-full h-11 px-3 pr-8 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold"
                        placeholder="0"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">€</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-purple-50 dark:bg-purple-950/20 rounded-xl p-3 border border-purple-200 dark:border-purple-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-purple-700 dark:text-purple-300 uppercase">Total presupuesto</span>
              <span className="text-base font-extrabold text-purple-700 dark:text-purple-300">
                {formatAmount(Object.values(editBudgets).reduce((s, v) => s + (v || 0), 0))}€
              </span>
            </div>
          </div>

          <button
            onClick={async () => {
              try {
                const mesIdx = meses.indexOf(mesSeleccionado);
                await api.post(`/api/user/budgets/${añoSeleccionado}/${mesIdx}`, { presupuestos: editBudgets });
                setCategoryBudgets(editBudgets);
                setShowEditBudget(false);
                setToast('✓ Presupuesto guardado');
                setTimeout(() => setToast(null), 2500);
              } catch (error) {
                setToast('Error al guardar presupuesto');
                setTimeout(() => setToast(null), 3000);
              }
            }}
            className="w-full py-3.5 bg-purple-600 text-white font-bold rounded-xl shadow-lg active:scale-[0.98] transition-transform text-sm"
          >
            Guardar Presupuesto
          </button>
        </div>
      </MobileSheet>
    </div>
  );
};

export default MobilePersonalAccount;
