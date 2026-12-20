// Categorías de la cuenta personal: única fuente de verdad para Mi Cuenta
// (escritorio y móvil), el Resumen Anual y los cálculos de config/personal.js.
//
// - fija: gasto que se repite casi igual cada mes (alquiler, recibos,
//   suscripciones). Fijo/variable se deduce de la categoría: nunca se pregunta
//   al dar de alta un movimiento.
// - La categoría especial «Ajuste» (cuadrar con el banco) mueve el saldo pero
//   no cuenta como ingreso ni gasto en ningún análisis.

import {
  ShoppingCart,
  Ticket,
  Home as HomeIcon,
  KeyRound,
  FileText,
  Repeat,
  Car,
  HeartPulse,
  Shirt,
  Plus
} from 'lucide-react';

export const CATEGORIAS = [
  { nombre: 'Alimentación', icon: ShoppingCart, color: 'amber', hex: '#f59e0b', fija: false },
  { nombre: 'Ocio', icon: Ticket, color: 'orange', hex: '#f97316', fija: false },
  { nombre: 'Hogar', icon: HomeIcon, color: 'emerald', hex: '#10b981', fija: false },
  { nombre: 'Movilidad', icon: Car, color: 'blue', hex: '#3b82f6', fija: false },
  { nombre: 'Salud & Cuidado', icon: HeartPulse, color: 'pink', hex: '#ec4899', fija: false },
  { nombre: 'Ropa', icon: Shirt, color: 'cyan', hex: '#06b6d4', fija: false },
  { nombre: 'Alquiler', icon: KeyRound, color: 'indigo', hex: '#6366f1', fija: true },
  { nombre: 'Recibos', icon: FileText, color: 'slate', hex: '#64748b', fija: true },
  { nombre: 'Suscripciones', icon: Repeat, color: 'violet', hex: '#8b5cf6', fija: true },
  { nombre: 'Extra', icon: Plus, color: 'purple', hex: '#a855f7', fija: false }
];

export const NOMBRES_CATEGORIAS = CATEGORIAS.map(c => c.nombre);
export const CATEGORIA_AJUSTE = 'Ajuste';
export const CATEGORIA_POR_DEFECTO = 'Alimentación';

const porNombre = Object.fromEntries(CATEGORIAS.map(c => [c.nombre, c]));

// Info de una categoría; las desconocidas (datos antiguos) se tratan como Extra
export const getCategoria = (nombre) => porNombre[nombre] || { ...porNombre.Extra, nombre: nombre || 'Sin categoría' };

// Categorías fijas: por defecto las marcadas arriba; cada usuario puede elegir
// las suyas (se guardan en el servidor y se cargan al abrir la app).
export const FIJAS_POR_DEFECTO = CATEGORIAS.filter(c => c.fija).map(c => c.nombre);
let fijas = new Set(FIJAS_POR_DEFECTO);
export const setCategoriasFijas = (lista) => {
  fijas = new Set(Array.isArray(lista) ? lista : FIJAS_POR_DEFECTO);
};
export const getCategoriasFijas = () => Array.from(fijas);
export const esCategoriaFija = (nombre) => fijas.has(nombre);
export const colorCategoria = (nombre) => getCategoria(nombre).hex;

// Normaliza una categoría guardada a una de la lista (para agrupar en análisis)
export const categoriaAnalisis = (nombre) => (porNombre[nombre] ? nombre : 'Extra');

// Clases de Tailwind por color (escritas enteras para que el purgado las conserve)
export const CLASES_COLOR = {
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-900/30',
  orange: 'bg-orange-100 text-orange-600 dark:bg-orange-900/30',
  red: 'bg-red-100 text-red-600 dark:bg-red-900/30',
  emerald: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30',
  blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/30',
  pink: 'bg-pink-100 text-pink-600 dark:bg-pink-900/30',
  cyan: 'bg-cyan-100 text-cyan-600 dark:bg-cyan-900/30',
  indigo: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-700',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-900/30',
  purple: 'bg-purple-100 text-purple-600 dark:bg-purple-900/30'
};

// Reglas para sugerir la categoría de movimientos antiguos a partir del concepto.
// Solo se usan como sugerencia en «Revisión del mes»: nunca cambian nada solas.
export const REGLAS_CATEGORIA = [
  { categoria: 'Ocio', palabras: ['restaurante', 'restaurant', 'bar ', 'cafe', 'cafeteria', 'menu', 'cena', 'comida fuera', 'burger', 'pizza', 'sushi', 'kebab', 'glovo', 'just eat', 'uber eats', 'tapas', 'brunch', 'vermut', 'cerveza', 'bocadillo', 'mcdonald', 'telepizza', 'dominos', 'foodoo', 'ramen'] },
  { categoria: 'Suscripciones', palabras: ['netflix', 'spotify', 'hbo', 'disney', 'prime video', 'amazon prime', 'youtube', 'icloud', 'apple one', 'apple music', 'chatgpt', 'claude', 'dazn', 'filmin', 'movistar', 'suscripcion', 'patreon', 'xbox', 'playstation plus', 'nintendo online'] },
  { categoria: 'Salud & Cuidado', palabras: ['farmacia', 'medico', 'dentista', 'fisio', 'optica', 'gafas', 'lentillas', 'gimnasio', 'gym', 'peluqueria', 'barberia', 'psicolog', 'clinica', 'analisis'] },
  { categoria: 'Ropa', palabras: ['ropa', 'zara', 'primark', 'h&m', 'pull&bear', 'pull and bear', 'bershka', 'mango', 'uniqlo', 'shein', 'zapatillas', 'zapatos', 'camiseta', 'pantalon', 'chaqueta', 'abrigo', 'springfield', 'massimo dutti', 'lefties'] }
];
