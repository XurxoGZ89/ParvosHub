import React, { useEffect, useRef, useState } from 'react';
import ConceptoInput from './ConceptoInput';
import { CATEGORIAS, CATEGORIA_POR_DEFECTO } from '../../../config/categorias';
import {
  COBEE_TRANSPORTE,
  CUENTAS_COBEE,
  CATEGORIAS_COBEE,
  esCobee,
  cuentaLabel,
  fechaISO,
  hoyISO,
  periodoCobee,
  resumenCobeePeriodo,
  fechaCorta
} from '../../../config/cuentasPersonales';
import { claveConcepto, parseImporte, tipoEsToEn } from '../../../config/personal';

// Formulario único de alta/edición de movimientos personales (escritorio y móvil).
// Pensado para meter datos con el mínimo de pasos:
// - Concepto con autocompletado: rellena categoría, cuenta y tipo.
// - Fecha de hoy y la última cuenta usada por defecto.
// - Importe con teclado decimal; acepta coma.
// - Enter guarda. Si parece un duplicado, se guarda igual y se ofrece deshacer.

const TIPOS = [
  { v: 'gasto', l: 'Gasto' },
  { v: 'ingreso', l: 'Ingreso' },
  { v: 'hucha', l: 'Ahorro' },
  { v: 'retirada-hucha', l: 'Traspaso' }
];

const claveUltimaCuenta = (u) => `parvos:ultimaCuenta:${u || 'anon'}`;
const leerUltimaCuenta = (u) => { try { return localStorage.getItem(claveUltimaCuenta(u)); } catch (e) { return null; } };
const guardarUltimaCuenta = (u, c) => { try { localStorage.setItem(claveUltimaCuenta(u), c); } catch (e) { /* sin almacenamiento */ } };

const ayerISO = () => { const d = new Date(); d.setDate(d.getDate() - 1); return fechaISO(d); };

// Traspaso guardado como «Traspaso X a Y - concepto» (con o sin «desde»)
const parsearTraspaso = (desc) => {
  const m = String(desc || '').match(/^Traspaso (?:desde )?(.+?) a (.+?)(?: - (.*))?$/);
  return m ? { origen: m[1], destino: m[2], concepto: m[3] || '' } : null;
};

const desdeOperacion = (op, cuentasDinero) => {
  const tipo = op.type;
  const base = {
    fecha: op.date ? fechaISO(op.date) : hoyISO(),
    tipo,
    cantidad: op.amount !== undefined && op.amount !== '' ? String(Math.abs(parseFloat(op.amount))).replace('.', ',') : '',
    descripcion: op.description || '',
    categoria: op.category || CATEGORIA_POR_DEFECTO,
    cuenta: op.account_name === 'Ahorro' ? cuentasDinero[0] : (op.account_name || cuentasDinero[0]),
    cuentaOrigen: 'Ahorro',
    cuentaDestino: op.account_name || cuentasDinero[0]
  };
  if (tipo === 'retirada-hucha') {
    const t = parsearTraspaso(op.description);
    if (t) Object.assign(base, { cuentaOrigen: t.origen, cuentaDestino: t.destino, descripcion: t.concepto });
  }
  return base;
};

const FormularioOperacion = ({
  variante = 'claro',          // 'oscuro' = tarjeta morada del escritorio
  operacion = null,            // para editar (con id) o repetir (sin id)
  operaciones,
  historial,
  cuentasDinero,
  conCobee,
  diaCarga,
  transporteSegunUso = false,  // Cobee Transporte: la carga se crea sola con cada gasto
  username,
  formatAmount,
  onGuardar,                   // async (payload, { id }) => devuelve la operación creada o null
  onDeshacer,                  // async (id) => borra la operación recién creada
  onCancelar,
  onGuardado,                  // ({ creada, duplicado, editada }) tras guardar
  textoBoton,
  focoConcepto = false,
  claveFoco = 0                // cambia para volver a enfocar (p. ej. al repetir)
}) => {
  const cuentaInicial = () => {
    const ultima = leerUltimaCuenta(username);
    const validas = [...cuentasDinero, ...(conCobee ? CUENTAS_COBEE : [])];
    return validas.includes(ultima) ? ultima : cuentasDinero[0];
  };
  const vacio = () => ({
    fecha: hoyISO(), tipo: 'gasto', cantidad: '', descripcion: '', categoria: CATEGORIA_POR_DEFECTO,
    cuenta: cuentaInicial(), cuentaOrigen: 'Ahorro', cuentaDestino: cuentasDinero[0]
  });

  const [form, setForm] = useState(() => (operacion ? desdeOperacion(operacion, cuentasDinero) : vacio()));
  const [importeSugerido, setImporteSugerido] = useState(null);
  const [tocado, setTocado] = useState({ categoria: !!operacion, cuenta: !!operacion });
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState(null); // { texto, id }
  const [guardando, setGuardando] = useState(false);
  const refConcepto = useRef(null);
  const refImporte = useRef(null);
  const editando = !!operacion?.id;
  // Ahorros y traspasos tienen dos filas (salida y entrada): al editar una se
  // conservan su cuenta y su signo, y solo cambian fecha, importe y concepto.
  const parEdit = editando && ['hucha', 'retirada-hucha'].includes(operacion.type);

  // Al repetir/editar otro movimiento, recargar el formulario
  useEffect(() => {
    if (operacion) {
      setForm(desdeOperacion(operacion, cuentasDinero));
      setTocado({ categoria: true, cuenta: true });
      setError('');
      setAviso(null);
      setTimeout(() => refImporte.current?.focus(), 50);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operacion, claveFoco]);

  useEffect(() => {
    if (focoConcepto && !operacion) setTimeout(() => refConcepto.current?.focus(), 50);
  }, [focoConcepto, operacion]);

  const set = (cambios) => { setError(''); setForm(f => ({ ...f, ...cambios })); };
  const cuentasTipo = form.tipo === 'hucha' ? cuentasDinero : [...cuentasDinero, ...(conCobee ? CUENTAS_COBEE : [])];
  const categoriasVisibles = CATEGORIAS.filter(c => !esCobee(form.cuenta) || CATEGORIAS_COBEE[form.cuenta].includes(c.nombre));

  const elegirCuenta = (cuenta) => {
    const permitidas = CATEGORIAS_COBEE[cuenta];
    setTocado(t => ({ ...t, cuenta: true }));
    set({ cuenta, categoria: permitidas && !permitidas.includes(form.categoria) ? permitidas[0] : form.categoria });
  };

  const aplicarSugerencia = (s, { soloSiNoTocado = false } = {}) => {
    const cambios = {};
    if (!soloSiNoTocado) cambios.descripcion = s.concepto;
    if (['gasto', 'ingreso'].includes(s.tipo) && ['gasto', 'ingreso'].includes(form.tipo)) cambios.tipo = s.tipo;
    const cuentaOk = [...cuentasDinero, ...(conCobee ? CUENTAS_COBEE : [])].includes(s.cuenta);
    const cuenta = cuentaOk && (!soloSiNoTocado || !tocado.cuenta) ? s.cuenta : form.cuenta;
    cambios.cuenta = cuenta;
    if ((cambios.tipo || form.tipo) === 'gasto' && s.categoria && (!soloSiNoTocado || !tocado.categoria)) {
      const permitidas = CATEGORIAS_COBEE[cuenta];
      if (!permitidas || permitidas.includes(s.categoria)) cambios.categoria = s.categoria;
    }
    set(cambios);
    setImporteSugerido(s.importe);
    if (!soloSiNoTocado) setTimeout(() => refImporte.current?.focus(), 0);
  };

  // Si escribes un concepto conocido sin elegir la sugerencia, también se rellena
  const alSalirConcepto = () => {
    const clave = claveConcepto(form.descripcion);
    if (!clave) return;
    const exacta = (historial || []).find(h => h.clave === `${form.tipo}|${clave}`) || (historial || []).find(h => h.clave.endsWith(`|${clave}`));
    if (exacta) aplicarSugerencia(exacta, { soloSiNoTocado: true });
  };

  const sinLimite = transporteSegunUso && form.cuenta === COBEE_TRANSPORTE;
  const saldoCobee = esCobee(form.cuenta)
    ? resumenCobeePeriodo(operaciones, form.cuenta, form.fecha, diaCarga).saldo
      + (editando && operacion.account_name === form.cuenta && operacion.type === 'gasto' ? parseFloat(operacion.amount || 0) : 0)
    : 0;

  const buscarDuplicado = (cantidad) => {
    if (!['gasto', 'ingreso'].includes(form.tipo)) return null;
    const clave = claveConcepto(form.descripcion);
    const t = new Date(form.fecha).getTime();
    return (operaciones || []).find(op =>
      op.type === form.tipo && op.account_name === form.cuenta &&
      Math.abs(parseFloat(op.amount) - cantidad) < 0.005 &&
      Math.abs(new Date(fechaISO(op.date)).getTime() - t) <= 2 * 86400000 &&
      (!clave || claveConcepto(op.description) === clave)
    );
  };

  const enviar = async (e) => {
    e.preventDefault();
    if (guardando) return;
    const cantidad = parseImporte(form.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) { setError('Escribe un importe válido.'); refImporte.current?.focus(); return; }
    if (form.tipo === 'hucha' && esCobee(form.cuenta)) { setError('El saldo Cobee no se puede pasar a la hucha.'); return; }
    if (form.tipo === 'gasto' && esCobee(form.cuenta)) {
      if (!sinLimite && cantidad > saldoCobee + 0.005) { setError(`Saldo Cobee insuficiente (${formatAmount(saldoCobee)} €). Registra la diferencia con ${cuentasDinero[0]}.`); return; }
      if (!CATEGORIAS_COBEE[form.cuenta].includes(form.categoria)) { setError(`Categoría no permitida para ${cuentaLabel(form.cuenta)}.`); return; }
    }
    if (form.tipo === 'retirada-hucha' && form.cuentaOrigen === form.cuentaDestino) { setError('Origen y destino no pueden ser la misma cuenta.'); return; }

    const traspasoOriginal = parEdit && operacion.type === 'retirada-hucha' ? parsearTraspaso(operacion.description) : null;
    const payload = parEdit
      ? {
          type: tipoEsToEn(operacion.type), date: form.fecha, category: '', account_name: operacion.account_name,
          amount: (parseFloat(operacion.amount) < 0 ? -1 : 1) * cantidad,
          description: traspasoOriginal
            ? `Traspaso ${traspasoOriginal.origen} a ${traspasoOriginal.destino}${form.descripcion ? ' - ' + form.descripcion : ''}`
            : (form.descripcion.trim() || 'Ahorro')
        }
      : form.tipo === 'retirada-hucha'
      ? {
          type: 'savings_withdrawal', date: form.fecha, amount: cantidad, category: '', account_name: form.cuentaDestino,
          description: `Traspaso ${form.cuentaOrigen} a ${form.cuentaDestino}${form.descripcion ? ' - ' + form.descripcion : ''}`
        }
      : {
          type: tipoEsToEn(form.tipo), date: form.fecha, amount: cantidad, account_name: form.cuenta,
          description: form.descripcion.trim(), category: form.tipo === 'gasto' ? form.categoria : ''
        };

    const duplicado = !editando ? buscarDuplicado(cantidad) : null;
    setGuardando(true);
    try {
      const creada = await onGuardar(payload, { id: operacion?.id });
      if (form.tipo !== 'retirada-hucha') guardarUltimaCuenta(username, form.cuenta);
      onGuardado?.({ creada, duplicado, editada: editando });
      if (!editando) {
        setForm({ ...vacio(), cuenta: form.tipo === 'retirada-hucha' || form.tipo === 'hucha' ? cuentaInicial() : form.cuenta });
        setTocado({ categoria: false, cuenta: false });
        setImporteSugerido(null);
        setAviso(duplicado && creada?.id
          ? { id: creada.id, texto: `Guardado. Parece igual a otro del ${fechaCorta(fechaISO(duplicado.date))}.` }
          : { texto: '✓ Guardado' });
        setTimeout(() => setAviso(a => (a && !a.id ? null : a)), 2500);
        if (variante === 'oscuro') setTimeout(() => refConcepto.current?.focus(), 0);
      }
    } catch (err) {
      setError('No se pudo guardar. Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  // Estilos por variante
  const oscuro = variante === 'oscuro';
  const lbl = oscuro ? 'text-[10px] font-bold uppercase tracking-wider opacity-90 block mb-1.5' : 'text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 block';
  const campo = oscuro
    ? 'w-full px-3 py-2 rounded-lg bg-white/20 border border-white/30 text-white text-sm placeholder-white/60 focus:ring-2 focus:ring-white/50 focus:border-white/50'
    : 'w-full h-12 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm';
  const chip = (activo, cobee = false) => oscuro
    ? `py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all ${activo ? 'bg-white text-purple-600 shadow-md' : 'bg-white/20 border border-white/30 text-white hover:bg-white/30'}`
    : `py-2.5 px-2 rounded-xl text-xs font-semibold transition-all ${activo ? 'bg-purple-600 text-white' : cobee ? 'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`;
  const chipCat = (activo) => oscuro
    ? `py-1.5 px-1 rounded-md text-[10px] font-semibold truncate transition-all ${activo ? 'bg-white text-purple-600 shadow' : 'bg-white/15 text-white hover:bg-white/25'}`
    : `py-2 px-1 rounded-lg text-[11px] font-semibold truncate ${activo ? 'bg-purple-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`;

  const cuentasTraspasoOrigen = ['Ahorro', ...cuentasDinero];
  const placeholderImporte = importeSugerido ? `~${formatAmount(importeSugerido)}` : '0,00';

  return (
    <form onSubmit={enviar} className={oscuro ? 'space-y-3' : 'space-y-4 pb-2'}>
      {parEdit ? (
        <p className={oscuro ? 'text-[11px] bg-white/15 rounded-lg px-3 py-2' : 'text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-800 rounded-lg px-3 py-2'}>
          {operacion.type === 'hucha' ? 'Ahorro' : 'Traspaso'} en {cuentaLabel(operacion.account_name) === 'Ahorro' ? 'la hucha' : cuentaLabel(operacion.account_name)}: puedes cambiar fecha, importe y concepto. Recuerda cambiar también su otra mitad.
        </p>
      ) : (
      <div className="grid grid-cols-4 gap-1.5">
        {TIPOS.map(t => (
          <button key={t.v} type="button" className={chip(form.tipo === t.v)}
            onClick={() => set({ tipo: t.v, cuenta: (t.v === 'hucha' || t.v === 'retirada-hucha') && esCobee(form.cuenta) ? cuentasDinero[0] : form.cuenta })}>
            {t.l}
          </button>
        ))}
      </div>
      )}

      <div>
        <label className={lbl} htmlFor={`concepto-${variante}`}>Concepto</label>
        <ConceptoInput
          id={`concepto-${variante}`}
          inputRef={refConcepto}
          value={form.descripcion}
          onChange={(v) => set({ descripcion: v })}
          historial={form.tipo === 'gasto' || form.tipo === 'ingreso' ? historial : []}
          onElegir={(s) => aplicarSugerencia(s)}
          formatAmount={formatAmount}
          className={campo}
          oscuro={oscuro}
          placeholder={form.tipo === 'retirada-hucha' ? 'Opcional' : 'Ej. Mercadona  ·  #etiqueta opcional'}
        />
      </div>

      <div>
        <div>
          <label className={lbl} htmlFor={`importe-${variante}`}>Importe</label>
          <div className="relative">
            <input
              id={`importe-${variante}`}
              ref={refImporte}
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              value={form.cantidad}
              onFocus={alSalirConcepto}
              onChange={(e) => set({ cantidad: e.target.value.replace(/[^0-9.,]/g, '') })}
              className={`${campo} pr-8 font-bold`}
              placeholder={placeholderImporte}
              required
            />
            <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold ${oscuro ? 'text-white/70' : 'text-slate-400'}`}>€</span>
          </div>
        </div>
      </div>

      {form.tipo === 'gasto' && (
        <div>
          <label className={lbl}>Categoría</label>
          <div className={`grid ${oscuro ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-4'} gap-1.5`}>
            {categoriasVisibles.map(c => (
              <button key={c.nombre} type="button" className={chipCat(form.categoria === c.nombre)}
                onClick={() => { setTocado(t => ({ ...t, categoria: true })); set({ categoria: c.nombre }); }}>
                {c.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      {parEdit ? null : form.tipo === 'retirada-hucha' ? (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={lbl}>Desde</label>
            <div className="flex flex-col gap-1">
              {cuentasTraspasoOrigen.map(c => (
                <button key={c} type="button" className={chip(form.cuentaOrigen === c)} onClick={() => set({ cuentaOrigen: c })}>{c === 'Ahorro' ? 'Hucha' : c}</button>
              ))}
            </div>
          </div>
          <div>
            <label className={lbl}>A</label>
            <div className="flex flex-col gap-1">
              {cuentasDinero.map(c => (
                <button key={c} type="button" className={chip(form.cuentaDestino === c)} onClick={() => set({ cuentaDestino: c })}>{c}</button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        cuentasTipo.length > 1 && (
          <div>
            <label className={lbl}>{form.tipo === 'hucha' ? 'Desde la cuenta' : 'Cuenta'}</label>
            <div className="flex flex-wrap gap-1.5">
              {cuentasTipo.map(c => (
                <button key={c} type="button" className={`${chip(form.cuenta === c, esCobee(c))} flex-1 min-w-[28%]`} onClick={() => elegirCuenta(c)}>
                  {cuentaLabel(c)}
                </button>
              ))}
            </div>
          </div>
        )
      )}

      <div>
        <label className={lbl} htmlFor={`fecha-${variante}`}>Fecha</label>
        <div className="flex gap-1.5">
          <input id={`fecha-${variante}`} type="date" value={form.fecha} onChange={(e) => set({ fecha: e.target.value })}
            className={`${campo} flex-1 min-w-0 ${oscuro ? 'text-xs' : ''}`} required />
          {[{ l: 'Hoy', v: hoyISO() }, { l: 'Ayer', v: ayerISO() }].map(o => (
            <button key={o.l} type="button" className={`${chip(form.fecha === o.v)} shrink-0`} onClick={() => set({ fecha: o.v })}>{o.l}</button>
          ))}
        </div>
      </div>

      {esCobee(form.cuenta) && ['gasto', 'ingreso'].includes(form.tipo) && (
        <p className={oscuro ? 'rounded-lg bg-white/15 px-3 py-2 text-[11px] leading-snug' : 'text-[11px] text-purple-600 dark:text-purple-400'}>
          {sinLimite
            ? <>Transporte según uso: la carga de Cobee se crea sola por el mismo importe · solo {CATEGORIAS_COBEE[form.cuenta].join(' / ')}</>
            : <>Saldo disponible: <b>{formatAmount(saldoCobee)} €</b> (hasta el {fechaCorta(periodoCobee(form.fecha, diaCarga).fin)}) · solo {CATEGORIAS_COBEE[form.cuenta].join(' / ')}</>}
        </p>
      )}

      {error && (
        <p className={oscuro ? 'rounded-lg bg-red-500/30 border border-red-200/40 px-3 py-2 text-[11px] font-semibold' : 'rounded-lg bg-red-50 text-red-700 px-3 py-2 text-xs font-semibold'} role="alert">{error}</p>
      )}
      {aviso && (
        <div className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[11px] font-semibold ${oscuro ? 'bg-white/15' : aviso.id ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`} role="status">
          <span>{aviso.texto}</span>
          {aviso.id && (
            <span className="flex gap-2 shrink-0">
              <button type="button" className="underline" onClick={async () => { await onDeshacer?.(aviso.id); setAviso(null); }}>Deshacer</button>
              <button type="button" className="opacity-70" onClick={() => setAviso(null)}>OK</button>
            </span>
          )}
        </div>
      )}

      <div className={oscuro ? '' : 'flex gap-2 pt-1'}>
        {onCancelar && !oscuro && (
          <button type="button" onClick={onCancelar} className="flex-1 py-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold text-slate-600 dark:text-slate-300">Cancelar</button>
        )}
        <button type="submit" disabled={guardando}
          className={oscuro
            ? 'w-full py-2.5 bg-white text-purple-600 rounded-lg font-bold text-sm hover:bg-purple-50 transition-all shadow-md disabled:opacity-60'
            : 'flex-[2] w-full py-3.5 bg-purple-600 text-white font-bold rounded-xl shadow-lg active:scale-[0.98] transition-transform text-sm disabled:opacity-60'}>
          {textoBoton || (editando ? 'Guardar cambios' : 'Guardar')}
        </button>
      </div>
    </form>
  );
};

export default FormularioOperacion;
