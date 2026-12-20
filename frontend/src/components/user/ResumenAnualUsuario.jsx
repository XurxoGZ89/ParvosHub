import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ComposedChart, Line, Cell, ReferenceLine } from 'recharts';
import { ChevronLeft, ChevronRight, TrendingUp, TrendingDown, BarChart3, ArrowUpRight, ArrowDownRight, Minus, Wallet, CreditCard, ArrowLeft, PiggyBank } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import usePrivacyStore from '../../stores/privacyStore';
import useAuthStore from '../../stores/authStore';
import api from '../../lib/api';
import { esCobee, tieneCobee, getCuentasSaldo, estiloCobee } from '../../config/cuentasPersonales';
import { evolucionAnual, formatoPct } from '../../config/ahorro';
import { CATEGORIAS, NOMBRES_CATEGORIAS, CATEGORIA_AJUSTE } from '../../config/categorias';
import ResumenAnualExtra from './personal/ResumenAnualExtra';
import useCategoriasFijas from '../../hooks/useCategoriasFijas';

const mesKeys = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Categorías de la cuenta personal: las mismas que en Mi Cuenta (config/categorias.js)
const categorias = NOMBRES_CATEGORIAS;
const colorsPorCategoria = Object.fromEntries(CATEGORIAS.map(c => [c.nombre, c.hex]));

const tipoEnToEs = (tipo) => {
  const map = { expense: 'gasto', income: 'ingreso', savings: 'hucha', savings_withdrawal: 'retirada-hucha' };
  return map[tipo] || tipo;
};

const formatearMoneda = (numero) => {
  const formateado = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: true
  }).format(numero);
  return formateado.endsWith(',00') ? formateado.slice(0, -3) : formateado;
};

// Fecha 'YYYY-MM-DD...' -> { y, m } sin problemas de zona horaria
const parseFecha = (date) => {
  const str = String(date);
  const match = str.match(/^(\d{4})-(\d{2})/);
  if (match) return { y: Number(match[1]), m: Number(match[2]) - 1 };
  const d = new Date(date);
  return { y: d.getFullYear(), m: d.getMonth() };
};

const CustomTooltip = ({ active, payload, label, hiddenNumbers }) => {
  if (!active || !payload || !payload.length) return null;
  const fila = payload[0].payload;
  const fmt = (v) => (hiddenNumbers ? '•••' : `${formatearMoneda(v)} €`);
  const lineas = categorias.filter(cat => fila[cat] > 0);
  return (
    <div className="bg-white dark:bg-stone-800 rounded-xl border border-slate-200 dark:border-stone-700 shadow-lg p-3 min-w-[180px]">
      <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2 border-b border-slate-100 dark:border-stone-700 pb-1.5">{label}</p>
      {lineas.map(cat => (
        <div key={cat} className="py-0.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: colorsPorCategoria[cat] }} />
              <span className="text-[11px] text-slate-600 dark:text-slate-400">{cat}</span>
            </div>
            <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">{fmt(fila[cat])}</span>
          </div>
          {fila[`${cat}__cobee`] > 0 && (
            <div className="text-[10px] text-purple-600 dark:text-purple-400 pl-3.5">de ellos Cobee: {fmt(fila[`${cat}__cobee`])}</div>
          )}
        </div>
      ))}
      <div className="flex items-center justify-between gap-4 pt-1.5 mt-1 border-t border-slate-100 dark:border-stone-700">
        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">Total</span>
        <span className="text-[11px] font-bold text-slate-900 dark:text-white">{fmt(fila.Total)}</span>
      </div>
    </div>
  );
};

const ResumenAnualUsuario = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { hiddenNumbers } = usePrivacyStore();
  const { user } = useAuthStore();
  const conCobee = tieneCobee(user?.username);
  const cuentasDinero = useMemo(() => getCuentasSaldo(user?.username), [user?.username]);
  const nombreUsuario = user?.username === 'xurxo' ? 'Xurxo' : 'Sonia';

  const [operaciones, setOperaciones] = useState([]);
  const [anioSeleccionado, setAnioSeleccionado] = useState(new Date().getFullYear());
  const [aniosDisponibles, setAniosDisponibles] = useState([new Date().getFullYear()]);
  const [cargando, setCargando] = useState(true);
  const { version: fijasVersion } = useCategoriasFijas();

  const cargarOperaciones = useCallback(async () => {
    try {
      setCargando(true);
      const res = await api.get('/api/user/operations');
      const ops = (res.data || []).map(op => ({ ...op, type: tipoEnToEs(op.type) }));
      setOperaciones(ops);
      const anios = Array.from(new Set([
        new Date().getFullYear(),
        ...ops.filter(op => op.date).map(op => parseFecha(op.date).y)
      ])).filter(a => a >= 2024).sort((a, b) => b - a);
      setAniosDisponibles(anios);
    } catch (err) {
      console.error('Error al cargar operaciones personales:', err);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarOperaciones();
  }, [cargarOperaciones]);

  // Datos por mes del año seleccionado
  const datos = useMemo(() => {
    const filas = mesKeys.map((mesKey, i) => ({
      mes: mesKey,
      mesNum: i + 1,
      ...Object.fromEntries(categorias.map(c => [c, 0])),
      ...Object.fromEntries(categorias.map(c => [`${c}__cobee`, 0])),
      ingreso: 0,
      ingresoCobee: 0,
      gastoCobee: 0,
      Total: 0
    }));

    operaciones.forEach(op => {
      if (!op.date) return;
      const { y, m } = parseFecha(op.date);
      if (y !== anioSeleccionado) return;
      const fila = filas[m];
      const cantidad = parseFloat(op.amount || 0);
      // Los ajustes de saldo (cuadrar con el banco) no son ingresos ni gastos
      if (op.category === CATEGORIA_AJUSTE) return;

      if (op.type === 'ingreso') {
        // Ingresos: dinero + Cobee (en especie)
        fila.ingreso += cantidad;
        if (esCobee(op.account_name)) fila.ingresoCobee += cantidad;
      } else if (op.type === 'gasto') {
        // (Las retiradas de la hucha ya no cuentan como ingreso: es tu propio ahorro volviendo)
        const cat = categorias.includes(op.category) ? op.category : 'Extra';
        fila[cat] += cantidad;
        fila.Total += cantidad;
        if (esCobee(op.account_name)) {
          fila.gastoCobee += cantidad;
          fila[`${cat}__cobee`] += cantidad;
        }
      }
    });

    return filas;
  }, [operaciones, anioSeleccionado]);

  const sum = (key) => datos.reduce((s, d) => s + (Number(d[key]) || 0), 0);
  const totalIngresos = sum('ingreso');
  const totalGastos = sum('Total');
  const totalIngresosCobee = sum('ingresoCobee');
  const totalGastosCobee = sum('gastoCobee');
  // Evolución de la hucha y capacidad de ahorro (mismo cálculo que Mi Cuenta)
  const evo = useMemo(() => evolucionAnual(operaciones, anioSeleccionado, { cuentasDinero }), [operaciones, anioSeleccionado, cuentasDinero]);
  // Capacidad de ahorro = ingresos de dinero − gastos con dinero (sin Cobee ni retiradas)
  const diferencia = evo.capacidad;
  const totalesPorCategoria = Object.fromEntries(categorias.map(c => [c, sum(c)]));
  const cobeePorCategoria = Object.fromEntries(categorias.map(c => [c, sum(`${c}__cobee`)]));
  // En gráfico y tabla solo las categorías con gasto este año (son 11 en total)
  const categoriasAnio = categorias.filter(c => totalesPorCategoria[c] > 0);
  const hayGastosCobee = totalGastosCobee > 0;

  const mesesConDatos = datos.filter(m => m.Total > 0).length;
  const mediaMensual = mesesConDatos > 0 ? totalGastos / mesesConDatos : 0;
  const mesMasGasto = datos.reduce((max, d) => (d.Total > (max?.Total || 0) ? d : max), null);
  const categoriaMasGasto = categorias.reduce((max, c) => (totalesPorCategoria[c] > (max ? totalesPorCategoria[max] : 0) ? c : max), null);
  const tasaAhorro = evo.tasa;
  const mesCorto = (i) => (t(mesKeys[i]) || mesKeys[i]).substring(0, 3);
  const datosHucha = evo.meses.map(x => ({ ...x, mesLabel: mesCorto(x.m), saldoLinea: x.futuro ? null : x.saldoFin, netoBarra: x.futuro ? null : x.neto }));
  const aprovechamientoCobee = totalIngresosCobee > 0 ? (totalGastosCobee / totalIngresosCobee) * 100 : 0;

  const money = (v) => (hiddenNumbers ? '•••' : formatearMoneda(v));

  const cambiarAnio = (direccion) => {
    const idx = aniosDisponibles.indexOf(anioSeleccionado);
    const nuevo = idx - direccion;
    if (nuevo >= 0 && nuevo < aniosDisponibles.length) setAnioSeleccionado(aniosDisponibles[nuevo]);
  };

  const cardCls = 'bg-white dark:bg-stone-900 p-2.5 lg:p-3 rounded-2xl border border-slate-200 dark:border-stone-800 shadow-sm';
  const eyebrow = 'text-[9px] lg:text-[10px] font-bold text-slate-400 uppercase tracking-widest';
  const thCls = 'px-2 lg:px-3 py-3.5 border-b border-slate-200 dark:border-stone-700 font-bold text-right text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-widest';

  return (
    <div className="pb-8 lg:p-8 lg:space-y-8">
      {/* Header con selector de año */}
      <div className="sticky top-0 z-30 bg-white dark:bg-stone-950 lg:bg-transparent lg:relative p-4 lg:p-0 border-b lg:border-0 border-slate-200 dark:border-stone-800">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-3 lg:gap-4">
          <h1 className="text-xl lg:text-2xl font-bold tracking-tight flex items-center gap-2 lg:order-1">
            <BarChart3 className="w-5 h-5 lg:w-6 lg:h-6 text-purple-600" />
            {t('resumenAnual') || 'Resumen Anual'} - {nombreUsuario}
          </h1>
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-stone-900 p-1.5 rounded-xl shadow-sm lg:order-2 lg:mx-auto">
            <button
              onClick={() => cambiarAnio(-1)}
              disabled={aniosDisponibles.indexOf(anioSeleccionado) === aniosDisponibles.length - 1}
              className="p-2.5 hover:bg-white dark:hover:bg-stone-800 rounded-lg transition-colors active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="px-6 py-2 text-sm lg:text-base font-bold whitespace-nowrap min-w-[100px] text-center">{anioSeleccionado}</div>
            <button
              onClick={() => cambiarAnio(1)}
              disabled={aniosDisponibles.indexOf(anioSeleccionado) === 0}
              className="p-2.5 hover:bg-white dark:hover:bg-stone-800 rounded-lg transition-colors active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <div className="lg:order-3 lg:w-[120px] flex lg:justify-end">
            <button
              onClick={() => navigate('/user-account')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Mi cuenta
            </button>
          </div>
        </div>
      </div>

      {/* Tarjetas resumen */}
      <div className="grid grid-cols-2 lg:grid-cols-12 gap-3 lg:gap-6 p-4 lg:p-0">
        <div className={`col-span-1 lg:col-span-3 ${cardCls}`}>
          <div className="flex items-center justify-between mb-1">
            <p className={eyebrow}>Ingresos</p>
            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <h3 className="text-lg lg:text-2xl font-extrabold text-emerald-500">{money(totalIngresos)} €</h3>
          {conCobee && totalIngresosCobee > 0 ? (
            <p className="text-[10px] lg:text-xs text-purple-600 dark:text-purple-400 mt-0.5 font-semibold">
              de ellos Cobee: {money(totalIngresosCobee)} €
            </p>
          ) : (
            <p className="text-[10px] lg:text-xs text-slate-400 mt-0.5">{anioSeleccionado}</p>
          )}
        </div>

        <div className={`col-span-1 lg:col-span-3 ${cardCls}`}>
          <div className="flex items-center justify-between mb-1">
            <p className={eyebrow}>Gastos</p>
            <ArrowDownRight className="w-3.5 h-3.5 text-red-500" />
          </div>
          <h3 className="text-lg lg:text-2xl font-extrabold text-red-500">{money(totalGastos)} €</h3>
          <p className="text-[10px] lg:text-xs text-slate-400 mt-0.5">Media: {money(mediaMensual)} €/mes</p>
        </div>

        <div className={`col-span-1 lg:col-span-3 p-2.5 lg:p-3 rounded-2xl border shadow-sm text-white ${
          diferencia >= 0
            ? 'bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-400/30'
            : 'bg-gradient-to-br from-red-500 to-orange-600 border-red-400/30'
        }`}>
          <div className="flex items-center justify-between mb-1">
            <p className="text-[9px] lg:text-[10px] font-bold uppercase tracking-widest opacity-90" title="Ingresos de dinero − gastos pagados con dinero. Sin Cobee ni retiradas de la hucha.">Capacidad de ahorro</p>
            {diferencia >= 0 ? <TrendingUp className="w-3.5 h-3.5 opacity-80" /> : <TrendingDown className="w-3.5 h-3.5 opacity-80" />}
          </div>
          <h3 className="text-lg lg:text-2xl font-extrabold">{diferencia > 0 ? '+' : ''}{money(diferencia)} €</h3>
          <p className="text-[10px] lg:text-xs opacity-80 mt-0.5">
            {tasaAhorro !== null ? `${tasaAhorro.toFixed(1).replace('.', ',')} % de ${money(evo.ingresosDinero)} € de ingresos (sin Cobee)` : `${diferencia >= 0 ? 'Superávit' : 'Déficit'} en ${anioSeleccionado}`}
          </p>
        </div>

        <div className={`col-span-1 lg:col-span-3 ${cardCls}`}>
          <div className="flex items-center justify-between mb-1">
            <p className={eyebrow}>Highlights</p>
            <Wallet className="w-3.5 h-3.5 text-purple-500" />
          </div>
          <div className="space-y-1">
            {mesMasGasto && mesMasGasto.Total > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] lg:text-xs text-slate-500">Mes pico</span>
                <span className="text-[10px] lg:text-xs font-bold text-slate-800 dark:text-slate-200 text-right">
                  {t(mesMasGasto.mes)} ({money(mesMasGasto.Total)} €)
                </span>
              </div>
            )}
            {categoriaMasGasto && totalesPorCategoria[categoriaMasGasto] > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] lg:text-xs text-slate-500">Mayor gasto</span>
                <span className="text-[10px] lg:text-xs font-bold text-slate-800 dark:text-slate-200">{categoriaMasGasto}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] lg:text-xs text-slate-500">Neto a la hucha</span>
              <span className={`text-[10px] lg:text-xs font-bold ${evo.neto >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>{evo.neto > 0 ? '+' : ''}{money(evo.neto)} €</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] lg:text-xs text-slate-500">Meses con datos</span>
              <span className="text-[10px] lg:text-xs font-bold text-slate-800 dark:text-slate-200">{mesesConDatos}/12</span>
            </div>
          </div>
        </div>
      </div>

      {/* Evolución de la hucha */}
      <div className="p-4 lg:p-0">
        <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 lg:p-8 border border-slate-200 dark:border-stone-800 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm lg:text-base font-bold flex items-center gap-2">
              <PiggyBank className="w-4 h-4 text-emerald-500" />
              Evolución de la hucha
            </h2>
            <span className="text-[9px] lg:text-[10px] font-semibold text-slate-400 uppercase tracking-wide">{anioSeleccionado}</span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 lg:gap-3">
            <div className="bg-slate-50 dark:bg-stone-800 rounded-xl p-3">
              <p className={eyebrow}>Inicio → fin</p>
              <p className="text-sm lg:text-lg font-extrabold mt-0.5 tabular-nums">{money(evo.saldoInicio)} → {money(evo.saldoFin)} €</p>
              <p className="text-[10px] text-slate-400">1 ene → {evo.mesesTranscurridos === 12 ? '31 dic' : `fin de ${mesCorto(Math.max(0, evo.mesesTranscurridos - 1))}`}</p>
            </div>
            <div className="bg-slate-50 dark:bg-stone-800 rounded-xl p-3">
              <p className={eyebrow}>Crecimiento</p>
              <p className={`text-sm lg:text-lg font-extrabold mt-0.5 tabular-nums ${evo.crecimiento >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                {evo.crecimiento > 0 ? '+' : ''}{money(evo.crecimiento)} €
              </p>
              <p className="text-[10px] text-slate-400">{evo.crecimientoPct === null ? 'sin saldo inicial para comparar' : `${formatoPct(evo.crecimientoPct)} en el año`}</p>
            </div>
            <div className="bg-slate-50 dark:bg-stone-800 rounded-xl p-3">
              <p className={eyebrow}>Aportado / retirado</p>
              <p className="text-sm lg:text-lg font-extrabold mt-0.5 tabular-nums">
                <span className="text-emerald-600 dark:text-emerald-400">+{money(evo.aportado)}</span> <span className="text-slate-300">/</span> <span className="text-red-500">−{money(evo.retirado)}</span>
              </p>
              <p className="text-[10px] text-slate-400">{evo.mesesConRetirada} {evo.mesesConRetirada === 1 ? 'mes' : 'meses'} con retiradas</p>
            </div>
            <div className="bg-slate-50 dark:bg-stone-800 rounded-xl p-3">
              <p className={eyebrow}>Media neta / mes</p>
              <p className={`text-sm lg:text-lg font-extrabold mt-0.5 tabular-nums ${evo.mediaNeta >= 0 ? '' : 'text-red-500'}`}>{evo.mediaNeta > 0 ? '+' : ''}{money(evo.mediaNeta)} €</p>
              <p className="text-[10px] text-slate-400">
                {evo.mejorMes ? `Mejor: ${mesCorto(evo.mejorMes.m)} (${evo.mejorMes.neto > 0 ? '+' : ''}${money(evo.mejorMes.neto)} €)` : `${evo.mesesMedia} meses con datos`}
              </p>
            </div>
          </div>

          {evo.aportado > 0 || evo.retirado > 0 || evo.saldoInicio !== 0 ? (
            <>
              <ResponsiveContainer width="100%" height={260} className="mt-5">
                <ComposedChart data={datosHucha} margin={{ top: 10, right: 0, bottom: 0, left: -10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-stone-800" vertical={false} />
                  <XAxis dataKey="mesLabel" tick={{ fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="neto" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => (hiddenNumbers ? '•••' : `${v}€`)} />
                  <YAxis yAxisId="saldo" orientation="right" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => (hiddenNumbers ? '•••' : `${v}€`)} />
                  <ReferenceLine yAxisId="neto" y={0} stroke="#94a3b8" />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,0,0,0.03)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const x = payload[0].payload;
                      if (x.futuro) return null;
                      const fmt = (v) => (hiddenNumbers ? '•••' : `${formatearMoneda(v)} €`);
                      return (
                        <div className="bg-white dark:bg-stone-800 rounded-xl border border-slate-200 dark:border-stone-700 shadow-lg p-3 text-[11px] min-w-[170px] space-y-0.5">
                          <p className="font-bold text-slate-700 dark:text-slate-200 capitalize border-b border-slate-100 dark:border-stone-700 pb-1 mb-1">{t(mesKeys[x.m]) || mesKeys[x.m]}</p>
                          <div className="flex justify-between gap-3"><span className="text-slate-500">Aportado</span><span className="font-semibold text-emerald-600">+{fmt(x.aportado)}</span></div>
                          <div className="flex justify-between gap-3"><span className="text-slate-500">Retirado</span><span className="font-semibold text-red-500">−{fmt(x.retirado)}</span></div>
                          <div className="flex justify-between gap-3"><span className="text-slate-500">Neto</span><span className="font-bold">{x.neto > 0 ? '+' : ''}{fmt(x.neto)}</span></div>
                          <div className="flex justify-between gap-3 pt-1 border-t border-slate-100 dark:border-stone-700"><span className="text-slate-500">Hucha a fin de mes</span><span className="font-bold">{fmt(x.saldoFin)}</span></div>
                          <div className="flex justify-between gap-3"><span className="text-slate-500">vs mes anterior</span><span className="font-semibold">{formatoPct(x.porcentaje)}</span></div>
                        </div>
                      );
                    }}
                  />
                  <Bar yAxisId="neto" dataKey="netoBarra" name="Neto del mes" radius={[3, 3, 0, 0]} maxBarSize={28}>
                    {datosHucha.map(x => <Cell key={x.m} fill={x.neto < 0 ? '#f87171' : '#34d399'} />)}
                  </Bar>
                  <Line yAxisId="saldo" type="monotone" dataKey="saldoLinea" name="Hucha a fin de mes" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} />
                </ComposedChart>
              </ResponsiveContainer>
              <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-400 mt-1">
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />Neto del mes (eje izq.)</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-red-400" />Mes con más retirado que aportado</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-4 h-0.5 bg-teal-600" />Hucha a fin de mes (eje dcho.)</span>
              </p>

              <div className="overflow-x-auto mt-5">
                <table className="w-full border-collapse text-xs min-w-[560px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-stone-800">
                      <th className={`${thCls} text-left px-3`}>Mes</th>
                      <th className={thCls}>Aportado</th>
                      <th className={thCls}>Retirado</th>
                      <th className={thCls}>Neto</th>
                      <th className={thCls}>Hucha fin de mes</th>
                      <th className={thCls}>Δ % vs anterior</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-stone-800">
                    {evo.meses.map(x => (
                      <tr key={x.m} className={x.futuro ? 'opacity-40' : 'hover:bg-slate-50 dark:hover:bg-stone-800/50'}>
                        <td className="px-3 py-2.5 text-left font-semibold capitalize text-slate-800 dark:text-slate-200">{t(mesKeys[x.m]) || mesKeys[x.m]}</td>
                        <td className="px-2 lg:px-3 py-2.5 text-right text-emerald-600 dark:text-emerald-400">{x.aportado > 0 ? `+${money(x.aportado)} €` : '–'}</td>
                        <td className="px-2 lg:px-3 py-2.5 text-right text-red-500 dark:text-red-400">{x.retirado > 0 ? `−${money(x.retirado)} €` : '–'}</td>
                        <td className={`px-2 lg:px-3 py-2.5 text-right font-bold ${x.neto > 0 ? 'text-emerald-600 dark:text-emerald-400' : x.neto < 0 ? 'text-red-500' : 'text-slate-400'}`}>
                          {x.futuro ? '–' : `${x.neto > 0 ? '+' : ''}${money(x.neto)} €`}
                        </td>
                        <td className="px-2 lg:px-3 py-2.5 text-right font-bold text-slate-800 dark:text-slate-100">{x.futuro ? '–' : `${money(x.saldoFin)} €`}</td>
                        <td className={`px-2 lg:px-3 py-2.5 text-right font-semibold ${x.porcentaje > 0 ? 'text-emerald-600 dark:text-emerald-400' : x.porcentaje < 0 ? 'text-red-500' : 'text-slate-400'}`}>
                          {x.futuro ? '–' : formatoPct(x.porcentaje)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 dark:bg-stone-800 border-t-2 border-slate-300 dark:border-stone-600 font-bold">
                      <td className="px-3 py-3 text-left text-[10px] uppercase tracking-widest">Año</td>
                      <td className="px-2 lg:px-3 py-3 text-right text-emerald-600 dark:text-emerald-400">+{money(evo.aportado)} €</td>
                      <td className="px-2 lg:px-3 py-3 text-right text-red-500">−{money(evo.retirado)} €</td>
                      <td className="px-2 lg:px-3 py-3 text-right">{evo.neto > 0 ? '+' : ''}{money(evo.neto)} €</td>
                      <td className="px-2 lg:px-3 py-3 text-right">{money(evo.saldoFin)} €</td>
                      <td className="px-2 lg:px-3 py-3 text-right">{formatoPct(evo.crecimientoPct)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-center text-sm text-slate-400 py-10">Sin movimientos de hucha en {anioSeleccionado}</p>
          )}
        </div>
      </div>

      {/* Cobee del año */}
      {conCobee && totalIngresosCobee > 0 && (
        <div className="p-4 lg:p-0">
          <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/40 rounded-2xl p-4 lg:p-5 flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-8">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-purple-600" />
              <span className="font-bold text-sm">Cobee {anioSeleccionado}</span>
              <span className="text-[8px] font-extrabold tracking-wider px-1.5 py-0.5 rounded-full bg-purple-600 text-white">EN ESPECIE</span>
            </div>
            <div className="grid grid-cols-3 gap-3 flex-1 text-sm">
              <div><p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Cargado</p><p className="font-extrabold">{money(totalIngresosCobee)} €</p></div>
              <div><p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Usado</p><p className="font-extrabold">{money(totalGastosCobee)} €</p></div>
              <div><p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">No usado (se pierde)</p><p className="font-extrabold text-purple-600">{money(totalIngresosCobee - totalGastosCobee)} €</p></div>
            </div>
            <div className="lg:w-56">
              <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-1">
                <span>Aprovechado</span><span>{aprovechamientoCobee.toFixed(0)}%</span>
              </div>
              <div className="h-2 rounded-full bg-white dark:bg-stone-800 overflow-hidden">
                <div className="h-full rounded-full bg-purple-600" style={{ width: `${Math.min(100, aprovechamientoCobee)}%` }} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Comparación con el año anterior, fijos/variables y mapa de calor */}
      {!cargando && (
        <ResumenAnualExtra key={fijasVersion} operaciones={operaciones} anio={anioSeleccionado} cuentasDinero={cuentasDinero} money={money} mesCorto={mesCorto} />
      )}

      {/* Gráfico */}
      <div className="p-4 lg:p-0">
        <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 lg:p-8 border border-slate-200 dark:border-stone-800 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-sm lg:text-base font-bold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-500" />
              Gastos Mensuales por Categoría ({nombreUsuario})
            </h2>
            <span className="text-[9px] lg:text-[10px] font-semibold text-slate-400 uppercase tracking-wide">{anioSeleccionado}</span>
          </div>

          {cargando ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : totalGastos > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={340}>
                <BarChart
                  data={datos.map(d => ({
                    ...d,
                    mesLabel: (t(d.mes) || d.mes).substring(0, 3),
                    // Para el gráfico: parte pagada con dinero y parte con Cobee (rayada)
                    ...Object.fromEntries(categoriasAnio.flatMap(c => [[`${c}__dinero`, d[c] - d[`${c}__cobee`]], [`${c}__cobeeBar`, d[`${c}__cobee`]]]))
                  }))}
                  margin={{ top: 10, right: 10, bottom: 10, left: -10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-stone-800" />
                  <XAxis dataKey="mesLabel" tick={{ fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => (hiddenNumbers ? '•••' : `${v}€`)} />
                  <Tooltip content={<CustomTooltip hiddenNumbers={hiddenNumbers} />} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
                  <Legend wrapperStyle={{ fontSize: 11, fontWeight: 600 }} iconType="circle" iconSize={8} />
                  <defs>
                    {categoriasAnio.map((cat, i) => (
                      <pattern key={cat} id={`rayado-cobee-${i}`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                        <rect width="6" height="6" fill={colorsPorCategoria[cat]} />
                        <rect width="3" height="6" fill="rgba(255,255,255,0.6)" />
                      </pattern>
                    ))}
                  </defs>
                  {categoriasAnio.flatMap((cat, i) => [
                    <Bar key={cat} dataKey={`${cat}__dinero`} stackId="a" fill={colorsPorCategoria[cat]} name={cat} />,
                    <Bar key={`${cat}-cobee`} dataKey={`${cat}__cobeeBar`} stackId="a" fill={`url(#rayado-cobee-${i})`} name={`${cat} (Cobee)`} legendType="none" />
                  ])}
                </BarChart>
              </ResponsiveContainer>
              {hayGastosCobee && (
                <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 mt-1">
                  <span className="inline-block w-5 h-2.5 rounded-sm" style={estiloCobee('#94a3b8')} />
                  Parte rayada: pagado con Cobee
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2 lg:gap-3 mt-6">
                {categoriasAnio.map(cat => {
                  const total = totalesPorCategoria[cat];
                  const pct = totalGastos > 0 ? ((total / totalGastos) * 100).toFixed(1) : 0;
                  return (
                    <div
                      key={cat}
                      className="bg-slate-50 dark:bg-stone-800 rounded-xl p-3 text-center border-l-4 hover:bg-slate-100 dark:hover:bg-stone-700 transition-all hover:-translate-y-0.5"
                      style={{ borderLeftColor: colorsPorCategoria[cat] }}
                    >
                      <div className="text-[9px] lg:text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 tracking-wide uppercase">{cat}</div>
                      <div className="text-base lg:text-lg font-extrabold mb-0.5" style={{ color: colorsPorCategoria[cat] }}>{money(total)} €</div>
                      <div className="text-[9px] lg:text-[10px] font-semibold text-slate-400 dark:text-slate-500">{pct}%</div>
                      {cobeePorCategoria[cat] > 0 && (
                        <div className="text-[9px] lg:text-[10px] font-semibold text-purple-600 dark:text-purple-400 mt-0.5">Cobee {money(cobeePorCategoria[cat])} €</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="text-center py-16 text-slate-400 dark:text-slate-600">
              <BarChart3 className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">Sin gastos registrados en {anioSeleccionado}</p>
            </div>
          )}
        </div>
      </div>

      {/* Tabla anual */}
      <div className="p-4 lg:p-0">
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-slate-200 dark:border-stone-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm min-w-[1000px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-stone-800">
                  <th className={`${thCls} text-left px-3 lg:px-4`}>Mes</th>
                  <th className={thCls}>Ingresos</th>
                  {categoriasAnio.map(cat => (
                    <th key={cat} className={thCls}>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: colorsPorCategoria[cat] }} />
                        {cat}
                      </span>
                    </th>
                  ))}
                  <th className={thCls}>Gastos</th>
                  <th className={thCls} title="Ingresos de dinero − gastos con dinero (sin Cobee)">Ahorro del mes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-stone-800">
                {datos.map(mes => {
                  const saldo = (mes.ingreso - mes.ingresoCobee) - (mes.Total - mes.gastoCobee);
                  const tieneDatos = mes.Total > 0 || mes.ingreso !== 0;
                  return (
                    <tr key={mes.mes} className={`transition-colors ${tieneDatos ? 'hover:bg-slate-50 dark:hover:bg-stone-800/50' : 'opacity-50'}`}>
                      <td className="px-3 lg:px-4 py-3 text-left text-slate-800 dark:text-slate-200 font-semibold text-xs capitalize">{t(mes.mes) || mes.mes}</td>
                      <td className="px-2 lg:px-3 py-3 text-right text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {mes.ingreso !== 0 ? (
                          <span title={mes.ingresoCobee > 0 ? `Incluye ${formatearMoneda(mes.ingresoCobee)} € de Cobee` : undefined}>
                            {money(mes.ingreso)} €{mes.ingresoCobee > 0 && <span className="text-purple-500">*</span>}
                          </span>
                        ) : '–'}
                      </td>
                      {categoriasAnio.map(cat => (
                        <td key={cat} className={`px-2 lg:px-3 py-3 text-right text-xs ${mes[cat] > 0 ? 'text-slate-800 dark:text-slate-200 font-semibold' : 'text-slate-300 dark:text-stone-700'}`}>
                          {mes[cat] > 0 ? `${money(mes[cat])} €` : '–'}
                        </td>
                      ))}
                      <td className="px-2 lg:px-3 py-3 text-right text-xs font-bold text-red-500 dark:text-red-400">
                        {mes.Total > 0 ? `${money(mes.Total)} €` : '–'}
                      </td>
                      <td className={`px-2 lg:px-3 py-3 text-right text-xs font-bold ${
                        saldo > 0 ? 'text-emerald-500 dark:text-emerald-400' : saldo < 0 ? 'text-red-500 dark:text-red-400' : 'text-slate-400 dark:text-slate-600'
                      }`}>
                        {tieneDatos ? (
                          <span className="inline-flex items-center gap-0.5 justify-end">
                            {saldo > 0 && <ArrowUpRight className="w-3 h-3" />}
                            {saldo < 0 && <ArrowDownRight className="w-3 h-3" />}
                            {saldo === 0 && <Minus className="w-3 h-3" />}
                            {money(saldo)} €
                          </span>
                        ) : '–'}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50 dark:bg-stone-800 border-t-2 border-slate-300 dark:border-stone-600">
                  <td className="px-3 lg:px-4 py-3.5 font-bold text-left text-slate-800 dark:text-slate-100 text-[10px] uppercase tracking-widest">Totales</td>
                  <td className="px-2 lg:px-3 py-3.5 text-right font-bold text-xs text-emerald-600 dark:text-emerald-400">{money(totalIngresos)} €</td>
                  {categoriasAnio.map(cat => (
                    <td key={cat} className="px-2 lg:px-3 py-3.5 text-right font-bold text-xs text-slate-800 dark:text-slate-100">{money(totalesPorCategoria[cat])} €</td>
                  ))}
                  <td className="px-2 lg:px-3 py-3.5 text-right font-bold text-xs text-red-600 dark:text-red-400">{money(totalGastos)} €</td>
                  <td className={`px-2 lg:px-3 py-3.5 text-right font-bold text-xs ${diferencia >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {diferencia > 0 ? '+' : ''}{money(diferencia)} €
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {conCobee && totalIngresosCobee > 0 && (
            <p className="px-4 py-2.5 text-[11px] text-slate-400 border-t border-slate-100 dark:border-stone-800">
              <span className="text-purple-500">*</span> Incluye la carga de Cobee (retribución en especie). Los gastos pagados con Cobee están incluidos en su categoría. «Ahorro del mes» no cuenta Cobee: es ingresos de dinero − gastos pagados con dinero.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResumenAnualUsuario;
