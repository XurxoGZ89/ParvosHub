import React, { useState } from 'react';
import { Repeat, Check, X, TrendingUp, ChevronDown } from 'lucide-react';
import { cuentaLabel } from '../../../config/cuentasPersonales';
import { parseImporte } from '../../../config/personal';
import { Tarjeta, TituloTarjeta } from './ui';

// Recurrentes detectados en el historial. Los pendientes se registran con un
// toque (importe del mes anterior, editable en la misma fila).
const FilaPendiente = ({ rec, formatAmount, onRegistrar, onDescartar }) => {
  const [importe, setImporte] = useState(String(rec.importe.toFixed(2)).replace('.', ','));
  const [estado, setEstado] = useState('idle');
  const registrar = async () => {
    const valor = parseImporte(importe);
    if (!Number.isFinite(valor) || valor <= 0) return;
    setEstado('guardando');
    try { await onRegistrar(rec, valor); setEstado('ok'); } catch (e) { setEstado('error'); }
  };
  return (
    <li className="flex items-center gap-2 py-1.5">
      <span className="flex-1 min-w-0">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
          {rec.concepto}
          {rec.vencido && <span className="ml-1.5 text-[9px] font-bold text-red-500">desde el {rec.dia}</span>}
          {rec.estado === 'falta' && <span className="ml-1.5 text-[9px] font-bold text-amber-600">falta</span>}
        </span>
        <span className="block text-[10px] text-slate-400 truncate">
          día {rec.dia} · {rec.tipo === 'ingreso' ? 'Ingreso' : rec.categoria || 'Gasto'} · {cuentaLabel(rec.cuenta)}
        </span>
      </span>
      <input
        type="text" inputMode="decimal" value={importe} aria-label={`Importe de ${rec.concepto}`}
        onChange={(e) => setImporte(e.target.value.replace(/[^0-9.,]/g, ''))}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); registrar(); } }}
        className="w-16 px-1.5 py-1 text-right text-xs font-bold tabular-nums rounded-md border border-slate-200 dark:border-stone-700 bg-white dark:bg-stone-800"
      />
      <button type="button" onClick={registrar} disabled={estado === 'guardando'}
        className="px-2 py-1 rounded-md bg-purple-600 text-white text-[11px] font-bold hover:bg-purple-700 disabled:opacity-60 shrink-0">
        {estado === 'guardando' ? '…' : 'Registrar'}
      </button>
      <button type="button" onClick={() => onDescartar(rec.clave)} title="No es recurrente: no volver a mostrarlo" aria-label={`Descartar ${rec.concepto}`}
        className="p-1 text-slate-300 hover:text-slate-500 shrink-0"><X className="w-3.5 h-3.5" /></button>
    </li>
  );
};

const Recurrentes = ({ recurrentes, formatAmount, onRegistrar, onDescartar, mesNombre }) => {
  const [verRegistrados, setVerRegistrados] = useState(false);
  const visibles = recurrentes.filter(r => !r.descartado);
  const pendientes = visibles.filter(r => r.estado !== 'registrado');
  const registrados = visibles.filter(r => r.estado === 'registrado');
  const subidas = registrados.filter(r => r.subida > 0);

  return (
    <Tarjeta>
      <TituloTarjeta icon={Repeat} extra={pendientes.length > 0 && (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">{pendientes.length} pendiente{pendientes.length > 1 ? 's' : ''}</span>
      )}>
        Recurrentes · {mesNombre}
      </TituloTarjeta>

      {visibles.length === 0 ? (
        <p className="text-[11px] text-slate-400 leading-relaxed">Cuando un gasto o ingreso se repita cada mes (alquiler, recibos, suscripciones, nómina) aparecerá aquí para registrarlo con un toque.</p>
      ) : (
        <>
          {pendientes.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-stone-800">
              {pendientes.map(r => (
                <FilaPendiente key={r.clave} rec={r} formatAmount={formatAmount} onRegistrar={onRegistrar} onDescartar={onDescartar} />
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600"><Check className="w-4 h-4" /> Todo lo recurrente está registrado</p>
          )}

          {subidas.length > 0 && (
            <div className="mt-2 space-y-1">
              {subidas.map(r => (
                <p key={r.clave} className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-md px-2 py-1">
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                  <span><b>{r.concepto}</b> sube {formatAmount(r.subida)} € ({formatAmount(r.importeMes)} €)</span>
                </p>
              ))}
            </div>
          )}

          {registrados.length > 0 && (
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-stone-800">
              <button type="button" onClick={() => setVerRegistrados(v => !v)} className="w-full flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span>Registrados ({registrados.length})</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${verRegistrados ? 'rotate-180' : ''}`} />
              </button>
              {verRegistrados && (
                <ul className="mt-1.5 space-y-1">
                  {registrados.map(r => (
                    <li key={r.clave} className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="flex items-center gap-1 truncate"><Check className="w-3 h-3 text-emerald-500 shrink-0" />{r.concepto}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="tabular-nums font-semibold">{formatAmount(r.importeMes)} €</span>
                        <button type="button" onClick={() => onDescartar(r.clave)} className="text-slate-300 hover:text-slate-500" title="No es recurrente" aria-label={`Descartar ${r.concepto}`}><X className="w-3 h-3" /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </Tarjeta>
  );
};

export default Recurrentes;
