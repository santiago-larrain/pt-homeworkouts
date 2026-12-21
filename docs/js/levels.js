// Niveles, XP, reto semanal y equipo recomendado (v1.27). Funciones puras: todo se recalcula desde el historial, así que
// editar o borrar una sesión nunca deja el nivel «roto». Ver project/LEVELS.md.
import { weekKey, localISO } from './progress.js';

export const fnv = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const fnvN = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const WEEK = 7 * 864e5;

// ── XP por entrada
// Sesión completa: 40 + 3 por minuto (máx. 50 min) + 5 si anotó el esfuerzo + 10 si probó la novedad.
// Parcial (≥ 3 min): 15 + 3 por minuto. Actividad: por minuto según intensidad (máx. 90 min).
// Bonos de semana: +20 la primera del lunes a domingo (volver siempre suma), +30 la que cumple la meta semanal.
// Multiplicador de racha: +5 % por cada semana seguida con ejercicio (hasta +50 %): la constancia acelera el nivel.
// Reto semanal cumplido: +60.
export const XP_RULES = { session: 40, perMin: 3, maxMin: 50, partial: 15, effort: 5, novelty: 10, firstOfWeek: 20, goalMet: 30, challenge: 60, streakStep: 0.05, streakMaxWeeks: 10 };
const ACT_RATE = { suave: 1.5, moderada: 2, intensa: 2.5 };

function baseXP(e) {
  const R = XP_RULES, mins = (e.secs || 0) / 60;
  if (e.type === 'activity') return Math.min(90, mins) * (ACT_RATE[e.intensity] || 2);
  if (e.partial && (e.secs || 0) < 180) return 0;
  return (e.partial ? R.partial : R.session) + Math.min(R.maxMin, mins) * R.perMin + (e.effort ? R.effort : 0) + (e.novelty ? R.novelty : 0);
}

// Recorre el historial (de un perfil) en orden y devuelve el XP total, el de cada entrada y el reto de cada semana.
export function xpLedger(entries, pid, goal) {
  const R = XP_RULES, sorted = [...(entries || [])].sort((a, b) => new Date(a.date) - new Date(b.date));
  const weeks = new Map(), byId = {}; let total = 0;
  const streakAt = wk => { let n = 0, w = wk; while (weeks.has(w)) { n++; w -= WEEK; } return n; };
  sorted.forEach(e => {
    const b = baseXP(e); if (!b) { byId[e.id || e.date] = 0; return; }
    const wk = weekKey(e.date), first = !weeks.has(wk);
    const list = weeks.get(wk) || []; list.push(e); weeks.set(wk, list);
    let xp = b + (first ? R.firstOfWeek : 0) + (list.length === goal ? R.goalMet : 0);
    const mult = 1 + R.streakStep * Math.min(R.streakMaxWeeks, Math.max(0, streakAt(wk) - 1));
    xp = Math.round(xp * mult);
    byId[e.id || e.date] = xp; total += xp;
  });
  const challenges = {};
  weeks.forEach((list, wk) => { const ch = challengeFor(wk, goal), pr = challengeProgress(ch, list, pid); challenges[wk] = { ...ch, ...pr }; if (pr.done) total += R.challenge; });
  return { total, byId, challenges };
}

// ── niveles: 18 nombres del cielo, cada uno con una frase que empuja. Umbral de XP acumulado: 250·(n−1)^1,55 (redondeado).
// Con ~2 sesiones y 1 actividad por semana (~500 XP) se sube de nivel cada 1–3 semanas al principio y cada 4–6 al final.
const NAMES = [
  ['Polvo de estrellas', 'Todo lo que brilla empezó así.'],
  ['Chispa', 'Encendiste algo que no se apaga.'],
  ['Destello', 'Se nota cuando llegas.'],
  ['Cometa', 'Vas dejando estela.'],
  ['Estrella fugaz', 'Rápida, decidida, imparable.'],
  ['Luna creciente', 'Cada semana un poco más.'],
  ['Luna llena', 'Brillas con luz propia.'],
  ['Aurora', 'Tu energía colorea el día.'],
  ['Estrella', 'Fuerte y constante.'],
  ['Constelación', 'Tus hábitos ya forman una figura.'],
  ['Nebulosa', 'Aquí nacen estrellas nuevas.'],
  ['Púlsar', 'Late fuerte y a tu ritmo.'],
  ['Nova', 'Una explosión de fuerza.'],
  ['Supernova', 'Imposible no verte.'],
  ['Galaxia', 'Un universo propio de fuerza.'],
  ['Cuásar', 'La luz más potente del cielo.'],
  ['Cosmos', 'Sin límites.'],
  ['Infinito', 'Lo tuyo ya no tiene techo.'],
];
export const LEVELS = NAMES.map(([name, tag], i) => ({ n: i + 1, name, tag, xp: i === 0 ? 0 : Math.round(250 * Math.pow(i, 1.55) / 10) * 10 }));
export function levelOf(xp) {
  let L = LEVELS[0]; for (const l of LEVELS) if (xp >= l.xp) L = l;
  const next = LEVELS[L.n] || null, into = xp - L.xp, need = next ? next.xp - L.xp : 0;
  return { ...L, next, into, need, toNext: next ? next.xp - xp : 0, frac: next ? Math.min(1, into / need) : 1, total: xp };
}

// ── reto semanal (el mismo toda la semana; cambia el lunes). Medidas sobre las entradas de esa semana.
const CHALLENGES = [
  { id: 'goal', text: g => `Cumple tu meta: ${g} ${g === 1 ? 'entrenamiento' : 'entrenamientos'}`, target: g => g, measure: es => es.length },
  { id: 'minutes', text: () => 'Suma 100 minutos de ejercicio', target: () => 100, measure: es => Math.round(es.reduce((a, e) => a + (e.secs || 0), 0) / 60) },
  { id: 'novelty', text: () => 'Prueba la novedad en 2 sesiones', target: () => 2, measure: es => es.filter(e => e.novelty).length },
  { id: 'mix', text: () => '1 entrenamiento y 1 actividad (bici, caminata…)', target: () => 2, measure: es => Math.min(1, es.filter(e => e.type !== 'activity').length) + Math.min(1, es.filter(e => e.type === 'activity').length) },
  { id: 'hard', text: () => 'Una sesión que se sienta «duro» o «muy duro»', target: () => 1, measure: es => es.filter(e => e.effort >= 4).length },
  { id: 'days', text: () => 'Muévete 3 días distintos', target: () => 3, measure: es => new Set(es.map(e => localISO(e.date))).size },
  { id: 'kcal', text: () => 'Quema ≈ 500 kcal estimadas', target: () => 500, measure: (es, pid) => Math.round(es.reduce((a, e) => a + ((e.kcal && e.kcal[pid]) || 0), 0)) },
];
export function challengeFor(wk, goal = 3) {
  const c = CHALLENGES[fnvN('reto' + Math.round(wk / WEEK)) % CHALLENGES.length];
  return { id: c.id, text: c.text(goal), target: c.target(goal) };
}
export function challengeProgress(ch, weekEntries, pid) {
  const c = CHALLENGES.find(x => x.id === ch.id), es = (weekEntries || []).filter(e => !(e.partial && (e.secs || 0) < 180));
  const cur = c ? c.measure(es, pid) : 0;
  return { cur: Math.min(cur, ch.target), done: cur >= ch.target };
}

// ── equipo recomendado a medida que sube de nivel (la app le va pidiendo mejores herramientas)
// have(loads): lo detecta solo con las cargas del perfil; si no, «Ya lo tengo» lo marca a mano (profile.gear[id]).
export const GEAR = [
  { lvl: 3, id: 'db5', name: 'Mancuernas de 5 kg', why: 'Para sentadilla, peso muerto y hip thrust: con 3 kg las piernas dejan de cansarse pronto. Las de 3 kg quedan para brazos y hombros.', have: L => (L.dumbbellKg || 0) >= 5 },
  { lvl: 5, id: 'minibands', name: 'Set de mini bandas (3 tensiones)', why: 'Una banda más fuerte vuelve a exigirle al glúteo medio, el que da forma a la cadera.', have: L => L.miniBand === 'fuerte' },
  { lvl: 6, id: 'kb8', name: 'Kettlebell de 8 kg', why: 'Abre el swing, la sentadilla sumo y el peso muerto con kettlebell: mucho gasto de energía en poco tiempo.', have: L => (L.kettlebellKg || 0) >= 8 },
  { lvl: 8, id: 'db8', name: 'Mancuernas de 8 kg', why: 'El siguiente salto para piernas y glúteos: vuelve a las 10–12 repeticiones que cuestan.', have: L => (L.dumbbellKg || 0) >= 8 },
  { lvl: 10, id: 'bandstrong', name: 'Banda larga más fuerte', why: 'Remo, face-pull y press con banda vuelven a exigir: espalda y hombros más firmes.', have: L => L.band === 'fuerte' },
  { lvl: 12, id: 'kb12', name: 'Kettlebell de 12 kg', why: 'Swings más potentes: es de lo que más quema en menos tiempo.', have: L => (L.kettlebellKg || 0) >= 12 },
  { lvl: 14, id: 'adjustable', name: 'Mancuernas ajustables (hasta 15–20 kg)', why: 'Un solo par para todo: sube el peso de a poco sin llenar la casa de mancuernas.', have: L => (L.dumbbellKg || 0) >= 12 },
];
export const gearState = (profile, level) => GEAR.map(g => ({ ...g, unlocked: level >= g.lvl, owned: !!((profile.gear || {})[g.id]) || g.have(profile.loads || {}) }));
// la recomendación vigente: la primera desbloqueada que aún no tiene
export const gearNow = (profile, level) => gearState(profile, level).find(g => g.unlocked && !g.owned) || null;
