import React, { useState } from 'react';
import {
  PiggyBank, CreditCard, ArrowDownLeft, ShoppingBag, Info, CalendarDays,
  ArrowUp, ArrowDown, ArrowDownToLine, ArrowUpFromLine
} from 'lucide-react';
import cobeeLogo from '../../../assets/cobee.svg';
import bbvaLogo from '../../../assets/BBVA_2019.svg.png';
import santanderLogo from '../../../assets/santander.png';
import { COBEE_COMIDA, diasRestantesPeriodo, fechaCorta } from '../../../config/cuentasPersonales';
import { formatoPct } from '../../../config/ahorro';
import { ritmoCobee } from '../../../config/personal';

// Las cuatro tarjetas de arriba de Mi Cuenta (escritorio y móvil), cada una con
// el color corporativo de lo que representa:
// 1. Banco (Santander en rojo suave / BBVA en azul suave): total, cuenta y hucha
// 2. Cobee (azul marino y verde): saldo y ritmo de gasto del periodo
// 3. El mes (beige): neto, ingresos y gastos, con lo usado de Cobee
// 4. Hucha (verde): saldo, variación con el mes anterior y últimos 6 meses

const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const BANCOS = {
  Santander: {
    logo: santanderLogo,
    caja: 'bg-red-50 border-red-100 dark:bg-red-950/30 dark:border-red-900/50',
    titulo: 'text-red-800 dark:text-red-200',
    suave: 'text-red-700/70 dark:text-red-200/70',
    linea: 'border-red-100 dark:border-red-900/50'
  },
  BBVA: {
    logo: bbvaLogo,
    caja: 'bg-blue-50 border-blue-100 dark:bg-blue-950/30 dark:border-blue-900/50',
    titulo: 'text-blue-900 dark:text-blue-200',
    suave: 'text-blue-800/70 dark:text-blue-200/70',
    linea: 'border-blue-100 dark:border-blue-900/50'
  }
};

export const LogoCobee = ({ grande = false }) => (
  <img src={cobeeLogo} alt="" className={`${grande ? 'w-7 h-7' : 'w-6 h-6'} rounded-md shrink-0`} />
);

const cifra = 'text-2xl font-bold tabular-nums tracking-tight';

// Gráfico del gasto acumulado de Cobee frente a lo previsto según el día
const GraficoCobee = ({ ritmo }) => {
  const W = 100;
  const H = 36;
  const max = Math.max(ritmo.cargado, ritmo.usado, 1);
  const x = (i) => (ritmo.dias > 1 ? (i / (ritmo.dias - 1)) * W : 0);
  const y = (v) => H - 2 - (v / max) * (H - 4);
  const real = ritmo.acumulado.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const xHoy = x(ritmo.diaHoy - 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-10" aria-hidden="true">
      <line x1="0" y1={y(0)} x2={W} y2={y(ritmo.cargado)} stroke="#221C46" strokeOpacity="0.3" strokeWidth="1.5" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      <line x1={xHoy} y1="0" x2={xHoy} y2={H} stroke="#221C46" strokeOpacity="0.25" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      {ritmo.acumulado.length > 1
        ? <polyline points={real} fill="none" stroke="#00A843" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        : null}
      <circle cx={xHoy} cy={y(ritmo.usado)} r="2.2" fill="#00A843" />
    </svg>
  );
};

const TarjetasResumen = ({
  r, ahorro, mesIdx, operaciones, cuentasUsuario, conCobee, transporteSegunUso, formatAmount, onCobee, onCuenta, cargando = false
}) => {
  const [verExplicacion, setVerExplicacion] = useState(false);
  const [barra, setBarra] = useState(null);

  // Mientras llegan los datos, huecos en vez de ceros
  if (cargando) {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 lg:gap-4 ${conCobee ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`} aria-busy="true">
        {Array.from({ length: conCobee ? 4 : 3 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-slate-200 dark:border-stone-800 p-4 h-56 animate-pulse bg-slate-50 dark:bg-stone-900">
            <div className="h-4 w-24 rounded bg-slate-200 dark:bg-stone-800" />
            <div className="h-7 w-32 rounded bg-slate-200 dark:bg-stone-800 mt-4" />
            <div className="h-3 w-20 rounded bg-slate-200 dark:bg-stone-800 mt-2" />
          </div>
        ))}
      </div>
    );
  }

  const serieP = r.patrimonioSerie;
  const cambio = serieP.length > 1 ? serieP[serieP.length - 1].valor - serieP[serieP.length - 2].valor : 0;
  const banco = BANCOS[cuentasUsuario[0]] || BANCOS.BBVA;
  const otrasCuentas = cuentasUsuario.slice(1).filter(c => !conCobee || Math.abs(r.saldos[c] || 0) > 0.005);

  // El mes: Cobee cuenta solo lo que se usa (suma igual a ingresos y gastos)
  const cobeeUsado = r.resumen.gastosCobee;
  const ingresosMes = r.resumen.ingresosDinero + cobeeUsado;
  const gastosMes = r.resumen.gastosDinero + cobeeUsado;
  const neto = ingresosMes - gastosMes;

  const periodo = r.periodoComida;
  const ritmo = conCobee ? ritmoCobee(operaciones, COBEE_COMIDA, periodo) : null;

  const dif = ahorro.diferencia || 0;
  const maxSerie = Math.max(1, ...ahorro.serie.map(x => Math.abs(x.neto)));
  const sel = barra === null ? ahorro.serie.length - 1 : barra;
  const mesSel = ahorro.serie[sel];

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 lg:gap-4 ${conCobee ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
      {/* 1. Banco */}
      <div className={`rounded-2xl border p-4 flex flex-col ${banco.caja}`}>
        <span className={`flex items-center gap-2 text-sm font-semibold ${banco.titulo}`}>
          <img src={banco.logo} alt="" className="w-7 h-7 object-contain shrink-0" />{cuentasUsuario[0]}
        </span>
        <p className={`${cifra} mt-2 text-slate-900 dark:text-white`}>{formatAmount(r.patrimonio)} €</p>
        <p className={`text-sm mt-0.5 ${cambio >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}
          title="Cuánto ha cambiado lo que tienes (cuenta + hucha) desde el cierre del mes pasado">
          {cambio > 0 ? '+' : ''}{formatAmount(cambio)} € este mes
        </p>
        <div className={`mt-auto pt-3 border-t ${banco.linea} space-y-1.5`}>
          <button type="button" onClick={() => onCuenta?.(cuentasUsuario[0])} className="w-full flex items-center gap-2 text-left">
            <CreditCard className={`w-4 h-4 shrink-0 ${banco.suave}`} />
            <span className={`flex-1 text-sm ${banco.titulo}`}>Cuenta</span>
            <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">{formatAmount(r.saldos[cuentasUsuario[0]] || 0)} €</span>
          </button>
          {otrasCuentas.map(c => (
            <button key={c} type="button" onClick={() => onCuenta?.(c)} className="w-full flex items-center gap-2 text-left text-sm">
              <CreditCard className={`w-4 h-4 shrink-0 ${banco.suave}`} />
              <span className={`flex-1 ${banco.suave}`}>{c}</span>
              <span className="tabular-nums text-slate-700 dark:text-slate-200">{formatAmount(r.saldos[c] || 0)} €</span>
            </button>
          ))}
          <div className="flex items-center gap-2 text-sm">
            <PiggyBank className={`w-4 h-4 shrink-0 ${banco.suave}`} />
            <span className={`flex-1 ${banco.suave}`}>Hucha</span>
            <span className="tabular-nums text-slate-700 dark:text-slate-200">{formatAmount(r.hucha)} €</span>
          </div>
        </div>
      </div>

      {/* 2. Cobee */}
      {conCobee && (
        <button type="button" onClick={onCobee}
          title={r.cobeeAnio?.cargado > 0 ? `En ${r.cobeeAnio.anio} aprovechaste el ${Math.round(r.cobeeAnio.pct)} % de Cobee` : 'Configurar Cobee'}
          className="rounded-2xl border p-4 flex flex-col text-left bg-[#F1F0F8] border-[#E1DEF0] text-[#221C46] dark:bg-[#221C46] dark:border-[#3A3266] dark:text-[#E8E6F5] hover:border-[#B9B2E0] transition-colors">
          <span className="flex items-center gap-2 text-sm font-semibold"><LogoCobee grande />Cobee</span>
          <span className={`${cifra} mt-2`}>{formatAmount(r.cobeeTotal)} €</span>
          <span className="text-sm opacity-70 mt-0.5">hasta el {fechaCorta(periodo.fin)} · {diasRestantesPeriodo(periodo)} días</span>
          {ritmo && ritmo.cargado > 0 && (
            <span className="block mt-2">
              <GraficoCobee ritmo={ritmo} />
              <span className="flex justify-between text-[11px] mt-1">
                <span>Comida: llevas <b className="tabular-nums">{formatAmount(ritmo.usado)} €</b></span>
                <span className="opacity-70 tabular-nums">previsto {formatAmount(ritmo.previsto)} €</span>
              </span>
            </span>
          )}
          <span className="mt-auto pt-2 block text-[11px] space-y-0.5">
            {ritmo && ritmo.cargado > 0 && (
              <span className="block font-medium text-[#00863A] dark:text-[#01EB5E]">Puedes gastar ~{formatAmount(ritmo.porDiaDisponible)} €/día</span>
            )}
            <span className="flex justify-between opacity-70">
              <span>Transporte</span>
              <span className="tabular-nums">
                {transporteSegunUso
                  ? `según uso · ${formatAmount(r.periodoTransporte.usado || 0)} €`
                  : `${formatAmount(r.periodoTransporte.saldo)} / ${formatAmount(r.periodoTransporte.cargado)} €`}
              </span>
            </span>
          </span>
        </button>
      )}

      {/* 3. El mes */}
      <div className="rounded-2xl border p-4 flex flex-col bg-[#FAF6EE] border-[#EDE4D3] dark:bg-stone-900 dark:border-stone-800">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-stone-700 dark:text-stone-200">
            <span className="w-7 h-7 rounded-md bg-[#EFE5D2] dark:bg-stone-800 flex items-center justify-center"><CalendarDays className="w-4 h-4" /></span>
            {MESES_LARGOS[mesIdx]}
          </span>
          <button type="button" onClick={() => setVerExplicacion(v => !v)} aria-expanded={verExplicacion}
            className="p-1 -m-1 text-stone-400 hover:text-stone-600" aria-label="Qué cuenta como ingreso y como gasto">
            <Info className="w-4 h-4" />
          </button>
        </div>
        <p className={`${cifra} mt-2 ${neto >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
          {neto > 0 ? '+' : ''}{formatAmount(neto)} €
        </p>
        <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">neto del mes</p>
        {verExplicacion && (
          <div className="mt-2 rounded-lg bg-white/70 dark:bg-stone-800 p-2.5 text-xs text-stone-600 dark:text-stone-300 space-y-1">
            <p><b>Ingresos:</b> lo que entra en tu cuenta (nómina, devoluciones…).</p>
            <p><b>Gastos:</b> todo lo que pagas, con la cuenta o con Cobee.</p>
            <p><b>Cobee</b> cuenta solo lo que usas: suma lo mismo a ingresos y a gastos. Lo que no usas no cuenta.</p>
            <p><b>No cuentan:</b> lo que mueves a o desde la hucha (sigue siendo tuyo) ni los ajustes de saldo.</p>
          </div>
        )}
        <div className="mt-auto pt-3 border-t border-[#EDE4D3] dark:border-stone-800 space-y-2 text-sm">
          <div>
            <div className="flex items-center gap-2">
              <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="flex-1 text-stone-600 dark:text-stone-300">Ingresos</span>
              <span className="font-semibold tabular-nums text-stone-900 dark:text-white">+{formatAmount(ingresosMes)} €</span>
            </div>
            {cobeeUsado > 0 && <p className="text-[11px] text-stone-400 text-right">incl. {formatAmount(cobeeUsado)} € de Cobee</p>}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-red-500 shrink-0" />
              <span className="flex-1 text-stone-600 dark:text-stone-300">Gastos</span>
              <span className="font-semibold tabular-nums text-stone-900 dark:text-white">−{formatAmount(gastosMes)} €</span>
            </div>
            {cobeeUsado > 0 && <p className="text-[11px] text-stone-400 text-right">incl. {formatAmount(cobeeUsado)} € con Cobee</p>}
          </div>
        </div>
      </div>

      {/* 4. Hucha */}
      <div className="rounded-2xl shadow-sm p-4 flex flex-col bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <span className="w-7 h-7 rounded-md bg-white/20 flex items-center justify-center shrink-0"><PiggyBank className="w-4 h-4" /></span>Hucha
        </span>
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          <span className={cifra}>{formatAmount(ahorro.saldo || 0)} €</span>
          {Math.abs(dif) > 0.004 && (
            <span className={`inline-flex items-center gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-xs font-bold tabular-nums ${dif > 0 ? 'text-emerald-700' : 'text-red-600'}`}
              title={`${dif > 0 ? '+' : ''}${formatAmount(dif)} € respecto a ${meses[ahorro.mesAnterior.m]}`}>
              {dif > 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
              {formatoPct(ahorro.porcentaje).replace(/^[+−-]/, '')}
            </span>
          )}
        </div>
        <p className="text-sm text-white/80 mt-0.5">vs {meses[ahorro.mesAnterior.m]}: {dif > 0 ? '+' : ''}{formatAmount(dif)} €</p>

        <div className="mt-3" onMouseLeave={() => setBarra(null)}>
          <div className="flex items-end gap-1.5 h-12" role="list" aria-label="Neto a la hucha de los últimos 6 meses">
            {ahorro.serie.map((x, i) => (
              <button key={`${x.y}-${x.m}`} type="button" role="listitem"
                onMouseEnter={() => setBarra(i)} onFocus={() => setBarra(i)} onClick={() => setBarra(i)}
                aria-label={`${meses[x.m]}: ${x.neto > 0 ? '+' : ''}${formatAmount(x.neto)} €`}
                className="flex-1 h-full flex items-end">
                <span className={`block w-full rounded-t transition-opacity ${x.neto >= 0 ? 'bg-white' : 'bg-rose-400'} ${i === sel ? 'opacity-100' : 'opacity-50'}`}
                  style={{ height: `${x.neto === 0 ? 4 : Math.max(10, (Math.abs(x.neto) / maxSerie) * 100)}%` }} />
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 mt-1">
            {ahorro.serie.map((x, i) => (
              <span key={`${x.y}-${x.m}`} className={`flex-1 text-center text-[10px] ${i === sel ? 'font-bold text-white' : 'text-white/60'}`}>{meses[x.m]}</span>
            ))}
          </div>
          <p className="text-[11px] text-white/90 mt-1 text-center tabular-nums" aria-live="polite">
            {meses[mesSel.m]}: {mesSel.neto > 0 ? '+' : ''}{formatAmount(mesSel.neto)} € · hucha {formatAmount(mesSel.saldo)} €
          </p>
        </div>

        <div className="mt-auto pt-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-white/15 px-2.5 py-2">
            <span className="flex items-center gap-1 text-[11px] text-white/85"><ArrowDownToLine className="w-3.5 h-3.5" />Ingresado</span>
            <span className="block text-base font-bold tabular-nums">{ahorro.aportado > 0 ? '+' : ''}{formatAmount(ahorro.aportado || 0)} €</span>
          </div>
          <div className="rounded-lg bg-white/15 px-2.5 py-2">
            <span className="flex items-center gap-1 text-[11px] text-white/85"><ArrowUpFromLine className="w-3.5 h-3.5" />Sacado</span>
            <span className="block text-base font-bold tabular-nums">{ahorro.retirado > 0 ? '−' : ''}{formatAmount(ahorro.retirado || 0)} €</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TarjetasResumen;
