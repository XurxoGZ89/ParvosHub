import React, { useState } from 'react';
import { Target, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { fechaCorta, fechaISO, hoyISO } from '../../../config/cuentasPersonales';
import { parseImporte, progresoMeta } from '../../../config/personal';

const MODOS = [
  { v: 'hucha', l: 'Hucha total', d: 'Cuenta todo lo que hay en la hucha' },
  { v: 'hucha_desde_inicio', l: 'Desde el inicio', d: 'Cuenta lo que crece la hucha desde la fecha de inicio' },
  { v: 'manual', l: 'Manual', d: 'Escribes tú lo ahorrado' }
];

// Meta conectada a la hucha: avanza sola y dice cuánto falta al mes.
export const MetaWidget = ({ metas, operaciones, cuentasDinero, formatAmount, onEditar, username }) => {
  const activas = (metas || []).filter(m => !m.completada);
  const cabecera = (
    <div className="flex justify-between items-start mb-4">
      <div className="p-2.5 bg-white/20 rounded-xl"><Target className="w-5 h-5" /></div>
      <span className="bg-white/20 text-[10px] font-bold px-2 py-1 rounded-full uppercase tracking-wider">Meta {username}</span>
    </div>
  );
  return (
    <div className="bg-gradient-to-br from-purple-600 to-rose-400 p-5 lg:p-6 rounded-2xl text-white shadow-xl space-y-5">
      {activas.length === 0 ? (
        <div>
          {cabecera}
          <h3 className="text-lg font-bold mb-1">Sin meta activa</h3>
          <p className="text-white/80 text-sm mb-4">Crea una meta y avanzará sola con tu hucha.</p>
          <button type="button" onClick={() => onEditar(null)} className="w-full py-2 bg-white/20 hover:bg-white/30 rounded-xl text-xs font-bold">Crear meta</button>
        </div>
      ) : activas.map((meta, i) => {
        const p = progresoMeta(meta, operaciones, { cuentasDinero });
        return (
          <div key={meta.id}>
            {i === 0 && cabecera}
            <h3 className="text-lg font-bold leading-tight">{meta.nombre}</h3>
            <p className="text-white/80 text-xs mb-3">
              {p.completada ? '¡Conseguida!' : `${p.pct.toFixed(0)} % · faltan ${formatAmount(p.falta)} €`}
              {meta.fecha_objetivo ? ` · para el ${fechaCorta(fechaISO(meta.fecha_objetivo))}` : ''}
            </p>
            <div className="w-full bg-white/20 h-3 rounded-full overflow-hidden p-0.5 mb-1.5">
              <div className="bg-white h-full rounded-full transition-all" style={{ width: `${Math.min(p.pct, 100)}%` }} />
            </div>
            <div className="flex justify-between text-[11px] font-bold mb-3">
              <span className="tabular-nums">{formatAmount(p.actual)} €</span>
              <span className="tabular-nums">{formatAmount(p.objetivo)} €</span>
            </div>
            {!p.completada && p.necesarioMes !== null && (
              <div className={`flex items-start gap-2 rounded-lg px-2.5 py-2 text-[11px] ${p.alDia ? 'bg-white/15' : 'bg-black/15'}`}>
                {p.alDia ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <span>
                  Necesitas <b className="tabular-nums">{formatAmount(p.necesarioMes)} €/mes</b> durante {p.mesesRestantes} {p.mesesRestantes === 1 ? 'mes' : 'meses'}.
                  {' '}Tu hucha crece <b className="tabular-nums">{formatAmount(p.ritmo)} €/mes</b> de media: {p.alDia ? 'vas al día.' : 'vas por detrás.'}
                </span>
              </div>
            )}
            <p className="text-[10px] text-white/70 mt-2">{MODOS.find(m => m.v === p.modo)?.d}</p>
            <button type="button" onClick={() => onEditar(meta)} className="w-full mt-3 py-2 bg-white/20 hover:bg-white/30 rounded-xl text-xs font-bold">Editar meta</button>
          </div>
        );
      })}
    </div>
  );
};

export const MetaEditor = ({ meta, onGuardar, onCerrar }) => {
  const [m, setM] = useState(() => ({
    nombre: `Mi objetivo ${new Date().getFullYear()}`,
    cantidad_objetivo: 2000,
    cantidad_actual: 0,
    fecha_inicio: hoyISO(),
    fecha_objetivo: '',
    categoria: 'Personal',
    notas: '',
    completada: false,
    modo_progreso: 'hucha',
    ...(meta || {}),
    ...(meta ? {
      fecha_inicio: meta.fecha_inicio ? fechaISO(meta.fecha_inicio) : hoyISO(),
      fecha_objetivo: meta.fecha_objetivo ? fechaISO(meta.fecha_objetivo) : '',
      modo_progreso: meta.modo_progreso || 'manual'
    } : {})
  }));
  const [error, setError] = useState('');
  const set = (c) => setM(x => ({ ...x, ...c }));
  const campo = 'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-stone-800 text-sm';
  const lbl = 'text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5';

  const guardar = async (e) => {
    e.preventDefault();
    const objetivo = parseImporte(m.cantidad_objetivo);
    if (!m.nombre.trim() || !(objetivo > 0)) { setError('Pon un nombre y un objetivo mayor que 0.'); return; }
    try {
      await onGuardar({ ...m, cantidad_objetivo: objetivo, cantidad_actual: parseImporte(m.cantidad_actual) || 0, fecha_objetivo: m.fecha_objetivo || null });
    } catch (err) { setError('No se pudo guardar la meta.'); }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm" onClick={onCerrar}>
      <form onSubmit={guardar} onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-stone-900 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-stone-800 max-h-[92vh] overflow-y-auto">
        <div className="p-5 border-b border-slate-100 dark:border-stone-800 flex justify-between items-center">
          <h2 className="text-lg font-bold">{meta?.id ? 'Editar meta' : 'Nueva meta'}</h2>
          <button type="button" onClick={onCerrar} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full" aria-label="Cerrar"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div><label className={lbl}>Nombre</label><input className={campo} value={m.nombre} onChange={(e) => set({ nombre: e.target.value })} required /></div>
          <div><label className={lbl}>Objetivo (€)</label><input className={campo} inputMode="decimal" value={m.cantidad_objetivo} onChange={(e) => set({ cantidad_objetivo: e.target.value })} required /></div>
          <div>
            <label className={lbl}>Cómo se mide el progreso</label>
            <div className="grid grid-cols-3 gap-1.5">
              {MODOS.map(o => (
                <button key={o.v} type="button" onClick={() => set({ modo_progreso: o.v })}
                  className={`py-2 rounded-lg text-[11px] font-bold ${m.modo_progreso === o.v ? 'bg-purple-600 text-white' : 'bg-slate-100 dark:bg-stone-800 text-slate-600 dark:text-slate-300'}`}>{o.l}</button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">{MODOS.find(o => o.v === m.modo_progreso)?.d}</p>
          </div>
          {m.modo_progreso === 'manual' && (
            <div><label className={lbl}>Ahorrado hasta ahora (€)</label><input className={campo} inputMode="decimal" value={m.cantidad_actual} onChange={(e) => set({ cantidad_actual: e.target.value })} /></div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Inicio</label><input type="date" className={campo} value={m.fecha_inicio} onChange={(e) => set({ fecha_inicio: e.target.value })} required /></div>
            <div><label className={lbl}>Fecha objetivo</label><input type="date" className={campo} value={m.fecha_objetivo || ''} onChange={(e) => set({ fecha_objetivo: e.target.value })} /></div>
          </div>
          <div><label className={lbl}>Notas</label><textarea className={campo} rows={2} value={m.notas || ''} onChange={(e) => set({ notas: e.target.value })} /></div>
          {meta?.id && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!m.completada} onChange={(e) => set({ completada: e.target.checked })} /> Marcar como completada</label>
          )}
          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={onCerrar} className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-stone-800 text-sm font-semibold">Cancelar</button>
            <button type="submit" className="flex-[2] py-2.5 rounded-xl bg-purple-600 text-white text-sm font-bold">Guardar</button>
          </div>
        </div>
      </form>
    </div>
  );
};
