import React from 'react';
import { PiggyBank, CreditCard, ArrowDownLeft, ShoppingBag } from 'lucide-react';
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

export const LogoCobee = ({ grande = false }) => (
  <span className={`${grande ? 'w-6 h-6 text-[11px]' : 'w-5 h-5 text-[10px]'} rounded-md bg-purple-600 text-white font-extrabold flex items-center justify-center shrink-0`}>C</span>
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

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 lg:gap-4 ${conCobee
      ? 'xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)]'
      : 'xl:grid-cols-3'}`}>
      {/* 1. Lo que tienes hoy */}
      <div className={tarjeta}>
        <p className={etiqueta}>Lo que tienes hoy</p>
        <p className={`${cifra} mt-1`}>{formatAmount(r.patrimonio)} €</p>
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
          <span className="flex items-center gap-1.5 text-xs text-purple-700 dark:text-purple-300"><LogoCobee />Cobee</span>
          <span className="text-2xl font-bold tabular-nums tracking-tight mt-1">{formatAmount(r.cobeeTotal)} €</span>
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
        <p className={etiqueta}>{MESES_LARGOS[mesIdx]}</p>
        <p className={`${cifra} mt-1 ${neto >= 0 ? '!text-emerald-600 dark:!text-emerald-400' : '!text-red-500'}`}>
          {neto > 0 ? '+' : ''}{formatAmount(neto)} €
        </p>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">neto: ingresos − gastos</p>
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

      {/* 4. Hucha */}
      <div className={tarjeta}>
        <p className={etiqueta}>Hucha</p>
        <p className={`${cifra} mt-1`}>{formatAmount(ahorro.saldo || 0)} €</p>
        <span className={`self-start mt-1.5 text-xs font-medium px-2 py-0.5 rounded-md ${dif > 0.004
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
          : dif < -0.004 ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
            : 'bg-slate-100 text-slate-500 dark:bg-stone-800'}`}>
          {dif > 0.004 ? `Este mes sube ${formatAmount(dif)} €` : dif < -0.004 ? `Este mes baja ${formatAmount(-dif)} €` : 'Este mes sin cambios'}
        </span>
        <div className="mt-3" aria-label="Neto a la hucha de los últimos 6 meses">
          <div className="flex items-end gap-1 h-9">
            {ahorro.serie.map(x => (
              <div key={`${x.y}-${x.m}`} className="flex-1 h-full flex items-end" title={`${meses[x.m]} ${x.y}: ${x.neto > 0 ? '+' : ''}${formatAmount(x.neto)} €`}>
                <div className={`w-full rounded-sm ${x.neto >= 0 ? 'bg-emerald-400' : 'bg-red-300'}`}
                  style={{ height: `${x.neto === 0 ? 3 : Math.max(8, (Math.abs(x.neto) / maxSerie) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
            <span>{meses[ahorro.serie[0].m]}</span><span>{meses[ahorro.serie[ahorro.serie.length - 1].m]}</span>
          </div>
        </div>
        <div className="mt-auto pt-3 border-t border-slate-100 dark:border-stone-800 space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Ingresado</span><span className={`tabular-nums ${ahorro.aportado > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>{ahorro.aportado > 0 ? '+' : ''}{formatAmount(ahorro.aportado || 0)} €</span></div>
          <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Sacado</span><span className={`tabular-nums ${ahorro.retirado > 0 ? 'text-red-500' : 'text-slate-400'}`}>{ahorro.retirado > 0 ? '−' : ''}{formatAmount(ahorro.retirado || 0)} €</span></div>
        </div>
      </div>
    </div>
  );
};

export default TarjetasResumen;
