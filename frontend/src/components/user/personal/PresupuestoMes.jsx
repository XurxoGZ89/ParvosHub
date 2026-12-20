import React, { useState } from 'react';
import { Pencil, ChevronDown } from 'lucide-react';
import { CATEGORIAS, esCategoriaFija, getCategoria } from '../../../config/categorias';
import { estiloCobee, fechaCorta, fechaISO } from '../../../config/cuentasPersonales';
import { comparar, conceptoSinEtiquetas, topGastos } from '../../../config/personal';

// Presupuesto del mes, el bloque principal de gasto:
// - Cabecera: gastado frente al presupuesto, barra con la marca de hoy y proyección.
// - «Para vigilar»: categorías variables, una fila cada una con su barra (la parte
//   pagada con Cobee va rayada), marca de hoy y lo que queda o te has pasado.
// - «Fijos»: alquiler, recibos… en etiquetas (no tiene sentido compararlos con el día).
// - Los 5 mayores gastos del mes, plegados al final.

const mesesLargos = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const Etiqueta = ({ restante, conPresupuesto, formatAmount }) => {
  if (!conPresupuesto) return <span className="chip-p bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">sin pres.</span>;
  if (Math.abs(restante) < 0.005) return <span className="chip-p bg-slate-100 text-slate-500 dark:bg-stone-800 dark:text-slate-400">justo</span>;
  if (restante > 0) return <span className="chip-p bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">{formatAmount(restante)}</span>;
  return <span className="chip-p bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-300">−{formatAmount(-restante)}</span>;
};

const PresupuestoMes = ({
  resumen, media, ritmo, presupuesto, opsMes, mesIdx, formatAmount, onEditarPresupuesto, onFiltrarCategoria
}) => {
  const [verTop, setVerTop] = useState(false);
  const valores = presupuesto.valores;
  const total = CATEGORIAS.reduce((s, c) => s + (valores[c.nombre] || 0), 0);
  const gastado = resumen.gastos;
  const restante = total - gastado;
  const pct = total > 0 ? (gastado / total) * 100 : 0;
  const marca = ritmo.esActual ? ritmo.pctMes : null;
  const colorBarra = gastado > total && total > 0 ? 'bg-red-500' : marca !== null && pct > marca + 5 ? 'bg-amber-500' : 'bg-emerald-500';

  const filas = CATEGORIAS
    .map(c => ({ ...c, ...resumen.porCategoria[c.nombre], presupuesto: valores[c.nombre] || 0, media: media?.porCategoria?.[c.nombre] ?? null }))
    .filter(c => c.total > 0 || c.presupuesto > 0);
  // Fijas según la configuración del usuario (categorías elegidas en el lápiz)
  const variables = filas.filter(c => !esCategoriaFija(c.nombre)).sort((a, b) => b.total - a.total);
  const fijas = filas.filter(c => esCategoriaFija(c.nombre)).sort((a, b) => b.total - a.total);
  const totalFijos = fijas.reduce((s, c) => s + c.total, 0);
  const hayCobee = filas.some(c => c.cobee > 0);

  const tituloFila = (c) => [
    `${c.nombre}: ${formatAmount(c.total)} €${c.presupuesto ? ` de ${formatAmount(c.presupuesto)} €` : ' (sin presupuesto)'}`,
    c.cobee > 0 ? `${formatAmount(c.cobee)} € con Cobee` : null,
    c.media > 0 ? `media ${formatAmount(c.media)} € (${(() => { const d = comparar(c.total, c.media); return d?.pct === null ? '—' : `${d.pct > 0 ? '+' : ''}${Math.round(d.pct)} %`; })()})` : null
  ].filter(Boolean).join(' · ');

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-slate-200 dark:border-stone-800 shadow-sm p-4 lg:p-5">
      <style>{'.chip-p{font-size:11px;font-weight:600;padding:2px 7px;border-radius:6px;min-width:3.5rem;text-align:center;white-space:nowrap}'}</style>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Presupuesto de {mesesLargos[mesIdx]}</h3>
        <button type="button" onClick={onEditarPresupuesto} className="p-1.5 -m-1.5 rounded-lg text-slate-400 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20" title="Editar presupuesto y categorías fijas" aria-label="Editar presupuesto">
          <Pencil className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-baseline justify-between gap-2 mt-3">
        <p className="text-slate-500 dark:text-slate-400 text-sm">
          <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{formatAmount(gastado)} €</span>
          {total > 0 && <> de {formatAmount(total)} €</>}
        </p>
        {total > 0 && (
          <span className={`chip-p ${restante >= 0 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-300'}`}>
            {restante >= 0 ? `${formatAmount(restante)} € libres` : `${formatAmount(-restante)} € de más`}
          </span>
        )}
      </div>
      {total > 0 && (
        <div className="relative h-3 rounded-full bg-slate-100 dark:bg-stone-800 mt-2.5">
          <div className={`h-3 rounded-full ${colorBarra}`} style={{ width: `${Math.min(pct, 100)}%` }} />
          {marca !== null && <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-slate-800 dark:bg-white" style={{ left: `${marca}%` }} />}
        </div>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
        {total > 0 && <>Llevas el {Math.round(pct)} %{marca !== null ? ` y ha pasado el ${Math.round(marca)} % del mes` : ''}</>}
        {ritmo.esActual && total > 0 && (
          <> · a este ritmo cerrarás en <b className={ritmo.sobrePresupuesto > 0 ? 'text-amber-600' : 'text-slate-700 dark:text-slate-200'}>~{formatAmount(ritmo.proyeccion)} €</b></>
        )}
        {presupuesto.heredadoDe && <span className="text-slate-400"> · presupuesto de {mesesLargos[Number(presupuesto.heredadoDe.slice(5)) - 1]}</span>}
        {total === 0 && 'Sin presupuesto este mes. Pulsa el lápiz para ponerlo.'}
      </p>

      {/* Para vigilar */}
      {variables.length > 0 && (
        <>
          <div className="flex justify-between text-[11px] text-slate-400 mt-4 mb-1">
            <span>Para vigilar</span><span>gastado / presupuesto</span>
          </div>
          <ul>
            {variables.map(c => {
              const Icon = c.icon;
              const escala = c.presupuesto > 0 ? c.presupuesto : c.total;
              const pDinero = escala > 0 ? ((c.total - c.cobee) / escala) * 100 : 0;
              const pCobee = escala > 0 ? (c.cobee / escala) * 100 : 0;
              const pasado = c.presupuesto > 0 && c.total > c.presupuesto;
              const color = c.presupuesto > 0 ? (pasado ? '#ef4444' : c.hex) : `${c.hex}99`;
              return (
                <li key={c.nombre}>
                  <button type="button" onClick={() => onFiltrarCategoria?.(c.nombre)} title={tituloFila(c)}
                    className="w-full grid grid-cols-[1fr_auto] sm:grid-cols-[9.5rem_1fr_auto] items-center gap-x-3 gap-y-1.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-stone-800/60 text-left">
                    <span className="flex items-center gap-2 min-w-0 text-sm text-slate-700 dark:text-slate-200">
                      <span className="w-6 h-6 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: `${c.hex}1f`, color: c.hex }}>
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span className="truncate">{c.nombre}</span>
                    </span>
                    <span className="relative h-2.5 rounded-full bg-slate-100 dark:bg-stone-800 col-span-2 sm:col-span-1 order-last sm:order-none">
                      <span className="absolute inset-0 rounded-full overflow-hidden flex">
                        <span className="h-full" style={{ width: `${Math.min(pDinero, 100)}%`, backgroundColor: color }} />
                        {pCobee > 0 && <span className="h-full" style={{ width: `${Math.max(0, Math.min(pCobee, 100 - Math.min(pDinero, 100)))}%`, ...estiloCobee(pasado ? '#ef4444' : c.hex) }} />}
                      </span>
                      {marca !== null && c.presupuesto > 0 && <span className="absolute -top-1 -bottom-1 w-0.5 rounded bg-slate-700/60 dark:bg-white/70" style={{ left: `${marca}%` }} />}
                    </span>
                    <span className="flex items-center justify-end gap-2 text-sm tabular-nums whitespace-nowrap">
                      <span>
                        <span className={pasado ? 'font-semibold text-red-600' : 'font-semibold text-slate-900 dark:text-white'}>{formatAmount(c.total)}</span>
                        <span className="text-slate-400"> / {c.presupuesto ? formatAmount(c.presupuesto) : '—'}</span>
                      </span>
                      <Etiqueta restante={c.presupuesto - c.total} conPresupuesto={c.presupuesto > 0} formatAmount={formatAmount} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* Fijos */}
      {fijas.length > 0 && (
        <div className="border-t border-slate-100 dark:border-stone-800 mt-3 pt-3">
          <div className="flex justify-between text-[11px] text-slate-400 mb-2">
            <span>Fijos</span><span className="tabular-nums">{formatAmount(totalFijos)} €</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {fijas.map(c => {
              const pasado = c.presupuesto > 0 && c.total > c.presupuesto + 0.005;
              const sinPres = !c.presupuesto;
              const cls = pasado
                ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                : sinPres ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-stone-800 dark:text-slate-300';
              return (
                <button key={c.nombre} type="button" onClick={() => onFiltrarCategoria?.(c.nombre)} title={tituloFila(c)}
                  className={`text-xs px-2.5 py-1 rounded-lg tabular-nums ${cls} hover:opacity-80`}>
                  {c.nombre} <b className="font-semibold">{formatAmount(c.total)}</b>{c.presupuesto ? ` / ${formatAmount(c.presupuesto)}` : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Pie: leyenda y mayores gastos */}
      <div className="border-t border-slate-100 dark:border-stone-800 mt-3 pt-2.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-3">
            {hayCobee && <span className="flex items-center gap-1.5"><span className="inline-block w-5 h-2 rounded-sm" style={estiloCobee('#94a3b8')} />con Cobee</span>}
            {marca !== null && <span className="flex items-center gap-1.5"><span className="inline-block w-0.5 h-3 rounded bg-slate-500" />hoy</span>}
          </span>
          <button type="button" onClick={() => setVerTop(v => !v)} aria-expanded={verTop} className="flex items-center gap-1 font-semibold text-purple-600 dark:text-purple-400">
            {verTop ? 'Ocultar' : 'Ver'} los 5 mayores gastos <ChevronDown className={`w-3.5 h-3.5 transition-transform ${verTop ? 'rotate-180' : ''}`} />
          </button>
        </div>
        {verTop && (
          <ol className="mt-2 space-y-1">
            {topGastos(opsMes, 5).map(op => {
              const cat = getCategoria(op.category);
              return (
                <li key={op.id} className="flex items-center gap-2 text-xs py-1">
                  <span className="w-1.5 h-5 rounded-full shrink-0" style={{ backgroundColor: cat.hex }} />
                  <span className="flex-1 min-w-0 truncate text-slate-700 dark:text-slate-200">{conceptoSinEtiquetas(op.description) || cat.nombre}</span>
                  <span className="text-slate-400 shrink-0 hidden sm:inline">{fechaCorta(fechaISO(op.date))} · {cat.nombre}</span>
                  <span className="font-semibold tabular-nums w-20 text-right text-slate-900 dark:text-white">{formatAmount(op.amount)} €</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};

export default PresupuestoMes;
