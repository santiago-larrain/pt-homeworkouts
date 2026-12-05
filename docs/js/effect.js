// Efecto del entrenamiento (estimación). Funciones puras, sin DOM ni estado: ver project/TRAINING_EFFECT.md.
// Dos puntajes de 0,0 a 5,0, al estilo del «Training Effect» de los relojes deportivos, pero calculados con los
// datos del ejercicio (tiempo, MET, descansos, repeticiones reales, esfuerzo percibido) y NO con el pulso:
//   · Fuerza (anaeróbico): trabajo de resistencia = tiempo bajo carga × intensidad (MET) × densidad (trabajo / (trabajo + descanso)).
//   · Cardio (aeróbico):   trabajo continuo de intensidad moderada o más = minutos activos × intensidad (MET) × continuidad.
// Es una escala RELATIVA y orientativa (no mide fisiología); siempre se muestra como estimación.
import { ACTIVITY_BY_ID, activityMet } from './calories.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round1 = n => Math.round(n * 10) / 10;

// ── constantes (heurísticas propias; ver el documento para el origen de cada una)
export const STR_MET_FLOOR = 2.0, STR_MET_SPAN = 2.5;          // peso de fuerza de un movimiento: (MET − 2) / 2,5, acotado a 0–1
export const STR_GROUP = { movilidad: 0, elongacion: 0, cardio: 0.6 };   // el resto de grupos pesa 1
export const STR_X0 = 10;                                      // minutos-equivalentes de carga para llegar a ≈ 3,2 (5·(1 − e^(−1)) = 3,2)
export const DENSITY_MIN = 0.3;
export const NEAR_FAIL_MAX = 0.2;                              // las series cerca del fallo suman hasta +20 %
export const AER_MET_FLOOR = 2.0, AER_MET_SPAN = 5.0;          // peso aeróbico: (MET − 2) / 5 (≥ 7 MET = vigoroso, ACSM = peso 1)
export const AER_GROUP = { cardio: 1.25, piernas: 1, gluteos: 1, movilidad: 0.2, elongacion: 0.2 };   // el resto de grupos: 1
export const AER_GROUP_DEFAULT = 1, AER_W_MAX = 1.3;       // el peso aeróbico pasa de 1 hasta 1,3 (≈ 8,5 MET) para distinguir lo intenso de lo moderado
export const AER_X0 = 24;                                      // minutos-equivalentes vigorosos para llegar a ≈ 3,2
export const EFFORT_STEP = 0.075;                              // esfuerzo 1…5 → ×0,85 … ×1,15 (3 = ×1)
// Peso de fuerza de las actividades registradas (casi nulo: son cardio); yoga y natación trabajan algo la resistencia muscular
export const ACT_STR = { bici: 0.04, caminata: 0.02, correr: 0.05, natacion: 0.08, yoga: 0.1, otra: 0.05 };
export const INT_MULT = { suave: 0.7, moderada: 1, intensa: 1.3 };

export const EFFORT_LABELS = ['Muy fácil', 'Fácil', 'Normal', 'Duro', 'Muy duro'];
export const effortFactor = e => (e >= 1 && e <= 5 ? 1 + EFFORT_STEP * (Math.round(e) - 3) : 1);
const sat = (x, x0) => 5 * (1 - Math.exp(-Math.max(0, x) / x0));

// Etiquetas por rango (como el Training Effect de Garmin/Firstbeat): 0–0,9 · 1–1,9 · 2–2,9 · 3–3,9 · 4–4,9 · 5
export function effectLabel(v) {
  const r = round1(v);
  return r >= 5 ? 'Exigente' : r >= 4 ? 'Mejora mucho' : r >= 3 ? 'Mejora' : r >= 2 ? 'Mantiene' : r >= 1 ? 'Recuperación' : 'Sin efecto';
}

const strWeight = (met, group) => clamp(((met > 0 ? met : 3.5) - STR_MET_FLOOR) / STR_MET_SPAN, 0, 1) * (group in STR_GROUP ? STR_GROUP[group] : 1);
const aerWeight = (met, group) => clamp(((met > 0 ? met : 3.5) - AER_MET_FLOOR) / AER_MET_SPAN, 0, AER_W_MAX) * (group in AER_GROUP ? AER_GROUP[group] : AER_GROUP_DEFAULT);

// Qué tan cerca del fallo quedaron las series con repeticiones: 0 = llegó al máximo (o más), 1 = muy por debajo del mínimo.
// sets: [{ n, min, max }] con las repeticiones REALES (n) y el rango de la dosis.
export function nearFailure(sets) {
  const s = (sets || []).filter(x => x && x.n >= 0 && x.max > 0);
  if (!s.length) return 0;
  return s.reduce((a, x) => a + clamp((x.max - x.n) / (Math.max(1, x.max - x.min) + 2), 0, 1), 0) / s.length;
}

// Sesión de fuerza/circuito. input:
//   moveSecs { idMovimiento: segundos de trabajo }   secs: tiempo activo total de la sesión (incluye descansos)
//   sets [{n, min, max}]: repeticiones reales (opcional)   effort 1..5 (opcional)
// lookup(id) → { met, group }.   Devuelve { str, aer, density, workSecs } (con 1 decimal).
export function sessionEffect({ moveSecs, secs, sets, effort }, lookup) {
  let work = 0, strMin = 0, aerMin = 0;
  Object.entries(moveSecs || {}).forEach(([id, t]) => {
    if (!(t > 0)) return;
    const m = (lookup && lookup(id)) || {}, g = m.group || m.category;
    work += t; strMin += t * strWeight(m.met, g) / 60; aerMin += t * aerWeight(m.met, g) / 60;
  });
  const total = Math.max(secs || 0, work), density = total > 0 ? clamp(work / total, DENSITY_MIN, 1) : 0;
  const ef = effortFactor(effort), boost = 1 + NEAR_FAIL_MAX * nearFailure(sets);
  const str = sat(strMin * density * boost * ef, STR_X0);
  const aer = sat(aerMin * density * ef, AER_X0);
  return { str: round1(str), aer: round1(aer), density: round1(density * 100) / 100, workSecs: Math.round(work) };
}

// Actividad registrada a mano (bici, caminata…): casi todo es aeróbico.  act: { activity, intensity, secs, km }
export function activityEffect(act, effort) {
  const mins = Math.max(0, (act.secs || 0) / 60), a = ACTIVITY_BY_ID[act.activity] || ACTIVITY_BY_ID.otra;
  const met = activityMet({ activity: act.activity, intensity: act.intensity, km: act.km, mins }), ef = effortFactor(effort);
  const aerMin = mins * clamp((met - AER_MET_FLOOR) / AER_MET_SPAN, 0, AER_W_MAX);
  const strMin = mins * (ACT_STR[a.id] ?? 0.05) * (INT_MULT[act.intensity] || 1);
  return { str: round1(sat(strMin * ef, STR_X0)), aer: round1(sat(aerMin * ef, AER_X0)), met };
}

// Efecto de una entrada del historial (sin guardar o antigua): usa `effect` si existe; si no, lo recalcula con lo que haya.
// pid: perfil del que se quiere el efecto.
export function entryEffect(h, pid, lookup) {
  if (!h) return null;
  if (h.effect && typeof h.effect.str === 'number') return h.effect;
  if (h.type === 'activity') return activityEffect(h, h.effort);
  const ms = h.moveSecs && (h.moveSecs[pid] || h.moveSecs[Object.keys(h.moveSecs)[0]]);
  if (!ms || !Object.keys(ms).length) return null;
  const { str, aer } = sessionEffect({ moveSecs: ms, secs: h.secs, effort: h.effort }, lookup);
  return { str, aer };
}

// Resumen semanal: la sesión más exigente cuenta completa y las demás aportan un 15 % de su valor (rendimientos decrecientes). Máx. 5,0.
export const WEEK_EXTRA = 0.15;
export function weekEffect(effects) {
  const fold = key => {
    const v = effects.map(e => (e && e[key]) || 0).sort((a, b) => b - a);
    if (!v.length) return 0;
    return round1(Math.min(5, v[0] + WEEK_EXTRA * v.slice(1).reduce((a, b) => a + b, 0)));
  };
  return { str: fold('str'), aer: fold('aer'), n: effects.length };
}
