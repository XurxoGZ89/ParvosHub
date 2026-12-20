import React, { useState } from 'react';
import { ClipboardCheck, ChevronDown, CheckCircle2, Copy, Tag, Wand2, Scale, Repeat } from 'lucide-react';
import { CATEGORIAS } from '../../../config/categorias';
import { CATEGORIAS_COBEE, cuentaLabel, fechaCorta, fechaISO } from '../../../config/cuentasPersonales';
import { conceptoSinEtiquetas, parseImporte } from '../../../config/personal';
import { Tarjeta, TituloTarjeta } from './ui';

// Revisión del mes, por lotes: todo lo que no se pudo deducir al meter los
// datos se corrige aquí de una vez, en la misma lista y sin ventanas.

const Seccion = ({ icon: Icon, titulo, cuenta, abierta, onToggle, children, tono = 'amber' }) => {
  const colores = {
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
    slate: 'bg-slate-100 text-slate-600 dark:bg-stone-800 dark:text-slate-300'
  };
  return (
    <div className="border-t border-slate-100 dark:border-stone-800 first:border-t-0">
      <button type="button" onClick={onToggle} className="w-full flex items-center gap-2 py-2 text-left">
        <Icon className="w-4 h-4 text-slate-400 shrink-0" />
        <span className="flex-1 text-xs font-semibold text-slate-700 dark:text-slate-200">{titulo}</span>
        {cuenta !== undefined && <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${colores[tono]}`}>{cuenta}</span>}
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${abierta ? 'rotate-180' : ''}`} />
      </button>
      {abierta && <div className="pb-3">{children}</div>}
    </div>
  );
};

const SelectorCategoria = ({ op, onCambiar }) => {
  const permitidas = CATEGORIAS_COBEE[op.account_name];
  return (
    <select
      value={CATEGORIAS.some(c => c.nombre === op.category) ? op.category : ''}
      onChange={(e) => e.target.value && onCambiar(e.target.value)}
      className="text-[11px] font-semibold px-1.5 py-1 rounded-md border border-slate-200 dark:border-stone-700 bg-white dark:bg-stone-800 max-w-[120px]"
      aria-label={`Categoría de ${op.description || 'movimiento'}`}
    >
      <option value="">Elegir…</option>
      {CATEGORIAS.filter(c => !permitidas || permitidas.includes(c.nombre)).map(c => <option key={c.nombre} value={c.nombre}>{c.nombre}</option>)}
    </select>
  );
};

const RevisionMes = ({
  mesNombre, revisado, onMarcar,
  sinCat, duplicados, sugerencias, recurrentesSinRegistrar,
  cuentasDinero, saldos, onAjuste,
  onRecategorizar, onIgnorarDuplicado, onEliminar, onVerRecurrentes,
  formatAmount
}) => {
  const [abierta, setAbierta] = useState(null);
  const [cuentaCuadrar, setCuentaCuadrar] = useState(cuentasDinero[0]);
  const [saldoReal, setSaldoReal] = useState('');
  const [resultadoCuadre, setResultadoCuadre] = useState(null);
  const [confirmarBorrado, setConfirmarBorrado] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const toggle = (k) => setAbierta(a => (a === k ? null : k));

  const avisos = sinCat.length + duplicados.length + recurrentesSinRegistrar;

  const cuadrar = async () => {
    const real = parseImporte(saldoReal);
    if (!Number.isFinite(real)) return;
    const dif = Math.round((real - (saldos[cuentaCuadrar] || 0)) * 100) / 100;
    if (Math.abs(dif) < 0.005) { setResultadoCuadre({ ok: true, texto: `✓ ${cuentaCuadrar} cuadra con el banco` }); return; }
    setOcupado(true);
    try {
      await onAjuste(cuentaCuadrar, dif);
      setResultadoCuadre({ ok: true, texto: `Ajuste de ${dif > 0 ? '+' : ''}${formatAmount(dif)} € creado en ${cuentaCuadrar}` });
      setSaldoReal('');
    } catch (e) {
      setResultadoCuadre({ ok: false, texto: 'No se pudo crear el ajuste' });
    } finally { setOcupado(false); }
  };

  const aplicarSugerencias = async (lista) => {
    setOcupado(true);
    try { await onRecategorizar(lista.map(s => ({ id: s.op.id, category: s.categoria }))); } finally { setOcupado(false); }
  };

  const porCategoria = sugerencias.reduce((acc, s) => { acc[s.categoria] = (acc[s.categoria] || 0) + 1; return acc; }, {});

  return (
    <Tarjeta>
      <TituloTarjeta icon={ClipboardCheck} extra={revisado
        ? <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600"><CheckCircle2 className="w-3.5 h-3.5" />Revisado</span>
        : avisos > 0 ? <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">{avisos} aviso{avisos > 1 ? 's' : ''}</span>
          : <span className="text-[10px] font-bold text-emerald-600">Todo en orden</span>}>
        Revisión · {mesNombre}
      </TituloTarjeta>

      <div>
        <Seccion icon={Tag} titulo="Sin categoría o en Extra" cuenta={sinCat.length} tono={sinCat.length ? 'amber' : 'slate'} abierta={abierta === 'cat'} onToggle={() => toggle('cat')}>
          {sinCat.length === 0 ? <p className="text-[11px] text-slate-400">Nada pendiente.</p> : (
            <ul className="space-y-1.5">
              {sinCat.map(op => (
                <li key={op.id} className="flex items-center gap-2 text-[11px]">
                  <span className="flex-1 min-w-0 truncate text-slate-600 dark:text-slate-300">
                    <b className="tabular-nums">{formatAmount(op.amount)} €</b> · {conceptoSinEtiquetas(op.description) || 'Sin concepto'} <span className="text-slate-400">({fechaCorta(fechaISO(op.date))})</span>
                  </span>
                  <SelectorCategoria op={op} onCambiar={(category) => onRecategorizar([{ id: op.id, category }])} />
                </li>
              ))}
            </ul>
          )}
        </Seccion>

        <Seccion icon={Copy} titulo="Posibles duplicados" cuenta={duplicados.length} tono={duplicados.length ? 'amber' : 'slate'} abierta={abierta === 'dup'} onToggle={() => toggle('dup')}>
          {duplicados.length === 0 ? <p className="text-[11px] text-slate-400">No hay movimientos repetidos.</p> : (
            <ul className="space-y-2">
              {duplicados.map(({ clave, a, b }) => (
                <li key={clave} className="rounded-lg bg-slate-50 dark:bg-stone-800 p-2 text-[11px]">
                  <p className="text-slate-600 dark:text-slate-300">
                    <b className="tabular-nums">{formatAmount(a.amount)} €</b> · {conceptoSinEtiquetas(a.description) || 'Sin concepto'} · {cuentaLabel(a.account_name)}
                  </p>
                  <p className="text-slate-400">{fechaCorta(fechaISO(a.date))} y {fechaCorta(fechaISO(b.date))}</p>
                  <div className="flex gap-2 mt-1.5">
                    {confirmarBorrado === clave ? (
                      <button type="button" disabled={ocupado} onClick={async () => { setOcupado(true); try { await onEliminar(b.id); } finally { setOcupado(false); setConfirmarBorrado(null); } }}
                        className="px-2 py-1 rounded-md bg-red-600 text-white font-bold">Sí, borrar el del {fechaCorta(fechaISO(b.date))}</button>
                    ) : (
                      <button type="button" onClick={() => setConfirmarBorrado(clave)} className="px-2 py-1 rounded-md bg-white dark:bg-stone-900 border border-red-200 text-red-600 font-bold">Borrar uno</button>
                    )}
                    <button type="button" onClick={() => onIgnorarDuplicado(clave)} className="px-2 py-1 rounded-md bg-white dark:bg-stone-900 border border-slate-200 dark:border-stone-700 text-slate-600 dark:text-slate-300 font-semibold">No es duplicado</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Seccion>

        <Seccion icon={Repeat} titulo="Recurrentes sin registrar" cuenta={recurrentesSinRegistrar} tono={recurrentesSinRegistrar ? 'amber' : 'slate'} abierta={abierta === 'rec'} onToggle={() => toggle('rec')}>
          <p className="text-[11px] text-slate-500">
            {recurrentesSinRegistrar ? 'Hay recurrentes que ya deberían estar registrados. ' : 'Todo lo recurrente está al día. '}
            {onVerRecurrentes && <button type="button" onClick={onVerRecurrentes} className="font-bold text-purple-600 underline">Ver recurrentes</button>}
          </p>
        </Seccion>

        <Seccion icon={Scale} titulo="Cuadrar con el banco" abierta={abierta === 'banco'} onToggle={() => toggle('banco')}>
          <div className="space-y-2">
            {cuentasDinero.length > 1 && (
              <div className="flex gap-1.5">
                {cuentasDinero.map(c => (
                  <button key={c} type="button" onClick={() => setCuentaCuadrar(c)}
                    className={`flex-1 py-1 rounded-md text-[11px] font-bold ${cuentaCuadrar === c ? 'bg-purple-600 text-white' : 'bg-slate-100 dark:bg-stone-800 text-slate-600 dark:text-slate-300'}`}>{c}</button>
                ))}
              </div>
            )}
            <p className="text-[11px] text-slate-500">En la app: <b className="tabular-nums">{formatAmount(saldos[cuentaCuadrar] || 0)} €</b> en {cuentaCuadrar}. Escribe el saldo que ves en el banco:</p>
            <div className="flex gap-1.5">
              <input type="text" inputMode="decimal" value={saldoReal} placeholder="Saldo real"
                onChange={(e) => { setSaldoReal(e.target.value.replace(/[^0-9.,-]/g, '')); setResultadoCuadre(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); cuadrar(); } }}
                className="flex-1 min-w-0 px-2 py-1.5 rounded-md border border-slate-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs font-bold tabular-nums" />
              <button type="button" onClick={cuadrar} disabled={ocupado || !saldoReal} className="px-3 py-1.5 rounded-md bg-purple-600 text-white text-[11px] font-bold disabled:opacity-50">Cuadrar</button>
            </div>
            {resultadoCuadre && <p className={`text-[11px] font-semibold ${resultadoCuadre.ok ? 'text-emerald-600' : 'text-red-600'}`}>{resultadoCuadre.texto}</p>}
            <p className="text-[10px] text-slate-400">Si no coincide se crea un «Ajuste saldo banco» por la diferencia. No cuenta como gasto ni ingreso.</p>
          </div>
        </Seccion>

        {sugerencias.length > 0 && (
          <Seccion icon={Wand2} titulo="Mejorar categorías antiguas" cuenta={sugerencias.length} tono="sky" abierta={abierta === 'sug'} onToggle={() => toggle('sug')}>
            <p className="text-[11px] text-slate-500 mb-2">
              Por el concepto, estos movimientos encajan mejor en las categorías nuevas: {Object.entries(porCategoria).map(([c, n]) => `${n} en ${c}`).join(', ')}.
            </p>
            <ul className="space-y-1 max-h-48 overflow-y-auto pr-1 mb-2">
              {sugerencias.map(s => (
                <li key={s.op.id} className="flex items-center gap-2 text-[11px]">
                  <span className="flex-1 min-w-0 truncate text-slate-600 dark:text-slate-300">{conceptoSinEtiquetas(s.op.description)} <span className="text-slate-400">({fechaCorta(fechaISO(s.op.date))})</span></span>
                  <span className="text-slate-400 shrink-0">{s.op.category || '—'} →</span>
                  <button type="button" disabled={ocupado} onClick={() => aplicarSugerencias([s])} className="font-bold text-sky-700 dark:text-sky-300 shrink-0 hover:underline">{s.categoria}</button>
                </li>
              ))}
            </ul>
            <button type="button" disabled={ocupado} onClick={() => aplicarSugerencias(sugerencias)}
              className="w-full py-1.5 rounded-md bg-sky-600 text-white text-[11px] font-bold disabled:opacity-60">Aplicar las {sugerencias.length}</button>
          </Seccion>
        )}
      </div>

      <button type="button" onClick={() => onMarcar(!revisado)}
        className={`w-full mt-3 py-2 rounded-lg text-xs font-bold transition-colors ${revisado
          ? 'bg-slate-100 dark:bg-stone-800 text-slate-500 hover:bg-slate-200'
          : 'bg-emerald-600 text-white hover:bg-emerald-700'}`}>
        {revisado ? 'Desmarcar como revisado' : `Marcar ${mesNombre} como revisado`}
      </button>
    </Tarjeta>
  );
};

export default RevisionMes;
