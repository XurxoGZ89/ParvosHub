import React, { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { sugerirConceptos } from '../../../config/personal';
import { cuentaLabel } from '../../../config/cuentasPersonales';

// Concepto con autocompletado desde el historial: al elegir una sugerencia se
// rellenan categoría, cuenta y tipo, y el foco salta al importe.
// Teclado: ↑/↓ para moverse, Enter elige (solo si hay una resaltada), Esc cierra.
const ConceptoInput = ({ value, onChange, historial, onElegir, formatAmount, inputRef, className = '', placeholder = 'Concepto', oscuro = false, id = 'concepto' }) => {
  const idLista = `${id}-sugerencias`;
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  const sugerencias = useMemo(() => (abierto ? sugerirConceptos(historial, value) : []), [abierto, historial, value]);

  const elegir = (s) => {
    setAbierto(false);
    setActivo(-1);
    onElegir(s);
  };

  const onKeyDown = (e) => {
    if (!sugerencias.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivo(i => Math.min(sugerencias.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo(i => Math.max(-1, i - 1)); }
    else if (e.key === 'Enter' && activo >= 0) { e.preventDefault(); elegir(sugerencias[activo]); }
    else if (e.key === 'Escape') { setAbierto(false); setActivo(-1); }
  };

  return (
    <div className="relative">
      <input
        id={id}
        ref={inputRef}
        type="text"
        value={value}
        autoComplete="off"
        enterKeyHint="next"
        onChange={(e) => { onChange(e.target.value); setAbierto(true); setActivo(-1); }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 120)}
        onKeyDown={onKeyDown}
        className={className}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={sugerencias.length > 0}
        aria-controls={idLista}
        aria-autocomplete="list"
      />
      {sugerencias.length > 0 && (
        <ul
          id={idLista}
          role="listbox"
          className="absolute z-50 left-0 w-[calc(100%+7.5rem)] mt-1 bg-white dark:bg-stone-800 rounded-xl shadow-xl border border-slate-200 dark:border-stone-700 overflow-hidden text-slate-800 dark:text-slate-100"
        >
          {sugerencias.map((s, i) => (
            <li key={s.clave} role="option" aria-selected={i === activo}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(s)}
                className={`w-full text-left px-3 py-2 flex items-center gap-2 ${i === activo ? 'bg-purple-50 dark:bg-purple-900/30' : 'hover:bg-slate-50 dark:hover:bg-stone-700'}`}
              >
                <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-semibold truncate">{s.concepto}</span>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {s.tipo === 'ingreso' ? 'Ingreso' : s.categoria || 'Gasto'} · {cuentaLabel(s.cuenta)} · {s.veces}×
                  </span>
                </span>
                <span className={`text-[11px] font-bold tabular-nums ${oscuro ? 'text-purple-600' : 'text-slate-500'}`}>~{formatAmount(s.importe)} €</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ConceptoInput;
