import React, { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { CATEGORIAS, getCategoria } from '../../../config/categorias';
import { estiloCobee, fechaCorta, fechaISO } from '../../../config/cuentasPersonales';
import { comparar, conceptoSinEtiquetas, topGastos } from '../../../config/personal';
import { Delta, Tarjeta, TituloTarjeta } from './ui';

// «¿En qué gasto?»: fijos frente a variables, categorías comparadas con tu
// media y los mayores gastos del mes. Solo lectura: no pide ningún dato.
const AnalisisGasto = ({ resumen, media, opsMes, formatAmount, onFiltrarCategoria, compacto = false }) => {
  const [vista, setVista] = useState('categorias');
  const total = resumen.gastos;
  const filas = CATEGORIAS
    .map(c => ({ ...c, ...resumen.porCategoria[c.nombre], media: media?.porCategoria?.[c.nombre] ?? null }))
    .filter(c => c.total > 0)
    .sort((a, b) => b.total - a.total);
  const top = topGastos(opsMes, 5);
  const pctFijos = total > 0 ? (resumen.fijos / total) * 100 : 0;

  return (
    <Tarjeta>
      <TituloTarjeta icon={ClipboardList} extra={media && <Delta comp={comparar(total, media.gastos)} malo="sube" etiqueta="vs media" />}>
        ¿En qué gasto?
      </TituloTarjeta>

      {total === 0 ? (
        <div className="text-center py-8 text-slate-400">
          <ClipboardList className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p className="text-xs font-medium">Sin gastos este mes</p>
        </div>
      ) : (
        <>
          <div className="flex items-end justify-between mb-3">
            <div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">{formatAmount(total)} €</p>
              <p className="text-[10px] text-slate-400">{media ? `media ${formatAmount(media.gastos)} € (${media.n} ${media.n === 1 ? 'mes' : 'meses'})` : 'gastado este mes'}</p>
            </div>
            <div className="text-right space-y-0.5">
              <p className="text-[11px] text-slate-500"><span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">{formatAmount(resumen.fijos)} €</span> fijos</p>
              <p className="text-[11px] text-slate-500 flex items-center justify-end gap-1">
                <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">{formatAmount(resumen.variables)} €</span> variables
                {media && <Delta comp={comparar(resumen.variables, media.variables)} malo="sube" />}
              </p>
            </div>
          </div>

          {/* Fijos | variables */}
          <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-stone-800 mb-3" title="Fijos (alquiler, recibos, suscripciones) · Variables">
            <div className="h-full bg-slate-500" style={{ width: `${pctFijos}%` }} />
            <div className="h-full bg-purple-400" style={{ width: `${100 - pctFijos}%` }} />
          </div>

          {/* Barra por categoría */}
          <div className="w-full h-6 rounded-lg overflow-hidden flex mb-4 bg-slate-100 dark:bg-slate-800">
            {filas.map(c => (
              <div key={c.nombre} className="h-full relative" style={{ width: `${(c.total / total) * 100}%`, backgroundColor: c.hex }}
                title={`${c.nombre}: ${formatAmount(c.total)} € (${((c.total / total) * 100).toFixed(1)} %)${c.cobee > 0 ? ` · Cobee ${formatAmount(c.cobee)} €` : ''}`}>
                {c.cobee > 0 && <div className="absolute top-0 right-0 h-full" style={{ width: `${(c.cobee / c.total) * 100}%`, ...estiloCobee(c.hex) }} />}
              </div>
            ))}
          </div>

          <div className="flex gap-1 mb-3 bg-slate-100 dark:bg-stone-800 p-0.5 rounded-lg text-[11px] font-bold">
            {[['categorias', 'Categorías'], ['top', 'Mayores gastos']].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setVista(v)}
                className={`flex-1 py-1 rounded-md ${vista === v ? 'bg-white dark:bg-stone-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500'}`}>{l}</button>
            ))}
          </div>

          {vista === 'categorias' ? (
            <div className={`grid ${compacto ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'} gap-1.5`}>
              {filas.map(c => {
                const Icon = c.icon;
                return (
                  <button key={c.nombre} type="button" onClick={() => onFiltrarCategoria?.(c.nombre)}
                    className="flex items-center gap-2 bg-slate-50 dark:bg-stone-800 rounded-lg px-2.5 py-2 border-l-[3px] text-left hover:bg-slate-100 dark:hover:bg-stone-700 transition-colors"
                    style={{ borderLeftColor: c.hex }} title={`Ver movimientos de ${c.nombre}`}>
                    <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">{c.nombre}{c.fija ? <span className="ml-1 text-[9px] font-semibold text-slate-400">fijo</span> : null}</span>
                      <span className="block text-[10px] text-slate-400 tabular-nums">{((c.total / total) * 100).toFixed(0)} %{c.cobee > 0 ? ` · Cobee ${formatAmount(c.cobee)} €` : ''}</span>
                    </span>
                    <span className="text-right">
                      <span className="block text-xs font-extrabold tabular-nums" style={{ color: c.hex }}>{formatAmount(c.total)} €</span>
                      {c.media !== null && c.media > 0 && <Delta comp={comparar(c.total, c.media)} malo="sube" />}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <ol className="space-y-1.5">
              {top.map((op, i) => {
                const cat = getCategoria(op.category);
                return (
                  <li key={op.id} className="flex items-center gap-2 text-xs">
                    <span className="w-4 text-[10px] font-bold text-slate-400">{i + 1}</span>
                    <span className="w-1.5 h-6 rounded-full shrink-0" style={{ backgroundColor: cat.hex }} />
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold truncate text-slate-700 dark:text-slate-200">{conceptoSinEtiquetas(op.description) || cat.nombre}</span>
                      <span className="block text-[10px] text-slate-400">{fechaCorta(fechaISO(op.date))} · {cat.nombre}</span>
                    </span>
                    <span className="font-bold tabular-nums text-slate-900 dark:text-white">{formatAmount(op.amount)} €</span>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </Tarjeta>
  );
};

export default AnalisisGasto;
