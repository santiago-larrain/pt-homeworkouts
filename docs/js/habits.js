// Hábito de alimentación «1 % mejor» (v1.28): funciones puras. Un solo foco a la vez.
// Estado por perfil: profile.habit = { cur: id, since: 'AAAA-MM-DD', log: { 'AAAA-MM-DD': idDelHábito }, done: [{ id, date, mastered }] }
// Se vuelve «tuyo» con MASTER_DAYS días marcados dentro de los últimos WINDOW días (contando solo desde que empezó).
import { HABITS, HABIT_BY_ID } from '../data/habits.js';

export const MASTER_DAYS = 10, WINDOW = 14, XP_DAY = 5, XP_MASTER = 40;
const pad = n => String(n).padStart(2, '0');
export const isoDay = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// normaliza (y crea si falta) el estado del perfil; no guarda: quien escribe llama a store.save()
export function habitOf(pr) {
  let h = pr.habit;
  if (!h || typeof h !== 'object') h = pr.habit = {};
  if (!HABIT_BY_ID[h.cur]) h.cur = (HABITS.find(x => !(h.done || []).some(d => d.id === x.id)) || HABITS[0]).id;
  if (!h.log || typeof h.log !== 'object') h.log = {};
  if (!Array.isArray(h.done)) h.done = [];
  if (typeof h.since !== 'string') h.since = isoDay(new Date());
  return h;
}

// proteína diaria sugerida: 1,6 g por kilo (último peso del perfil o 65 kg)
export function proteinG(pr) {
  const w = (pr.weights || []).filter(x => x && x.kg > 0).sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
  return Math.round(((w && w.kg) || 65) * 1.6 / 5) * 5;
}
export const habitText = (s, pr) => s.replace('{g}', proteinG(pr));

export const checkedOn = (h, d) => h.log[isoDay(d)] === h.cur;

// los últimos n días (del más antiguo a hoy) con su estado
export function lastDays(h, now, n = 7) {
  return Array.from({ length: n }, (_, k) => { const d = addDays(now, k - n + 1), key = isoDay(d); return { key, on: h.log[key] === h.cur, before: key < h.since, today: k === n - 1 }; });
}

// progreso hacia «ya es tuyo»
export function mastery(h, now) {
  const days = lastDays(h, now, WINDOW).filter(x => !x.before && x.on).length;
  return { days, need: MASTER_DAYS, ready: days >= MASTER_DAYS, frac: Math.min(1, days / MASTER_DAYS) };
}

// marca / desmarca hoy (devuelve true si quedó marcado)
export function toggleToday(h, now) {
  const k = isoDay(now);
  if (h.log[k] === h.cur) { delete h.log[k]; return false; }
  h.log[k] = h.cur; return true;
}

// pasar a otro hábito (el siguiente sin hacer, o uno elegido); guarda el actual como hecho si ya era tuyo
export function moveTo(h, now, id = null) {
  const m = mastery(h, now);
  if (m.ready && !h.done.some(d => d.id === h.cur)) h.done.push({ id: h.cur, date: isoDay(now), mastered: true });
  const next = id && HABIT_BY_ID[id] ? id : (HABITS.find(x => x.id !== h.cur && !h.done.some(d => d.id === x.id)) || HABITS.find(x => x.id !== h.cur) || HABITS[0]).id;
  h.cur = next; h.since = isoDay(now);
  return next;
}

export const indexOf = id => HABITS.findIndex(x => x.id === id);

// XP: 5 por día marcado (cualquier hábito) + 40 por cada hábito que se hizo tuyo
export function habitXP(pr) {
  const h = pr.habit; if (!h || typeof h !== 'object') return 0;
  return Object.keys(h.log || {}).length * XP_DAY + (h.done || []).filter(d => d.mastered).length * XP_MASTER;
}
