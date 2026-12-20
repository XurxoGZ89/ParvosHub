import React, { useState } from 'react';
import { PiggyBank, CreditCard, ArrowDownLeft, ShoppingBag, Info } from 'lucide-react';
import cobeeLogo from '../../../assets/cobee.svg';
import bbvaLogo from '../../../assets/BBVA_2019.svg.png';
import santanderLogo from '../../../assets/santander.png';
import { diasRestantesPeriodo, fechaCorta } from '../../../config/cuentasPersonales';

// Las cuatro tarjetas de arriba de Mi Cuenta (escritorio y móvil):
// 1. Lo que tienes hoy (dinero + hucha, sin Cobee)
// 2. Cobee (aparte: es en especie y caduca)
// 3. El mes: neto = ingresos − gastos pagados con dinero
// 4. Hucha: saldo, si sube o baja este mes y lo metido/sacado

const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const tarjeta = 'bg-white dark:bg-stone-900 rounded-2xl border border-slate-200 dark:border-stone-800 shadow-sm p-4 flex flex-col';
const etiqueta = 'text-xs text-slate-500 dark:text-slate-400';
const cifra = 'text-2xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight';
const fila = 'flex items-center gap-2 text-sm';

const LogoCuenta = ({ cuenta }) => {
  if (cuenta === 'Santander') return <img src={santanderLogo} alt="" className="w-6 h-6 object-contain shrink-0" />;
  if (cuenta === 'BBVA') return <img src={bbvaLogo} alt="" className="w-6 h-6 object-contain shrink-0" />;
  return (
    <span className="w-6 h-6 rounded-md bg-purple-50 dark:bg-purple-900/30 text-purple-600 flex items-center justify-center shrink-0">
      <CreditCard className="w-3.5 h-3.5" />
    </span>
  );
};

const LogoHucha = () => (
  <span className="w-6 h-6 rounded-md bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center shrink-0">
    <PiggyBank className="w-3.5 h-3.5" />
  </span>
);

// Logo oficial de Cobee (favicon de cobee.io)
export const LogoCobee = ({ grande = false }) => (
  <img src={cobeeLogo} alt="" className={`${grande ? 'w-7 h-7' : 'w-6 h-6'} rounded-md shrink-0`} />
);

// Logo de la cuenta principal para la cabecera de «Lo que tienes hoy»
const LogoCabecera = ({ cuenta }) => (
  cuenta === 'Santander' || cuenta === 'BBVA'
    ? <img src={cuenta === 'Santander' ? santanderLogo : bbvaLogo} alt="" className="w-7 h-7 object-contain shrink-0" />
    : <LogoCuenta cuenta={cuenta} />
);

const Barra = ({ pct, color = 'bg-purple-600', fondo = 'bg-purple-200/70 dark:bg-purple-900/50' }) => (
  <div className={`h-1.5 rounded-full ${fondo} overflow-hidden mt-1`}>
    <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </div>
);

const TarjetasResumen = ({
  r, ahorro, mesIdx, cuentasUsuario, conCobee, transporteSegunUso, formatAmount, onCobee, onCuenta
}) => {
  const serieP = r.patrimonioSerie;
  const cambio = serieP.length > 1 ? serieP[serieP.length - 1].valor - serieP[serieP.length - 2].valor : 0;
  // Cuentas con saldo (para Xurxo, Prepago solo si le queda algo)
  const cuentas = cuentasUsuario.filter((c, i) => i === 0 || !conCobee || Math.abs(r.saldos[c] || 0) > 0.005);
  const neto = r.resumen.ingresosDinero - r.resumen.gastosDinero;
  const maxSerie = Math.max(1, ...ahorro.serie.map(x => Math.abs(x.neto)));
  const dif = ahorro.diferencia || 0;
  const periodo = r.periodoComida;
  const [verExplicacion, setVerExplicacion] = useState(false);

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 lg:gap-4 ${conCobee
      ? 'xl:grid-cols-4'
      : 'xl:grid-cols-3'}`}>
      {/* 1. Lo que tienes hoy */}
      <div className={tarjeta}>
        <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <LogoCabecera cuenta={cuentasUsuario[0]} />Lo que tienes hoy
        </span>
        <p className={`${cifra} mt-2`}>{formatAmount(r.patrimonio)} €</p>
        <p className={`text-sm mt-0.5 ${cambio >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}
          title="Cuánto ha cambiado lo que tienes (cuentas + hucha) desde el cierre del mes pasado. Mover dinero entre la cuenta y la hucha no lo cambia.">
          {cambio > 0 ? '+' : ''}{formatAmount(cambio)} € este mes
        </p>
        <div className="mt-auto pt-4 space-y-2">
          {cuentas.map(c => (
            <button key={c} type="button" onClick={() => onCuenta?.(c)} className={`${fila} w-full text-left hover:opacity-80`}>
              <LogoCuenta cuenta={c} />
              <span className="flex-1 text-slate-600 dark:text-slate-300">{c}</span>
              <span className="font-semibold tabular-nums">{formatAmount(r.saldos[c] || 0)} €</span>
            </button>
          ))}
          <div className={fila}>
            <LogoHucha />
            <span className="flex-1 text-slate-600 dark:text-slate-300">Hucha</span>
            <span className="font-semibold tabular-nums">{formatAmount(r.hucha)} €</span>
          </div>
        </div>
      </div>

      {/* 2. Cobee */}
      {conCobee && (
        <button type="button" onClick={onCobee} title="Configurar Cobee"
          className="rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/60 p-4 flex flex-col text-left text-purple-900 dark:text-purple-100 hover:border-purple-300 transition-colors">
          <span className="flex items-center gap-2 text-xs text-purple-700 dark:text-purple-300"><LogoCobee grande />Cobee</span>
          <span className="text-2xl font-bold tabular-nums tracking-tight mt-2">{formatAmount(r.cobeeTotal)} €</span>
          <span className="text-xs text-purple-600 dark:text-purple-300 mt-0.5">hasta el {fechaCorta(periodo.fin)} · {diasRestantesPeriodo(periodo)} días</span>
          <span className="mt-auto pt-3 space-y-2 block text-xs">
            <span className="block">
              <span className="flex justify-between"><span>Comida</span><span className="tabular-nums">{formatAmount(periodo.saldo)} / {formatAmount(periodo.cargado)}</span></span>
              <Barra pct={periodo.cargado > 0 ? (periodo.saldo / periodo.cargado) * 100 : 0} />
            </span>
            {transporteSegunUso ? (
              <span className="flex justify-between"><span>Transporte</span><span className="tabular-nums">según uso · {formatAmount(r.periodoTransporte.usado || 0)} €</span></span>
            ) : (
              <span className="block">
                <span className="flex justify-between"><span>Transporte</span><span className="tabular-nums">{formatAmount(r.periodoTransporte.saldo)} / {formatAmount(r.periodoTransporte.cargado)}</span></span>
                <Barra pct={r.periodoTransporte.cargado > 0 ? (r.periodoTransporte.saldo / r.periodoTransporte.cargado) * 100 : 0} />
              </span>
            )}
            {r.cobeeAnio && r.cobeeAnio.cargado > 0 && (
              <span className="block text-[11px] text-purple-600 dark:text-purple-300 pt-1">
                En {r.cobeeAnio.anio} aprovechaste el {Math.round(r.cobeeAnio.pct)} %
              </span>
            )}
          </span>
        </button>
      )}

      {/* 3. El mes */}
      <div className={tarjeta}>
        <div className="flex items-center justify-between">
          <p className={etiqueta}>{MESES_LARGOS[mesIdx]}</p>
          <button type="button" onClick={() => setVerExplicacion(v => !v)} aria-expanded={verExplicacion}
            className="p-1 -m-1 text-slate-400 hover:text-slate-600" aria-label="Qué cuenta como ingreso y como gasto">
            <Info className="w-4 h-4" />
          </button>
        </div>
        <p className={`${cifra} mt-1 ${neto >= 0 ? '!text-emerald-600 dark:!text-emerald-400' : '!text-red-500'}`}>
          {neto > 0 ? '+' : ''}{formatAmount(neto)} €
        </p>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">neto: ingresos − gastos</p>
        {verExplicacion && (
          <div className="mt-2 rounded-lg bg-slate-50 dark:bg-stone-800 p-2.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p><b>Ingresos:</b> lo que entra en tu cuenta (nómina, devoluciones…).</p>
            <p><b>Gastos:</b> lo que pagas desde tu cuenta.</p>
            <p><b>No cuentan:</b> lo que mueves a o desde la hucha (sigue siendo tuyo), Cobee (va en su tarjeta) ni los ajustes de saldo.</p>
          </div>
        )}
        <div className="mt-auto pt-4 space-y-2">
          <div className={fila}>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="flex-1 text-slate-600 dark:text-slate-300">Ingresos</span>
            <span className="font-semibold tabular-nums">+{formatAmount(r.resumen.ingresosDinero)} €</span>
          </div>
          <div className={fila}>
            <ShoppingBag className="w-4 h-4 text-red-500 shrink-0" />
            <span className="flex-1 text-slate-600 dark:text-slate-300">Gastos</span>
            <span className="font-semibold tabular-nums">−{formatAmount(r.resumen.gastosDinero)} €</span>
          </div>
          {r.resumen.gastosCobee > 0 && (
            <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-stone-800">
              + {formatAmount(r.resumen.gastosCobee)} € gastados con Cobee
            </p>
          )}
        </div>
      </div>

      {/* 4. Hucha (verde, como antes) */}
      <div className="rounded-2xl shadow-sm p-4 flex flex-col bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
        <span className="flex items-center gap-2 text-xs text-white/90">
          <span className="w-7 h-7 rounded-md bg-white/20 flex items-center justify-center shrink-0"><PiggyBank className="w-4 h-4" /></span>Hucha
        </span>
        <p className="text-2xl font-bold tabular-nums tracking-tight mt-2">{formatAmount(ahorro.saldo || 0)} €</p>
        <span className="self-start mt-1.5 text-xs font-medium px-2 py-0.5 rounded-md bg-white/20">
          {dif > 0.004 ? `Este mes sube ${formatAmount(dif)} €` : dif < -0.004 ? `Este mes baja ${formatAmount(-dif)} €` : 'Este mes sin cambios'}
        </span>
        <div className="mt-3" aria-label="Neto a la hucha de los últimos 6 meses">
          <div className="flex items-end gap-1 h-9">
            {ahorro.serie.map(x => (
              <div key={`${x.y}-${x.m}`} className="flex-1 h-full flex items-end" title={`${meses[x.m]} ${x.y}: ${x.neto > 0 ? '+' : ''}${formatAmount(x.neto)} €`}>
                <div className={`w-full rounded-sm ${x.neto >= 0 ? 'bg-white/85' : 'bg-rose-200'}`}
                  style={{ height: `${x.neto === 0 ? 3 : Math.max(8, (Math.abs(x.neto) / maxSerie) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[10px] text-white/70 mt-0.5">
            <span>{meses[ahorro.serie[0].m]}</span><span>{meses[ahorro.serie[ahorro.serie.length - 1].m]}</span>
          </div>
        </div>
        <div className="mt-auto pt-3 border-t border-white/25 space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-white/85">Ingresado</span><span className="tabular-nums font-semibold">{ahorro.aportado > 0 ? '+' : ''}{formatAmount(ahorro.aportado || 0)} €</span></div>
          <div className="flex justify-between"><span className="text-white/85">Sacado</span><span className="tabular-nums font-semibold">{ahorro.retirado > 0 ? '−' : ''}{formatAmount(ahorro.retirado || 0)} €</span></div>
        </div>
      </div>
    </div>
  );
};

export default TarjetasResumen;
