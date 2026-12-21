// Desafíos de alimentación (v1.29): funciones puras, sin DOM. Reemplazan al hábito «1 % mejor» de v1.28.
// Estado por perfil (se crea al primer uso, sin migración):
//   profile.food = { queue: [ids en orden], prog: {id: ['AAAA-MM-DD', …]}, done: [{id, date}], skips: {id: n},
//                    last: {id, date} (último cumplido, para «Deshacer» el mismo día), round: 1, noGluten: bool }
// El desafío actual es queue[0]. Un toque por día suma un día de progreso; al llegar a `target` se cumple y pasa al siguiente.
// Saltar lo manda al final de la fila, sin XP. El XP del hábito de v1.28 (profile.habit) se conserva tal cual.
import { CHALLENGES, CHALLENGE_BY_ID, FOODS, ZONES } from '../data/food.js';

export const XP_TICK = 5, XP_DONE = 30, XP_RECIPE = 50;
const pad = n => String(n).padStart(2, '0');
export const isoDay = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };

// normaliza (y crea si falta) el estado del perfil; no guarda: quien escribe llama a store.save()
export function foodOf(pr) {
  let f = pr.food;
  if (!f || typeof f !== 'object') { f = pr.food = {}; f.noGluten = /anita/i.test(pr.name || ''); }
  if (!f.prog || typeof f.prog !== 'object') f.prog = {};
  if (!Array.isArray(f.done)) f.done = [];
  if (!f.skips || typeof f.skips !== 'object') f.skips = {};
  if (!Number.isInteger(f.round)) f.round = 1;
  if (typeof f.noGluten !== 'boolean') f.noGluten = false;
  const doneNow = new Set(f.done.filter(d => (d.round || 1) === f.round).map(d => d.id));
  let q = Array.isArray(f.queue) ? f.queue.filter((id, i, a) => CHALLENGE_BY_ID[id] && !doneNow.has(id) && a.indexOf(id) === i) : CHALLENGES.map(c => c.id).filter(id => !doneNow.has(id));
  // desafíos nuevos (de versiones futuras) entran al final
  CHALLENGES.forEach(c => { if (!doneNow.has(c.id) && !q.includes(c.id)) q.push(c.id); });
  f.queue = q;
  return f;
}

export const current = f => CHALLENGE_BY_ID[f.queue[0]] || null;
export const daysOf = (f, id) => (f.prog[id] || []);
export const tickedToday = (f, now, id = f.queue[0]) => daysOf(f, id).includes(isoDay(now));
export const doneOf = (f, id) => f.done.find(d => d.id === id && (d.round || 1) === f.round) || null;
export const justDone = (f, now) => (f.last && f.last.date === isoDay(now) && CHALLENGE_BY_ID[f.last.id]) ? CHALLENGE_BY_ID[f.last.id] : null;
export const doneCount = f => f.done.length;
export const position = f => CHALLENGES.length - f.queue.length + 1; // «desafío n de N» en la vuelta actual

// proteína diaria sugerida: 1,6 g por kilo (último peso del perfil o 65 kg), redondeada a 5
export function proteinG(pr) {
  const w = (pr.weights || []).filter(x => x && x.kg > 0).sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
  return Math.round(((w && w.kg) || 65) * 1.6 / 5) * 5;
}
export const foodText = (s, pr) => String(s || '').replace('{g}', proteinG(pr));

// marca / desmarca hoy un desafío (por defecto el actual; también uno futuro, sin cambiar el orden de la fila).
// Al llegar a su meta sale de la fila. Devuelve {on, completed: desafío cumplido o null}
export function tick(f, now, id = f.queue[0]) {
  const c = CHALLENGE_BY_ID[id]; if (!c || !f.queue.includes(id)) return { on: false, completed: null };
  const k = isoDay(now), days = f.prog[c.id] || (f.prog[c.id] = []);
  if (days.includes(k)) { f.prog[c.id] = days.filter(x => x !== k); return { on: false, completed: null }; }
  days.push(k);
  if (days.length >= c.target) {
    const pos = f.queue.indexOf(c.id);
    f.done.push({ id: c.id, date: k, round: f.round });
    f.queue.splice(pos, 1); f.last = { id: c.id, date: k, pos };
    return { on: true, completed: c };
  }
  return { on: true, completed: null };
}

// deshace el cumplido de hoy (toque por error): vuelve al frente de la fila con un día menos
export function undo(f, now) {
  const c = justDone(f, now); if (!c) return false;
  const k = isoDay(now), i = f.done.map(d => d.id).lastIndexOf(c.id);
  if (i >= 0) f.done.splice(i, 1);
  f.prog[c.id] = (f.prog[c.id] || []).filter(x => x !== k);
  const q = f.queue.filter(id => id !== c.id), pos = Number.isInteger(f.last.pos) ? Math.min(f.last.pos, q.length) : 0;
  q.splice(pos, 0, c.id); f.queue = q; // vuelve a su lugar en la fila
  delete f.last;
  return true;
}

// saltar: al final de la fila, sin XP (el progreso que llevaba se conserva)
export function skip(f) {
  const c = current(f); if (!c || f.queue.length < 2) return null;
  f.queue = [...f.queue.slice(1), c.id]; f.skips[c.id] = (f.skips[c.id] || 0) + 1;
  return current(f);
}

// todos cumplidos: empezar otra vuelta (el historial y el XP se quedan)
export function restart(f) { f.round += 1; f.queue = CHALLENGES.map(c => c.id); delete f.last; }

// estado de cada desafío para «El camino»
export function pathOf(f) {
  const done = new Map(f.done.filter(d => (d.round || 1) === f.round).map(d => [d.id, d.date]));
  return CHALLENGES.map(c => ({ c, done: done.get(c.id) || null, cur: f.queue[0] === c.id, skipped: f.skips[c.id] || 0, days: daysOf(f, c.id).length }));
}

// ── XP: +5 por día marcado, +30 por desafío cumplido (+50 si es una receta). El hábito de v1.28 suma lo que ya sumaba.
const legacyEvents = pr => {
  const h = pr.habit; if (!h || typeof h !== 'object') return [];
  return [...Object.keys(h.log || {}).map(date => ({ date, xp: 5 })), ...(h.done || []).filter(d => d.mastered).map(d => ({ date: d.date, xp: 40 }))];
};
export function foodEvents(pr) {
  const f = pr.food, out = legacyEvents(pr);
  if (!f || typeof f !== 'object') return out;
  Object.values(f.prog || {}).forEach(days => days.forEach(date => out.push({ date, xp: XP_TICK })));
  (f.done || []).forEach(d => { const c = CHALLENGE_BY_ID[d.id]; out.push({ date: d.date, xp: c && c.t === 'recipe' ? XP_RECIPE : XP_DONE }); });
  return out;
}
export const foodXP = pr => foodEvents(pr).reduce((t, e) => t + e.xp, 0);

// para los logros (progress.statsOf → extra)
export function foodStats(pr) {
  const f = pr.food && typeof pr.food === 'object' ? pr.food : { prog: {}, done: [] };
  const days = new Set(); Object.values(f.prog || {}).forEach(d => d.forEach(x => days.add(x)));
  Object.keys((pr.habit && pr.habit.log) || {}).forEach(x => days.add(x));
  const ids = new Set((f.done || []).map(d => d.id));
  const recipes = [...ids].filter(id => CHALLENGE_BY_ID[id] && CHALLENGE_BY_ID[id].t === 'recipe').length;
  return { foodDone: ids.size, foodRecipes: recipes, foodDays: days.size, foodAll: ids.size >= CHALLENGES.length ? 1 : 0 };
}

// qué hace en el cuerpo: zonas (en el orden de ZONES) con los textos de cada alimento del desafío
export function benefitsOf(c) {
  const by = {};
  (c.foods || []).forEach(fid => { const F = FOODS[fid]; if (!F) return; Object.entries(F.b).forEach(([z, text]) => { (by[z] = by[z] || []).push({ food: F, text }); }); });
  return Object.keys(ZONES).filter(z => by[z]).map(z => ({ id: z, zone: ZONES[z], items: by[z] }));
}
