import React from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';

// Variación compacta «▲ 12 %». Para gastos, subir es malo (malo='sube').
export const Delta = ({ comp, malo = 'baja', etiqueta, className = '' }) => {
  if (!comp || comp.pct === null || !Number.isFinite(comp.pct)) {
    return etiqueta ? <span className={`text-[10px] text-slate-400 ${className}`}>{etiqueta} —</span> : null;
  }
  const sube = comp.pct > 0.5;
  const baja = comp.pct < -0.5;
  const esMalo = (malo === 'sube' && sube) || (malo === 'baja' && baja);
  const esBueno = (malo === 'sube' && baja) || (malo === 'baja' && sube);
  const color = esMalo ? 'text-red-500' : esBueno ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400';
  const Icon = sube ? ArrowUp : baja ? ArrowDown : null;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums whitespace-nowrap ${color} ${className}`}>
      {etiqueta && <span className="font-normal text-slate-400 mr-0.5">{etiqueta}</span>}
      {Icon && <Icon className="w-2.5 h-2.5" />}
      {Math.abs(comp.pct).toFixed(0)} %
    </span>
  );
};

export const InsigniaHoy = ({ children = 'Hoy' }) => (
  <span className="text-[8px] font-extrabold tracking-wider px-1.5 py-0.5 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900 uppercase">{children}</span>
);

export const Tarjeta = ({ className = '', children }) => (
  <div className={`bg-white dark:bg-stone-900 p-4 lg:p-5 rounded-xl border border-slate-200 dark:border-stone-800 shadow-sm ${className}`}>{children}</div>
);

export const TituloTarjeta = ({ icon: Icon, children, extra }) => (
  <div className="flex items-center justify-between gap-2 mb-3">
    <h3 className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
      {Icon && <Icon className="w-4 h-4 text-slate-500" />}
      {children}
    </h3>
    {extra}
  </div>
);

// Línea simple para series cortas (patrimonio de los últimos meses)
export const MiniLinea = ({ valores, color = 'currentColor', alto = 28, className = '' }) => {
  if (!valores || valores.length < 2) return null;
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const rango = max - min || 1;
  const puntos = valores.map((v, i) => `${(i / (valores.length - 1)) * 100},${alto - 2 - ((v - min) / rango) * (alto - 4)}`).join(' ');
  return (
    <svg viewBox={`0 0 100 ${alto}`} preserveAspectRatio="none" className={`w-full ${className}`} style={{ height: alto }} aria-hidden="true">
      <polyline points={puntos} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

// Etiquetas #viaje del concepto como chips pequeños
export const Etiquetas = ({ etiquetas, onClick }) => (
  <>
    {etiquetas.map(t => (
      <button
        key={t}
        type="button"
        onClick={onClick ? (e) => { e.stopPropagation(); onClick(t); } : undefined}
        className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300 hover:bg-sky-200"
      >#{t}</button>
    ))}
  </>
);

// Interruptor «Fijo» de una categoría (en el editor de presupuesto)
export const ToggleFijo = ({ activo, onChange, nombre }) => (
  <button type="button" aria-pressed={activo} onClick={() => onChange(!activo)}
    title={activo ? 'Fijo: se paga una vez al mes (sin marca de hoy, cuenta entero en la proyección)' : 'Variable: se compara con el día del mes'}
    aria-label={`${nombre}: ${activo ? 'fijo' : 'variable'}`}
    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${activo
      ? 'bg-slate-700 border-slate-700 text-white dark:bg-slate-200 dark:text-slate-900 dark:border-slate-200'
      : 'border-slate-300 text-slate-400 dark:border-stone-600'}`}>
    {activo ? 'Fijo' : 'Variable'}
  </button>
);
