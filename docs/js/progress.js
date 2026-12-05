// Progreso y motivación (funciones puras, sin DOM): semanas, meta semanal, racha en SEMANAS e hitos.
// Principio: refuerzo positivo. Una semana sin cumplir la meta no resta nada; solo no suma.

export const weekStart = d => { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - wd); return x; };
export const weekKey = d => weekStart(d).getTime();
export const localISO = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const prevWeek = t => { const w = new Date(t); w.setDate(w.getDate() - 7); return w.getTime(); };

// Sesiones de un perfil. Las anteriores a los perfiles (sin `profiles`) son del perfil principal (`firstPid`).
export const entriesOf = (history, pid, firstPid) => (history || []).filter(h => (h.profiles && h.profiles.length ? h.profiles : [firstPid]).includes(pid));

export function weekCounts(entries) {
  const m = new Map();
  entries.forEach(h => { const k = weekKey(h.date); m.set(k, (m.get(k) || 0) + 1); });
  return m;
}

// Semanas seguidas que cumplieron la meta. La semana en curso no rompe nada: si aún no cumple, se cuenta desde la anterior.
export function streakWeeks(entries, goal, now = new Date()) {
  const wc = weekCounts(entries), met = k => (wc.get(k) || 0) >= goal;
  let w = weekKey(now); if (!met(w)) w = prevWeek(w);
  let n = 0; while (met(w)) { n++; w = prevWeek(w); }
  return n;
}

// Mayor número de semanas seguidas cumplidas en todo el historial.
export function bestStreak(entries, goal) {
  const wc = weekCounts(entries), keys = [...wc.keys()].filter(k => wc.get(k) >= goal).sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  keys.forEach(k => { run = prev !== null && prevWeek(k) === prev ? run + 1 : 1; prev = k; best = Math.max(best, run); });
  return best;
}

// Racha (v1.19): se MANTIENE mientras cada semana (lunes a domingo) tenga al menos 1 día con sesión o actividad;
// la semana en curso no la rompe hasta que termina (si entrenó el lunes, tiene hasta el domingo de la semana siguiente).
// El NÚMERO suma un punto por cada DÍA distinto con ejercicio dentro de esa racha (2 días en una semana = +2).
// Devuelve {n: días de la racha actual, weeks: semanas que abarca, curDone: esta semana ya tiene un día, best: mejor racha (días)}.
function dayWeekMap(entries) {
  const m = new Map(); // semana → Set de días (AAAA-MM-DD)
  entries.forEach(h => { const k = weekKey(h.date); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(localISO(h.date)); });
  return m;
}
export function baselineStreak(entries, now = new Date()) {
  const dm = dayWeekMap(entries), days = k => (dm.get(k) ? dm.get(k).size : 0);
  const cur = weekKey(now), curDone = days(cur) >= 1;
  let w = curDone ? cur : prevWeek(cur), n = 0, weeks = 0;
  while (days(w) >= 1) { n += days(w); weeks++; w = prevWeek(w); }
  let best = 0, run = 0, prev = null;
  [...dm.keys()].filter(k => days(k) >= 1).sort((a, b) => a - b).forEach(k => {
    run = prev !== null && prevWeek(k) === prev ? run + days(k) : days(k); prev = k; best = Math.max(best, run);
  });
  return { n, weeks, curDone, best: Math.max(n, best) };
}
// Últimas `k` semanas (la más antigua primero) con si tuvieron actividad.
export function recentWeeks(entries, k = 8, now = new Date()) {
  const wc = weekCounts(entries), out = []; let w = weekKey(now);
  for (let i = 0; i < k; i++) { out.unshift({ start: w, on: (wc.get(w) || 0) >= 1 }); w = prevWeek(w); }
  return out;
}

export function statsOf(all, pid, goal) {
  const entries = all.filter(e => !e.partial || (e.secs || 0) >= 180); // una salida casi inmediata no cuenta para los hitos
  const moves = new Set();
  let secs = 0, kcal = 0;
  entries.forEach(h => {
    secs += h.secs || 0; kcal += (h.kcal && h.kcal[pid]) || 0;
    Object.keys((h.moveSecs && h.moveSecs[pid]) || {}).forEach(id => moves.add(id));
  });
  const wc = weekCounts(entries);
  return { sessions: entries.filter(e => e.type !== 'activity').length, minutes: Math.round(secs / 60), kcal, moves: moves.size, weekMet: [...wc.values()].some(n => n >= goal), best: bestStreak(entries, goal) };
}

// Hitos (orden = importancia creciente; en la pantalla final se muestra uno solo, el último desbloqueado).
export const MILESTONES = [
  { id: 'first', icon: 'sparkle', name: 'Primer entrenamiento', desc: 'El primero siempre cuenta.', test: s => s.sessions >= 1 },
  { id: 'weekgoal', icon: 'check', name: 'Primera meta semanal', desc: 'Cumpliste la meta de una semana.', test: s => s.weekMet },
  { id: 's5', icon: 'flame', name: '5 sesiones', desc: 'Ya es un hábito que empieza.', test: s => s.sessions >= 5 },
  { id: 'moves10', icon: 'grid', name: '10 movimientos distintos', desc: 'Variar también es progreso.', test: s => s.moves >= 10 },
  { id: 's10', icon: 'flame', name: '10 sesiones', desc: 'Dos dígitos de constancia.', test: s => s.sessions >= 10 },
  { id: 'kcal500', icon: 'heart', name: '500 kcal acumuladas', desc: 'Suma estimada de todas tus sesiones.', test: s => s.kcal >= 500 },
  { id: 'streak4', icon: 'calendar', name: '4 semanas seguidas', desc: 'Un mes cumpliendo tu meta.', test: s => s.best >= 4 },
  { id: 's25', icon: 'flame', name: '25 sesiones', desc: 'Un cuarto de centenar.', test: s => s.sessions >= 25 },
  { id: 'moves25', icon: 'grid', name: '25 movimientos distintos', desc: 'Conoces bien tu cuerpo en movimiento.', test: s => s.moves >= 25 },
  { id: 'kcal1000', icon: 'heart', name: '1000 kcal acumuladas', desc: 'Suma estimada de todas tus sesiones.', test: s => s.kcal >= 1000 },
  { id: 's50', icon: 'flame', name: '50 sesiones', desc: 'Medio centenar. Qué constancia.', test: s => s.sessions >= 50 },
  { id: 'kcal5000', icon: 'heart', name: '5000 kcal acumuladas', desc: 'Suma estimada de todas tus sesiones.', test: s => s.kcal >= 5000 },
];
export const MILESTONE_BY_ID = Object.fromEntries(MILESTONES.map(m => [m.id, m]));

// Hitos que se cumplen con estas sesiones y que aún no están en `have` ({id: fecha}).
export const newMilestones = (entries, pid, goal, have = {}) => {
  const s = statsOf(entries, pid, goal);
  return MILESTONES.filter(m => !have[m.id] && m.test(s)).map(m => m.id);
};

// Recorre el historial en orden y devuelve {id: fecha local} (se usa al migrar, para no mostrar hitos viejos como nuevos).
export function replayMilestones(entries, pid, goal) {
  const sorted = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date)), out = {};
  sorted.forEach((e, i) => {
    const s = statsOf(sorted.slice(0, i + 1), pid, goal);
    MILESTONES.forEach(m => { if (!out[m.id] && m.test(s)) out[m.id] = localISO(e.date); });
  });
  return out;
}

// Resumen de un mes calendario (y = año, m = 0-11) de UN perfil. `entries` = sus sesiones y actividades; `profile` = {id, name?}.
// `opts.muscles(list)` (opcional) convierte [{move, secs}] en carga por músculo (musclemap.muscleLoadFromMoves) para sacar los más trabajados.
export function monthRecap(entries, y, m, profile, opts = {}) {
  const pid = profile && profile.id, from = new Date(y, m, 1), to = new Date(y, m + 1, 1);
  const inMonth = (entries || []).filter(e => { const d = new Date(e.date); return d >= from && d < to; });
  const sess = inMonth.filter(e => e.type !== 'activity'), acts = inMonth.filter(e => e.type === 'activity');
  const days = new Set(inMonth.map(e => localISO(e.date)));
  const acc = {}, plans = {};
  let secs = 0, kcal = 0, bikeKm = 0;
  inMonth.forEach(e => {
    secs += e.secs || 0; kcal += (e.kcal && e.kcal[pid]) || 0;
    if (e.type === 'activity' && e.activity === 'bici') bikeKm += +e.km || 0;
    const ms = e.moveSecs && e.moveSecs[pid]; if (ms) Object.entries(ms).forEach(([id, sc]) => { acc[id] = (acc[id] || 0) + sc; });
    if (e.type !== 'activity' && e.planName) plans[e.planName] = (plans[e.planName] || 0) + 1;
  });
  let topMuscles = [];
  if (opts.muscles && Object.keys(acc).length) {
    const load = opts.muscles(Object.entries(acc).map(([move, sc]) => ({ move, secs: sc })));
    topMuscles = Object.entries(load || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).slice(0, 3).map(([name, value]) => ({ name, value }));
  }
  const fav = Object.entries(plans).sort((a, b) => b[1] - a[1])[0];
  const upTo = (entries || []).filter(e => new Date(e.date) < to), st = baselineStreak(upTo, new Date(to.getTime() - 1));
  return { year: y, month: m, entries: inMonth.length, sessions: sess.length, activities: acts.length, minutes: Math.round(secs / 60), kcal: Math.round(kcal), activeDays: days.size, topMuscles, moveSecs: acc,
    currentStreak: st.n, bestStreak: st.best, favouritePlan: fav ? { name: fav[0], count: fav[1] } : null, bikeKm: Math.round(bikeKm * 10) / 10 };
}
