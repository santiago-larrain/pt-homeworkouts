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

export function statsOf(all, pid, goal, extra = null) {
  const entries = all.filter(e => !e.partial || (e.secs || 0) >= 180); // una salida casi inmediata no cuenta para los hitos
  const moves = new Set(), plans = new Set(), months = {};
  let secs = 0, kcal = 0, acts = 0, bikeKm = 0, early = 0, late = 0, weekend = 0, nov = 0, kept = 0, hard = 0, photos = 0, long = 0;
  entries.forEach(h => {
    secs += h.secs || 0; kcal += (h.kcal && h.kcal[pid]) || 0;
    Object.keys((h.moveSecs && h.moveSecs[pid]) || {}).forEach(id => moves.add(id));
    const d = new Date(h.date), hr = d.getHours(), wd = d.getDay();
    if (h.type === 'activity') { acts++; if (h.activity === 'bici') bikeKm += +h.km || 0; return; }
    if (h.planId && !h.partial) plans.add(h.planId);
    if (hr < 9) early++; if (hr >= 20) late++; if (wd === 0 || wd === 6) weekend++;
    if (h.novelty) { nov++; if (h.novelty.kept) kept++; }
    if (h.effort >= 4) hard++; if (h.photo) photos++; if ((h.secs || 0) >= 45 * 60) long++;
    const mk = `${d.getFullYear()}-${d.getMonth()}`; months[mk] = (months[mk] || 0) + 1;
  });
  const wc = weekCounts(entries), bs = baselineStreak(entries);
  return { sessions: entries.filter(e => e.type !== 'activity').length, minutes: Math.round(secs / 60), kcal, moves: moves.size, weekMet: [...wc.values()].some(n => n >= goal), best: bestStreak(entries, goal),
    streakDays: bs.best, acts, bikeKm, early, late, weekend, nov, kept, hard, photos, long, plans: plans.size, monthMax: Math.max(0, ...Object.values(months)), foodDone: 0, foodRecipes: 0, foodDays: 0, foodAll: 0, ...(extra || {}) };
}

// Hitos (orden = importancia creciente; en la pantalla final se muestra uno solo, el último desbloqueado).
// `p(s)` = [actual, meta] para mostrar el progreso de los que faltan. Los ids no cambian nunca (están guardados en el perfil).
const P = (k, n) => ({ test: s => (+s[k] || 0) >= n, p: s => [Math.min(n, Math.floor(+s[k] || 0)), n] });
export const MILESTONES = [
  { id: 'first', icon: 'sparkle', name: 'Primer entrenamiento', desc: 'El primero siempre cuenta.', ...P('sessions', 1) },
  { id: 'act1', icon: 'heart', name: 'Más allá de la app', desc: 'Registraste tu primera actividad (bici, caminata…).', ...P('acts', 1) },
  { id: 'weekgoal', icon: 'check', name: 'Primera meta semanal', desc: 'Cumpliste la meta de una semana.', test: s => s.weekMet, p: s => [s.weekMet ? 1 : 0, 1] },
  { id: 'nov1', icon: 'sparkle', name: 'Algo nuevo', desc: 'Probaste tu primera novedad de la rotación.', ...P('nov', 1) },
  { id: 's5', icon: 'flame', name: '5 sesiones', desc: 'Ya es un hábito que empieza.', ...P('sessions', 5) },
  { id: 'streak7d', icon: 'flame', name: 'Racha de 7', desc: 'Siete días de ejercicio sin cortar la racha.', ...P('streakDays', 7) },
  { id: 'poster1', icon: 'camera', name: 'Primer póster', desc: 'Terminaste con una selfie.', ...P('photos', 1) },
  { id: 'moves10', icon: 'grid', name: '10 movimientos distintos', desc: 'Variar también es progreso.', ...P('moves', 10) },
  { id: 'early3', icon: 'sparkle', name: 'Al alba', desc: '3 entrenamientos antes de las 9:00.', ...P('early', 3) },
  { id: 'night3', icon: 'sparkle', name: 'Bajo las estrellas', desc: '3 entrenamientos después de las 20:00.', ...P('late', 3) },
  { id: 'hard3', icon: 'flame', name: 'Al límite', desc: '3 sesiones que se sintieron «duro» o «muy duro».', ...P('hard', 3) },
  { id: 's10', icon: 'flame', name: '10 sesiones', desc: 'Dos dígitos de constancia.', ...P('sessions', 10) },
  { id: 'kcal500', icon: 'heart', name: '500 kcal acumuladas', desc: 'Suma estimada de todas tus sesiones.', ...P('kcal', 500) },
  { id: 'plans4', icon: 'grid', name: 'Recorriendo constelaciones', desc: 'Completaste 4 planes distintos.', ...P('plans', 4) },
  { id: 'keep3', icon: 'check', name: 'Tus planes, a tu medida', desc: '3 novedades se quedaron en tus planes.', ...P('kept', 3) },
  { id: 'weekend5', icon: 'calendar', name: 'Fin de semana activo', desc: '5 entrenamientos en sábado o domingo.', ...P('weekend', 5) },
  { id: 'long45', icon: 'flame', name: 'Sesión completa', desc: 'Una sesión de 45 minutos o más.', ...P('long', 1) },
  { id: 'streak15d', icon: 'flame', name: 'Racha de 15', desc: 'Quince días de ejercicio sin cortar la racha.', ...P('streakDays', 15) },
  { id: 'streak4', icon: 'calendar', name: '4 semanas seguidas', desc: 'Un mes cumpliendo tu meta.', ...P('best', 4) },
  { id: 'mins600', icon: 'heart', name: '10 horas en movimiento', desc: 'Suma de todas tus sesiones y actividades.', ...P('minutes', 600) },
  { id: 'month8', icon: 'calendar', name: 'Mes intenso', desc: '8 entrenamientos en un mismo mes.', ...P('monthMax', 8) },
  { id: 's25', icon: 'flame', name: '25 sesiones', desc: 'Un cuarto de centenar.', ...P('sessions', 25) },
  { id: 'moves25', icon: 'grid', name: '25 movimientos distintos', desc: 'Conoces bien tu cuerpo en movimiento.', ...P('moves', 25) },
  { id: 'nov10', icon: 'sparkle', name: 'Siempre algo nuevo', desc: 'Probaste 10 novedades de la rotación.', ...P('nov', 10) },
  { id: 'bike50', icon: 'heart', name: '50 km en bici', desc: 'Suma de las actividades en bicicleta con distancia.', ...P('bikeKm', 50) },
  { id: 'kcal1000', icon: 'heart', name: '1000 kcal acumuladas', desc: 'Suma estimada de todas tus sesiones.', ...P('kcal', 1000) },
  { id: 'streak30d', icon: 'flame', name: 'Racha de 30', desc: 'Treinta días de ejercicio sin cortar la racha.', ...P('streakDays', 30) },
  { id: 'hard10', icon: 'flame', name: 'Sin miedo al esfuerzo', desc: '10 sesiones «duro» o «muy duro».', ...P('hard', 10) },
  { id: 's50', icon: 'flame', name: '50 sesiones', desc: 'Medio centenar. Qué constancia.', ...P('sessions', 50) },
  { id: 'streak12', icon: 'calendar', name: '12 semanas seguidas', desc: 'Tres meses cumpliendo tu meta: ya es parte de ti.', ...P('best', 12) },
  { id: 'mins3000', icon: 'heart', name: '50 horas en movimiento', desc: 'Suma de todas tus sesiones y actividades.', ...P('minutes', 3000) },
  { id: 'kcal5000', icon: 'heart', name: '5000 kcal acumuladas', desc: 'Suma estimada de todas tus sesiones.', ...P('kcal', 5000) },
  { id: 'streak60d', icon: 'flame', name: 'Racha de 60', desc: 'Sesenta días de ejercicio sin cortar la racha.', ...P('streakDays', 60) },
  { id: 's100', icon: 'flame', name: '100 sesiones', desc: 'Tres cifras. Eres otra persona.', ...P('sessions', 100) },
  // alimentación (v1.29): `extra` = food.foodStats(perfil)
  { id: 'food1', icon: 'leaf', name: 'Primer bocado', desc: 'Cumpliste tu primer desafío de alimentación.', ...P('foodDone', 1) },
  { id: 'fdays7', icon: 'leaf', name: 'Una semana comiendo mejor', desc: '7 días marcando un desafío de alimentación.', ...P('foodDays', 7) },
  { id: 'recipe1', icon: 'jar', name: 'Manos en el frasco', desc: 'Preparaste tu primera receta del recetario.', ...P('foodRecipes', 1) },
  { id: 'food5', icon: 'leaf', name: '5 desafíos de alimentación', desc: 'Pequeños cambios que ya suman.', ...P('foodDone', 5) },
  { id: 'food10', icon: 'leaf', name: '10 desafíos de alimentación', desc: 'Comer mejor ya es costumbre.', ...P('foodDone', 10) },
  { id: 'fdays30', icon: 'leaf', name: 'Un mes comiendo mejor', desc: '30 días marcando un desafío de alimentación.', ...P('foodDays', 30) },
  { id: 'recipe5', icon: 'jar', name: 'Chef de frascos', desc: '5 recetas del recetario.', ...P('foodRecipes', 5) },
  { id: 'food25', icon: 'leaf', name: '25 desafíos de alimentación', desc: 'Otra forma de comer, sin dietas.', ...P('foodDone', 25) },
  { id: 'foodAll', icon: 'trophy', name: 'Todo el camino', desc: 'Cumpliste todos los desafíos de alimentación.', ...P('foodAll', 1) },
  { id: 'kcal10000', icon: 'heart', name: '10 000 kcal acumuladas', desc: 'Suma estimada de todas tus sesiones.', ...P('kcal', 10000) },
];
export const MILESTONE_BY_ID = Object.fromEntries(MILESTONES.map(m => [m.id, m]));

// Hitos que se cumplen con estas sesiones y que aún no están en `have` ({id: fecha}).
export const newMilestones = (entries, pid, goal, have = {}, extra = null) => {
  const s = statsOf(entries, pid, goal, extra);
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
