import React, { useMemo } from 'react';
import { CalendarClock, Grid3x3, Layers } from 'lucide-react';
import { CATEGORIAS } from '../../../config/categorias';
import { comparar, resumenMes } from '../../../config/personal';
import { Delta } from './ui';

// Resumen anual: comparación con el año anterior (mismo periodo), fijos frente
// a variables mes a mes y mapa de calor de categorías por meses.
const ResumenAnualExtra = ({ operaciones, anio, cuentasDinero, money, mesCorto }) => {
  const datos = useMemo(() => {
    const hoy = new Date();
    const mesesAnio = Array.from({ length: 12 }, (_, m) => resumenMes(operaciones, anio, m, { cuentasDinero }));
    const mesesPrev = Array.from({ length: 12 }, (_, m) => resumenMes(operaciones, anio - 1, m, { cuentasDinero }));
    // Mismo periodo: si es el año en curso, solo hasta el mes actual
    const hasta = anio === hoy.getFullYear() ? hoy.getMonth() : 11;
    const suma = (arr, k) => arr.slice(0, hasta + 1).reduce((s, x) => s + x[k], 0);
    const claves = ['ingresos', 'gastos', 'capacidad', 'fijos', 'variables'];
    const actual = Object.fromEntries(claves.map(k => [k, suma(mesesAnio, k)]));
    const previo = Object.fromEntries(claves.map(k => [k, suma(mesesPrev, k)]));
    const hayPrevio = mesesPrev.some(x => x.movimientos > 0);
    const cats = CATEGORIAS.filter(c => mesesAnio.some(x => x.porCategoria[c.nombre].total > 0));
    const maxFV = Math.max(1, ...mesesAnio.map(x => x.fijos + x.variables));
    return { mesesAnio, actual, previo, hayPrevio, hasta, cats, maxFV };
  }, [operaciones, anio, cuentasDinero]);

  const { mesesAnio, actual, previo, hayPrevio, hasta, cats, maxFV } = datos;
  const caja = 'bg-white dark:bg-stone-900 rounded-2xl p-4 lg:p-6 border border-slate-200 dark:border-stone-800 shadow-sm';
  const titulo = 'text-sm lg:text-base font-bold flex items-center gap-2 mb-4';

  return (
    <div className="p-4 lg:p-0 space-y-4 lg:space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
        {/* Comparación con el año anterior */}
        <div className={caja}>
          <h2 className={titulo}><CalendarClock className="w-4 h-4 text-purple-500" />{anio} vs {anio - 1}</h2>
          {!hayPrevio ? (
            <p className="text-sm text-slate-400 py-6 text-center">No hay datos de {anio - 1} para comparar.</p>
          ) : (
            <>
              <p className="text-[11px] text-slate-400 -mt-2 mb-3">Enero – {mesCorto(hasta)} de cada año</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="text-left font-bold pb-2" />
                    <th className="text-right font-bold pb-2">{anio - 1}</th>
                    <th className="text-right font-bold pb-2">{anio}</th>
                    <th className="text-right font-bold pb-2 w-16">Δ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-stone-800">
                  {[
                    ['Ingresos', 'ingresos', 'baja'],
                    ['Gastos', 'gastos', 'sube'],
                    ['· fijos', 'fijos', 'sube'],
                    ['· variables', 'variables', 'sube'],
                    ['Capacidad de ahorro', 'capacidad', 'baja']
                  ].map(([l, k, malo]) => (
                    <tr key={k}>
                      <td className={`py-1.5 ${l.startsWith('·') ? 'pl-3 text-slate-500 text-xs' : 'font-semibold'}`}>{l.replace('· ', '')}</td>
                      <td className="py-1.5 text-right tabular-nums text-slate-500">{money(previo[k])} €</td>
                      <td className="py-1.5 text-right tabular-nums font-bold">{money(actual[k])} €</td>
                      <td className="py-1.5 text-right"><Delta comp={comparar(actual[k], previo[k])} malo={malo} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>

        {/* Fijos vs variables por mes */}
        <div className={caja}>
          <h2 className={titulo}><Layers className="w-4 h-4 text-purple-500" />Fijos y variables por mes</h2>
          <div className="flex items-end gap-1.5 h-40">
            {mesesAnio.map((x, m) => {
              const hF = (x.fijos / maxFV) * 100;
              const hV = (x.variables / maxFV) * 100;
              return (
                <div key={m} className="flex-1 h-full flex flex-col justify-end items-stretch" title={`${mesCorto(m)}: fijos ${money(x.fijos)} € · variables ${money(x.variables)} €`}>
                  <div className="rounded-t-sm bg-purple-400" style={{ height: `${hV}%` }} />
                  <div className="bg-slate-500" style={{ height: `${hF}%` }} />
                </div>
              );
            })}
          </div>
          <div className="flex gap-1.5 mt-1">
            {mesesAnio.map((_, m) => <span key={m} className="flex-1 text-center text-[9px] text-slate-400 capitalize">{mesCorto(m).slice(0, 1)}</span>)}
          </div>
          <div className="flex items-center gap-4 mt-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-slate-500" />Fijos (alquiler, recibos, suscripciones)</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-purple-400" />Variables</span>
          </div>
        </div>
      </div>

      {/* Mapa de calor categorías × meses */}
      {cats.length > 0 && (
        <div className={caja}>
          <h2 className={titulo}><Grid3x3 className="w-4 h-4 text-purple-500" />Mapa de gasto por categoría</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-separate" style={{ borderSpacing: 3 }}>
              <thead>
                <tr>
                  <th className="text-left font-bold text-slate-400 uppercase tracking-wider text-[9px] pr-2" />
                  {mesesAnio.map((_, m) => <th key={m} className="font-bold text-slate-400 uppercase text-[9px] capitalize">{mesCorto(m)}</th>)}
                  <th className="font-bold text-slate-400 uppercase text-[9px] pl-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {cats.map(c => {
                  const valores = mesesAnio.map(x => x.porCategoria[c.nombre].total);
                  const max = Math.max(...valores, 1);
                  const total = valores.reduce((s, v) => s + v, 0);
                  return (
                    <tr key={c.nombre}>
                      <td className="font-semibold text-slate-600 dark:text-slate-300 pr-2 whitespace-nowrap">{c.nombre}</td>
                      {valores.map((v, m) => (
                        <td key={m} className="rounded-md text-center tabular-nums h-8 min-w-[44px]" title={`${c.nombre} · ${mesCorto(m)}: ${money(v)} €`}
                          style={{ backgroundColor: v > 0 ? `${c.hex}${Math.round(25 + (v / max) * 200).toString(16).padStart(2, '0')}` : 'transparent', color: v / max > 0.6 ? '#fff' : undefined }}>
                          {v > 0 ? money(Math.round(v)) : <span className="text-slate-300 dark:text-stone-700">·</span>}
                        </td>
                      ))}
                      <td className="pl-2 text-right font-bold tabular-nums whitespace-nowrap">{money(total)} €</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-slate-400 mt-2">Más intenso = mes con más gasto en esa categoría.</p>
        </div>
      )}
    </div>
  );
};

export default ResumenAnualExtra;
