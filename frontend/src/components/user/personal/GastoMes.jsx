import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import { CATEGORIAS, getCategoria } from '../../../config/categorias';
import { estiloCobee, fechaCorta, fechaISO } from '../../../config/cuentasPersonales';
import { comparar, conceptoSinEtiquetas, topGastos } from '../../../config/personal';
import { Delta } from './ui';

// Un único bloque para el gasto del mes (antes «Presupuesto» y «¿En qué gasto?»):
// total frente al presupuesto con la marca de hoy, proyección al cierre y una
// fila por categoría (gastado, barra contra su presupuesto y variación con tu
// media). La pestaña «Mayores» muestra los 5 gastos más grandes.

const mesesLargos = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const GastoMes = ({
  resumen, media, ritmo, presupuesto, opsMes, formatAmount, onEditarPresupuesto, onFiltrarCategoria, dosColumnas = false
}) => {
  const [vista, setVista] = useState('categorias');
  const valores = presupuesto.valores;
  const totalPresupuesto = CATEGORIAS.reduce((s, c) => s + (valores[c.nombre] || 0), 0);
  const gastado = resumen.gastos;
  const pct = totalPresupuesto > 0 ? (gastado / totalPresupuesto) * 100 : 0;
  const marca = ritmo.esActual ? ritmo.pctMes : null;
  const sobre = gastado > totalPresupuesto && totalPresupuesto > 0;
  const adelantado = marca !== null && pct > marca + 5;
  const colorBarra = sobre ? 'bg-red-500' : adelantado ? 'bg-amber-500' : 'bg-emerald-500';

  const filas = CATEGORIAS
    .map(c => ({ ...c, ...resumen.porCategoria[c.nombre], presupuesto: valores[c.nombre] || 0, media: media?.porCategoria?.[c.nombre] ?? null }))
    .filter(c => c.total > 0 || c.presupuesto > 0)
    .sort((a, b) => b.total - a.total);

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-slate-200 dark:border-stone-800 shadow-sm p-4 lg:p-5">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Gasto del mes</h3>
        <div className="flex items-center gap-1.5">
          <div className="flex bg-slate-100 dark:bg-stone-800 p-0.5 rounded-lg text-[11px] font-semibold">
            {[['categorias', 'Categorías'], ['top', 'Mayores']].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setVista(v)} aria-pressed={vista === v}
                className={`px-2.5 py-1 rounded-md ${vista === v ? 'bg-white dark:bg-stone-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500'}`}>{l}</button>
            ))}
          </div>
          <button type="button" onClick={onEditarPresupuesto} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-stone-800 text-slate-400 hover:text-purple-600" title="Editar presupuesto" aria-label="Editar presupuesto">
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Total frente al presupuesto */}
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-slate-500 dark:text-slate-400 text-sm">
          <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">{formatAmount(gastado)} €</span>
          {totalPresupuesto > 0 && <> de {formatAmount(totalPresupuesto)} €</>}
        </p>
        {media && <Delta comp={comparar(gastado, media.gastos)} malo="sube" etiqueta="vs media" className="!text-[11px]" />}
      </div>
      {totalPresupuesto > 0 && (
        <div className="relative h-2 rounded-full bg-slate-100 dark:bg-stone-800 mt-2">
          <div className={`h-2 rounded-full ${colorBarra}`} style={{ width: `${Math.min(pct, 100)}%` }} />
          {marca !== null && <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-slate-800 dark:bg-white" style={{ left: `${marca}%` }} title={`Hoy: ha pasado el ${Math.round(marca)} % del mes`} />}
        </div>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
        {ritmo.esActual && totalPresupuesto > 0 ? (
          <>A este ritmo cerrarás en <b className={ritmo.sobrePresupuesto > 0 ? 'text-amber-600' : 'text-slate-700 dark:text-slate-200'}>~{formatAmount(ritmo.proyeccion)} €</b>
            {ritmo.sobrePresupuesto > 0 ? `, ${formatAmount(ritmo.sobrePresupuesto)} € por encima` : `, ${formatAmount(-ritmo.sobrePresupuesto)} € por debajo`}
            {' · '}</>
        ) : null}
        Fijos {formatAmount(resumen.fijos)} € · variables {formatAmount(resumen.variables)} €
        {presupuesto.heredadoDe && <span className="text-slate-400"> · presupuesto de {mesesLargos[Number(presupuesto.heredadoDe.slice(5)) - 1]}</span>}
      </p>

      <div className="border-t border-slate-100 dark:border-stone-800 mt-3 pt-3">
        {vista === 'categorias' ? (
          filas.length === 0 ? <p className="text-xs text-slate-400 text-center py-4">Sin gastos este mes</p> : (
            <ul className={`grid gap-x-6 gap-y-1 ${dosColumnas ? 'xl:grid-cols-2' : ''}`}>
              {filas.map(c => {
                const Icon = c.icon;
                const escala = c.presupuesto > 0 ? c.presupuesto : c.total;
                const pDinero = escala > 0 ? ((c.total - c.cobee) / escala) * 100 : 0;
                const pCobee = escala > 0 ? (c.cobee / escala) * 100 : 0;
                const pasado = c.presupuesto > 0 && c.total > c.presupuesto;
                return (
                  <li key={c.nombre}>
                    <button type="button" onClick={() => onFiltrarCategoria?.(c.nombre)}
                      className="w-full grid grid-cols-[minmax(0,6.5rem)_1fr_auto] sm:grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-3 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-stone-800/60 text-left"
                      title={`${c.nombre}: ${formatAmount(c.total)} €${c.presupuesto ? ` de ${formatAmount(c.presupuesto)} €` : ' (sin presupuesto)'}${c.cobee > 0 ? ` · ${formatAmount(c.cobee)} € con Cobee` : ''}${c.media ? ` · media ${formatAmount(c.media)} €` : ''}`}>
                      <span className="flex items-center gap-1.5 min-w-0 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: c.hex }} />
                        <span className="truncate">{c.nombre}</span>
                      </span>
                      <span className="relative h-1.5 rounded-full bg-slate-100 dark:bg-stone-800">
                        <span className="absolute inset-0 rounded-full overflow-hidden flex">
                          <span className="h-full" style={{ width: `${Math.min(pDinero, 100)}%`, backgroundColor: pasado ? '#ef4444' : c.hex }} />
                          {pCobee > 0 && <span className="h-full" style={{ width: `${Math.max(0, Math.min(pCobee, 100 - Math.min(pDinero, 100)))}%`, ...estiloCobee(c.hex) }} />}
                        </span>
                        {marca !== null && c.presupuesto > 0 && !c.fija && <span className="absolute -top-0.5 -bottom-0.5 w-px bg-slate-500/70" style={{ left: `${marca}%` }} />}
                      </span>
                      <span className="flex items-center gap-1.5 justify-end text-xs tabular-nums whitespace-nowrap">
                        <span className={`font-semibold ${pasado ? 'text-red-600' : 'text-slate-900 dark:text-white'}`}>{formatAmount(c.total)}</span>
                        <span className="text-slate-400">/ {c.presupuesto ? formatAmount(c.presupuesto) : '—'}</span>
                        <span className="w-10 text-right">{c.media > 0 ? <Delta comp={comparar(c.total, c.media)} malo="sube" /> : null}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <ol className="space-y-1">
            {topGastos(opsMes, 5).map(op => {
              const cat = getCategoria(op.category);
              return (
                <li key={op.id} className="flex items-center gap-2 text-xs py-1">
                  <span className="w-1.5 h-5 rounded-full shrink-0" style={{ backgroundColor: cat.hex }} />
                  <span className="flex-1 min-w-0 truncate text-slate-700 dark:text-slate-200">{conceptoSinEtiquetas(op.description) || cat.nombre}</span>
                  <span className="text-slate-400 shrink-0">{fechaCorta(fechaISO(op.date))} · {cat.nombre}</span>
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

export default GastoMes;
