// Rotación de ejercicios (v1.27): cada vez que se entrena un plan, se propone cambiar UN ejercicio por otro compatible
// («novedad de hoy»). Al terminar se pregunta si se queda en el plan. Funciones puras (sin DOM ni estado global).
//
// Compatibilidad (por qué un cambio está «bien elegido»):
// 1. Patrón de movimiento: el nuevo comparte el patrón principal del original (sentadilla ↔ sentadilla) o es un combinado que
//    lo contiene (zancada → zancada con curl, bisagra → peso muerto con remo, empuje → puente con press).
// 2. El bloque no pierde su equilibrio: en un circuito/superserie no se repite un patrón que ya cubre otro ejercicio del bloque.
// 3. Mismo foco: comparte al menos un músculo en foco o el patrón principal.
// 4. Implementos que tiene (los del plan + los de su perfil) y nivel ≤ nivel del original + 1 (nivel 3 solo desde el nivel de
//    usuaria 4: los movimientos más exigentes se «desbloquean»).
// 5. No está ya en el plan, no lo rechazó dos veces y tiene animación.
// Se prefiere lo que más suma a su objetivo (multiarticular, más gasto: MET) y lo que no ha probado hace tiempo.

// patrones por movimiento: el primero es el principal
export const PATTERNS = {
  // piernas
  'goblet-squat': ['squat'], 'bodyweight-squat': ['squat'], 'chair-squat': ['squat'], 'kb-sumo-squat': ['squat'], 'wall-sit': ['squat'],
  'band-squat-row': ['squat', 'pull'], 'db-thruster': ['squat', 'press', 'cardio'], 'squat-jump': ['squat', 'cardio'],
  'reverse-lunge': ['lunge'], 'split-squat': ['lunge'], 'lateral-lunge': ['lunge'], 'step-up': ['lunge'], 'lunge-curl': ['lunge', 'arms'], 'lunge-twist': ['lunge', 'rotation'],
  'b-stance-rdl': ['hinge'], 'kb-deadlift': ['hinge'], 'db-rdl': ['hinge'], 'rdl-row': ['hinge', 'pull'], 'kb-swing': ['hinge', 'cardio'], 'db-swing': ['hinge', 'cardio'],
  'glute-bridge': ['bridge'], 'single-leg-bridge': ['bridge'], 'banded-bridge': ['bridge', 'abduct'], 'ring-bridge': ['bridge'], 'hip-thrust': ['bridge'], 'bridge-press': ['bridge', 'push'],
  'donkey-kick': ['abduct'], 'fire-hydrant': ['abduct'], 'clamshell': ['abduct'], 'side-lying-leg-raise': ['abduct'], 'monster-walk': ['abduct'], 'band-walk-curl': ['abduct', 'arms'],
  'calf-raise': ['calf'],
  // tren superior
  'floor-press': ['push'], 'incline-pushup': ['push'], 'knee-pushup': ['push'], 'floor-fly': ['push'], 'band-chest-press': ['push'], 'ring-chest-press': ['push'],
  'db-shoulder-press': ['press'], 'lateral-raise': ['press'], 'kb-halo': ['press'],
  'bent-over-row': ['pull'], 'one-arm-row-chair': ['pull'], 'band-row': ['pull'], 'reverse-fly': ['pull'], 'db-pullover': ['pull'], 'face-pull': ['pull', 'cuff'], 'band-pull-apart': ['pull', 'cuff'],
  'band-external-rotation': ['cuff'],
  'biceps-curl': ['arms'], 'hammer-curl': ['arms'], 'overhead-triceps-ext': ['arms'], 'band-triceps-pushdown': ['arms'],
  // core
  'dead-bug': ['core'], 'plank': ['core'], 'curl-up': ['core'], 'reverse-crunch': ['core'], 'toe-taps': ['core'], 'bird-dog': ['core'], 'plank-shoulder-tap': ['core', 'rotation'],
  'side-plank-knee': ['oblique'], 'side-plank-hip-dip': ['oblique'], 'plank-hip-dip': ['oblique', 'core'], 'woodchop': ['rotation', 'squat'],
  'superman': ['back'],
  // cardio
  'march-in-place': ['cardio'], 'low-impact-skater': ['cardio', 'lunge'], 'mountain-climber-slow': ['cardio', 'core'], 'burpee': ['cardio', 'push', 'squat'], 'jumping-jack': ['cardio'],
};
// equivalencias de patrón (oblicuos y rotación son el mismo foco: la cintura)
const SAME = { oblique: ['rotation'], rotation: ['oblique'] };
const patOf = id => PATTERNS[id] || [];
const primary = id => patOf(id)[0] || null;
const has = (id, p) => patOf(id).includes(p) || (SAME[p] || []).some(q => patOf(id).includes(q));
// equipo de casa que se da por hecho
export const HOME_GEAR = ['ninguno', 'mat', 'silla', 'puerta'];
// bloques que no rotan (calentamiento, cierre, movilidad) y movimientos que no rotan (aro: posiciones fijas del método)
const QUIET_GROUPS = ['movilidad', 'elongacion'];
const fixedMove = id => /^ring-/.test(id);

function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const rnd = (seed, salt) => (hash(seed + '|' + salt) % 10000) / 10000;

// ¿se puede rotar este item? (no en calentamientos, cierres, aro, escaleras ni planes en pareja)
const LOADS = ['mancuernas', 'kettlebell', 'banda', 'mini-banda'], loaded = m => (m.equipment || []).some(e => LOADS.includes(e));
const WARM_COOL = /calent|activaci|movilidad|entrada|listos|estira|calma|descompres|cierre/i;
export function rotatable(plan, si, ii, movesById) {
  const sec = plan.sections[si], it = sec && sec.items[ii]; if (!it) return false;
  const m = movesById[it.move]; if (!m || !primary(m.id) || fixedMove(m.id)) return false;
  if (QUIET_GROUPS.includes(m.group || m.category)) return false;
  if (it.dose && it.dose.type === 'ladder') return false;
  if (WARM_COOL.test(sec.name || '')) return false; // calentamiento, movilidad y vuelta a la calma no rotan
  if (sec.kind !== 'circuit' && plan.sections.length > 1 && (si === 0 || si === plan.sections.length - 1)) return false;
  return true;
}

// la dosis del nuevo: respeta el formato del bloque (tiempo ↔ tiempo; repeticiones → la dosis por defecto del nuevo, con la nota del original)
export function adaptDose(fromDose, cand) {
  const d = fromDose || cand.dose;
  if (d && d.type === 'time') return { type: 'time', secs: d.secs, ...(cand.sided && cand.mirror ? { perSide: true } : {}), ...(d.note ? { note: d.note } : {}) };
  const nd = JSON.parse(JSON.stringify(cand.dose && (cand.dose.type === 'reps' || cand.dose.type === 'time') ? cand.dose : { type: 'reps', min: 10, max: 12 }));
  if (d && d.note) nd.note = d.note;
  return nd;
}

// candidatos compatibles para el item (si, ii), ordenados del mejor al peor
export function candidates(plan, si, ii, movesById, opts = {}) {
  const sec = plan.sections[si], it = sec.items[ii], X = movesById[it.move], px = primary(X.id);
  const inPlan = new Set(plan.sections.flatMap(s => s.items.map(i => i.move)));
  const others = sec.items.filter((_, k) => k !== ii).map(i => primary(i.move)).filter(Boolean);
  const gear = new Set([...HOME_GEAR, ...(opts.gear || [])]);
  const lvl = opts.userLevel || 1, rej = opts.rejected || {}, tried = opts.tried || {}, skip = new Set(opts.skip || []);
  const focus = new Set((X.focus || []).flatMap(n => opts.canon ? opts.canon(n) : [n]));
  const out = [];
  for (const m of Object.values(movesById)) {
    if (m.id === X.id || inPlan.has(m.id) || skip.has(m.id) || !primary(m.id) || fixedMove(m.id)) continue;
    if (opts.isReady && !opts.isReady(m.id)) continue;
    if ((rej[`${X.id}>${m.id}`] || 0) >= 2) continue;
    if (!(m.equipment || []).every(e => gear.has(e))) continue;
    if ((m.level || 1) < (X.level || 1)) continue; // nunca una regresión
    if (loaded(X) && !loaded(m) && (m.level || 1) <= (X.level || 1)) continue; // con carga → con carga (o un nivel más difícil)
    if ((m.met || 3) < (X.met || 3) * 0.8) continue; // no bajar la intensidad: un final que quema no se cambia por un calentamiento
    if ((m.level || 1) > (X.level || 1) + 1 || ((m.level || 1) >= 3 && lvl < 4)) continue;
    const pm = primary(m.id);
    const compat = pm === px || has(m.id, px) || (SAME[px] || []).includes(pm);
    if (!compat) continue;
    // equilibrio del bloque: el patrón principal nuevo no puede pisar el de otro ejercicio del bloque (salvo que ya fuera el del original)
    if (pm !== px && others.includes(pm)) continue;
    const mf = (m.focus || []).flatMap(n => opts.canon ? opts.canon(n) : [n]);
    const shared = mf.filter(n => focus.has(n)).length;
    if (!shared && pm !== px) continue;
    const t = tried[m.id] ? (Date.now() - new Date(tried[m.id]).getTime()) / 864e5 : 999;
    const score = patOf(m.id).length * 2 + (m.met || 3) / 2 + shared + Math.min(t, 60) / 30 - (rej[`${X.id}>${m.id}`] || 0) * 2 + rnd(opts.seed || '', m.id) * 1.5;
    out.push({ move: m, score });
  }
  return out.sort((a, b) => b.score - a.score).map(x => x.move);
}

// la propuesta de hoy: elige el item (el que hace más tiempo no cambia) y su mejor reemplazo
// opts.lastRot: {moveId: fecha} de la última vez que ese ejercicio del plan se propuso cambiar
export function propose(plan, movesById, opts = {}) {
  if (!plan || plan.mode === 'duo') return null;
  const slots = [];
  plan.sections.forEach((sec, si) => sec.items.forEach((it, ii) => { if (rotatable(plan, si, ii, movesById)) slots.push({ si, ii, move: it.move }); }));
  if (!slots.length) return null;
  const last = opts.lastRot || {}, skipSlots = new Set(opts.skipSlots || []);
  const ordered = slots.filter(s => !skipSlots.has(`${s.si}|${s.ii}`))
    .map(s => ({ ...s, age: last[s.move] ? new Date(last[s.move]).getTime() : 0, r: rnd(opts.seed || '', s.move) }))
    .sort((a, b) => (a.age - b.age) || (a.r - b.r));
  for (const s of ordered) {
    const c = candidates(plan, s.si, s.ii, movesById, opts)[0];
    if (c) {
      const it = plan.sections[s.si].items[s.ii];
      return { planId: plan.id, sec: s.si, idx: s.ii, from: it.move, to: c.id, dose: adaptDose(it.dose, c), fromDose: it.dose ? JSON.parse(JSON.stringify(it.dose)) : null };
    }
  }
  return null;
}

// ¿sigue siendo válida una propuesta guardada para este plan? (el plan pudo cambiar)
export function stillValid(plan, p) {
  if (!plan || !p) return false;
  const it = plan.sections[p.sec] && plan.sections[p.sec].items[p.idx];
  return !!(it && it.move === p.from && !plan.sections.some(s => s.items.some(i => i.move === p.to)));
}

// el plan de la sesión con el cambio aplicado (copia; el plan guardado no cambia hasta que diga «Mantener»)
export function applyTo(plan, p) {
  const c = JSON.parse(JSON.stringify(plan));
  const it = c.sections[p.sec].items[p.idx];
  it.move = p.to; it.dose = JSON.parse(JSON.stringify(p.dose)); it.novelty = true;
  return c;
}
