// Estado persistente en el dispositivo (localStorage). Sin servidor ni cuentas.
import { DEFAULT_PLANS } from '../data/plans.js';
import { entriesOf, replayMilestones } from './progress.js';
import { fnv } from './levels.js';
import { cleanReminder } from './health.js';

const KEY = 'ptw.state.v1';   // no cambiar: el esquema se versiona con `state.version`
export const VERSION = 10;    // 2 = perfiles (v1.4) · 3 = tema/apariencia, meta semanal, hápticos (v1.5) · 4 = calorías, cuerpo, hitos (v1.6) · 5 = recordatorios por perfil y Salud (v1.8) · 6 = aro: ejercicios separados (v1.11) · 7 = aro: seis posiciones quietas (v1.12) · 8 = nombres espaciales, planes destacados (★) y ajustes tras entrenar (v1.16) · 9 = nombres por letra: A abdomen, B brazos, P piernas/glúteos, C cuerpo completo, M movilidad (v1.20) · 10 = planes v1.27 (multiarticulares, escalera, finales), rotación de ejercicios, hitos nuevos (v1.27)

export const DEFAULT_SETTINGS = {
  foodTips: true,       // v1.28: hábito de alimentación «1 % mejor» en Inicio
  name: 'Anita',
  sound: true,
  volume: 0.8,
  beepLast: 3,          // pitidos en los últimos N segundos (0 = apagado)
  ignoreSilent: false,  // sonar aunque el iPhone esté en silencio
  voice: false,         // voz guía (anuncia ejercicios)
  getReady: 5,          // cuenta regresiva inicial
  transition: 10,       // pausa entre ejercicios
  switchSides: 5,       // cambio de lado
  phaseGap: 3,          // cambio de posición dentro de un ejercicio
  sectionRest: 60,      // descanso entre bloques
  roundRest: 0,         // descanso entre rondas: 0 = el de cada bloque del plan
  duoGovern: 'time',    // planes en pareja: 'time' (manda el tiempo) | 'reps' (mandan las repeticiones)
  model: 'f',           // (obsoleto desde v1.4: el modelo sale del género del perfil) se conserva por compatibilidad
  lastBackup: null,
  repsMode: 'manual',   // 'manual' (botón Hecho) | 'auto' (temporizado)
  secsPerRep: 3,
  repSecondsEstimate: 30,  // estimación (solo para calcular la duración total)
  wakeLock: true,
  animate: true,        // alterna posición 1 ↔ 2 como animación
  animSpeed: 1.6,       // segundos por posición
  theme: 'auto',        // 'auto' (rosa si el perfil activo es mujer, estándar si es hombre) | 'rosa' | 'estandar'
  appearance: 'auto',   // modo claro/oscuro: 'auto' | 'light' | 'dark'
  weeklyGoal: 3,        // sesiones por semana
  haptics: true,        // vibración breve (Android; iOS Safari la ignora)
  kcalCorrected: true,  // calorías: corrige el MET con el metabolismo en reposo (Mifflin); apagado = fórmula estándar
  kcalLoad: true,       // calorías: pequeño ajuste por la carga de mancuernas/kettlebell del perfil
  reminders: { on: false, days: [1, 3, 5], time: '19:00' }, // (obsoleto desde v1.8: los recordatorios son por perfil, `profile.reminders`)
  healthShortcut: false,   // v1.8: la usuaria marcó que instaló el Atajo «Entrena» (no se puede detectar desde la web)
  healthLog: false,        // v1.8: ofrecer «Guardar en Salud» al terminar un entrenamiento
  playlists: [],           // v1.18: playlists de Spotify propias [{id, name, url}] (se muestran antes de las sugeridas)
  reminderOffer: false,    // v1.8: la oferta amable de recordatorios (tras la 2.ª sesión) ya se mostró y se descartó
};

const clone = o => JSON.parse(JSON.stringify(o));
export const newProfile = (id, name, gender) => ({ id, name, gender, weights: [], reminders: cleanReminder(null), loads: { dumbbellKg: 0, kettlebellKg: 0, band: 'media', miniBand: 'media' } });
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// v1 → v2: perfiles. Perfil 1 sale de settings.model/name; perfil 2 = pareja (del primer plan en pareja, si existe).
function migrate(s) {
  if (!Array.isArray(s.profiles) || !s.profiles.length) {
    const g1 = s.settings.model === 'm' ? 'm' : 'f', nm = (s.settings.name || '').trim();
    const duo = s.plans.find(p => p.mode === 'duo' && Array.isArray(p.people) && p.people[1] && p.people[1].name !== undefined);
    const q = duo ? duo.people[1] : null;
    s.profiles = [newProfile('p1', nm && nm !== 'Anita' ? nm : (g1 === 'f' ? 'Anita' : 'Perfil 1'), g1),
      newProfile('p2', (q && q.name && String(q.name).trim()) || 'Pareja', q && q.model === 'f' ? 'f' : 'm')];
  }
  s.profiles.forEach(pr => { pr.gender = pr.gender === 'm' ? 'm' : 'f'; pr.weights = pr.weights || []; pr.loads = { ...newProfile('', '', 'f').loads, ...(pr.loads || {}) }; });
  if (!s.profiles.some(p => p.id === s.activeProfile)) s.activeProfile = s.profiles[0].id;
  const [a, b] = s.profiles;
  s.plans.forEach(p => { if (p.mode === 'duo' && !(p.people && p.people.length === 2 && p.people.every(x => x && x.profile))) p.people = [{ profile: a.id }, { profile: (b || a).id }]; });
}

// v2 → v3: antes `theme` era 'auto'|'light'|'dark' (modo); ahora `theme` es el tema visual y `appearance` el modo.
function migrateSettings(st) {
  if (st.theme === 'light' || st.theme === 'dark') { st.appearance = st.theme; st.theme = 'auto'; }
  if (!['auto', 'rosa', 'estandar'].includes(st.theme)) st.theme = 'auto';
  if (!['auto', 'light', 'dark'].includes(st.appearance)) st.appearance = 'auto';
  st.weeklyGoal = Math.min(7, Math.max(1, Math.round(+st.weeklyGoal) || 3));
  st.haptics = st.haptics !== false;
  st.kcalCorrected = st.kcalCorrected !== false; st.kcalLoad = st.kcalLoad !== false;
  st.reminders = { ...DEFAULT_SETTINGS.reminders, ...(st.reminders || {}) };
}

// v3 → v4: meta semanal por perfil (copia la de Ajustes) y hitos ya logrados (se recalculan en silencio con el historial,
// para que lo antiguo no aparezca como «nuevo»). Idempotente: solo rellena lo que falta.
function migrateProgress(s) {
  const first = s.profiles[0].id;
  s.profiles.forEach(pr => {
    const g = Math.round(+pr.weeklyGoal);
    pr.weeklyGoal = g >= 1 && g <= 7 ? g : s.settings.weeklyGoal;
    if (!pr.milestones || typeof pr.milestones !== 'object') pr.milestones = replayMilestones(entriesOf(s.history, pr.id, first), pr.id, pr.weeklyGoal);
    pr.weights = (pr.weights || []).filter(w => w && w.kg > 0 && w.date);
  });
}

// v4 → v5: recordatorios por perfil (el perfil 1 hereda `settings.reminders`, que antes no se usaba). Idempotente.
function migrateReminders(s) {
  s.profiles.forEach((pr, i) => { pr.reminders = cleanReminder(pr.reminders || (i === 0 ? s.settings.reminders : null)); });
}

// v5 → v6 (v1.11): el aro se separó en ejercicios propios. Antes `ring-adductor-lift` (aprieta + torso arriba) y `ring-legs-side`
// (piernas arriba + lateral) eran un solo movimiento de dos fases; ahora son ring-squeeze + ring-adductor-lift y ring-legs-up +
// ring-legs-side, cada uno con su dosis por defecto. Solo se convierten los items sin dosis propia o con la dosis antigua de
// fases (una dosis de repeticiones/tiempo elegida por la usuaria se respeta). En planes en pareja se divide solo si ambos
// lados son del mismo tipo; si no, solo se cambia la dosis antigua por la nueva. No toca el historial.
const RING_SPLIT = { 'ring-adductor-lift': 'ring-squeeze', 'ring-legs-side': 'ring-legs-up' };   // movimiento antiguo → el ejercicio que se agrega antes
const oldRingDose = it => it && RING_SPLIT[it.move] && (!it.dose || it.dose.type === 'phases');
function migrateRing(s) {
  for (const p of s.plans) for (const sec of (p.sections || [])) {
    if (!Array.isArray(sec.items)) continue;
    const out = [];
    for (const it of sec.items) {
      const a = oldRingDose(it), b = it && it.b && oldRingDose(it.b);
      if (!a && !b) { out.push(it); continue; }
      const duo = !!(it.b);
      if (duo && !(a && b && it.move === it.b.move)) {      // pareja con lados distintos: solo se quita la dosis de fases
        const c = clone(it); if (a) delete c.dose; if (b) delete c.b.dose; out.push(c); continue;
      }
      const first = clone(it), second = clone(it);
      for (const c of [first, second]) { delete c.dose; if (c.b) delete c.b.dose; }
      first.move = RING_SPLIT[it.move]; if (first.b) first.b.move = RING_SPLIT[it.b.move];
      out.push(first, second);
    }
    sec.items = out;
  }
}

// v6 → v7 (v1.12): el aro pasa a seis posiciones quietas (las fotos de referencia): tumbada, sobre antebrazos, piernas a 45°,
// piernas arriba, lateral abajo y lateral arriba. Solo se reemplaza en el bloque B3 de «Dynamic Reset 3×3» si todavía tiene
// EXACTAMENTE los cuatro ejercicios del aro por defecto (sin dosis propia) uno tras otro; si la usuaria lo editó, no se toca.
const RING4 = ['ring-squeeze', 'ring-adductor-lift', 'ring-legs-up', 'ring-legs-side'];
const ringHold = (move, perSide) => ({ move, dose: { type: 'time', secs: 20, ...(perSide ? { perSide: true } : {}), note: 'aprieta y suelta al ritmo de la respiración' } });
export const RING6 = () => [ringHold('ring-squeeze'), ringHold('ring-adductor-lift'), ringHold('ring-legs-45'), ringHold('ring-legs-up'), ringHold('ring-side-low', true), ringHold('ring-legs-side', true)];
function migrateRing6(s) {
  for (const p of s.plans) {
    if (p.id !== 'dynamic-reset-3x3') continue;
    for (const sec of (p.sections || [])) {
      if (sec.id !== 'B3' || !Array.isArray(sec.items)) continue;
      const it = sec.items;
      const at = it.findIndex((x, i) => RING4.every((m, j) => it[i + j] && JSON.stringify(it[i + j]) === JSON.stringify({ move: m })));
      if (at < 0) continue;
      it.splice(at, 4, ...RING6());
      if (sec.rounds === 3 && sec.rest === 45 && sec.gap === 5) sec.rounds = 2;   // seis posiciones de 20 s: dos vueltas bastan
    }
  }
}

// v7 → v8 (v1.16): los planes incluidos se renombran (el id no cambia). La copia guardada solo se renombra si el nombre sigue siendo
// el original (si la usuaria lo cambió, no se toca); el subtítulo viejo pasa al nuevo solo si tampoco lo editó.
const OLD_NAMES = {
  'dynamic-reset-3x3': ['Dynamic Reset 3×3', 'Postura, hombro protegido y fuerza'],
  'cuerpo-completo-20': ['Cuerpo completo 20 min', 'Peso corporal, sin implementos'],
  'gluteos-piernas-bandas': ['Glúteos y piernas con bandas', 'Mini banda, glúteo medio y mayor'],
  'tren-superior-mancuernas': ['Tren superior con mancuernas', 'Amigable con el hombro'],
  'core-postura': ['Core y postura', 'Abdomen profundo y espalda alta'],
  'movilidad-10': ['Movilidad 10 min', 'Caderas, columna y hombros'],
};
// v1.20: nombres con letra según el foco (A abdomen, B brazos, P piernas/glúteos, C cuerpo completo, M movilidad).
// Se renombra por id y solo si la copia guardada conserva el nombre por defecto anterior (Andrómeda ↔ Polaris se intercambian).
const NAMES_V16 = { 'core-postura': 'Polaris', 'andromeda': 'Andrómeda', 'tren-superior-mancuernas': 'Lyra', 'movilidad-10': 'Luna',
  fobos: 'Fobos', deimos: 'Deimos', europa: 'Europa', io: 'Ío', titan: 'Titán' };
function migrateLetterNames(s) {
  for (const p of s.plans) {
    const old = NAMES_V16[p.id], def = DEFAULT_PLANS.find(d => d.id === p.id);
    if (old && def && p.name === old) p.name = def.name;
  }
}
function migrateNames(s) {
  for (const p of s.plans) {
    const old = OLD_NAMES[p.id], def = DEFAULT_PLANS.find(d => d.id === p.id);
    if (!old || !def || p.name !== old[0]) continue;
    p.name = def.name;
    if (p.subtitle === old[1]) p.subtitle = def.subtitle;
  }
}
// Destacados (★): `plan.starred` (boolean) + `state.starOrder` (ids en el orden de la rotación). Idempotente: solo rellena lo que falta.
// Los planes incluidos usan su valor por defecto; los propios de la usuaria nacen destacados.
function migrateStars(s) {
  s.plans.forEach(p => { if (typeof p.starred !== 'boolean') { const d = DEFAULT_PLANS.find(x => x.id === p.id); p.starred = d ? !!d.starred : true; } });
  const order = (Array.isArray(s.starOrder) ? s.starOrder : []).filter(id => s.plans.some(p => p.id === id));
  const first = ['dynamic-reset-3x3', 'andromeda', 'via-lactea'];   // la rotación de Anita: Orión → Polaris (id andromeda) → Vía Láctea
  [...first.filter(id => s.plans.some(p => p.id === id)), ...s.plans.map(p => p.id)].forEach(id => { if (!order.includes(id)) order.push(id); });
  s.starOrder = order;
  if (!s.adjust || typeof s.adjust !== 'object') s.adjust = { dismissed: {} };
  if (!s.adjust.dismissed) s.adjust.dismissed = {};
}

// Planes rápidos (lunas, v1.18): las copias guardadas de planes incluidos que ahora son `quick` (p. ej. Luna) reciben la marca. Idempotente.
function migrateQuick(s) {
  let ch = false;
  s.plans.forEach(p => { const d = DEFAULT_PLANS.find(x => x.id === p.id); if (d && d.quick && p.quick === undefined) { p.quick = true; ch = true; } });
  return ch;
}


// v9 → v10 (v1.27): los planes incluidos cambian (calentamientos de 2 min, finales que queman, multiarticulares, escalera).
// La copia guardada se actualiza sola SOLO si sus bloques siguen idénticos a los de la v1.26 (huella abajo); si la usuaria los
// editó (o aceptó un ajuste), no se toca: se marca `updateAvailable` y el detalle del plan ofrece «Actualizar» o «Mantener la mía».
const FP_V126 = {"dynamic-reset-3x3": "ausnce", "cuerpo-completo-20": "r7yfab", "gluteos-piernas-bandas": "1chuu6c", "tren-superior-mancuernas": "hm5gic", "core-postura": "1t6diw9", "movilidad-10": "1fncr3a", "andromeda": "i79dhl", "via-lactea": "1x1g2j6", "fobos": "1ixkxpe", "deimos": "45p9q6", "europa": "1ct00an", "io": "2ui46", "titan": "ldjxzj"};
const SUB_V126 = { 'dynamic-reset-3x3': 'Dynamic Reset 3×3 · postura y hombro', 'cuerpo-completo-20': 'Cuerpo completo 20 min', 'gluteos-piernas-bandas': 'Glúteos y piernas con bandas',
  'tren-superior-mancuernas': 'Tren superior con mancuernas', 'core-postura': 'Core y postura', andromeda: 'Glúteos, pecho y cintura · 3 rondas', titan: 'Cuerpo completo sin implementos · 12 min' };
const CHANGED_V10 = ['dynamic-reset-3x3', 'cuerpo-completo-20', 'gluteos-piernas-bandas', 'tren-superior-mancuernas', 'core-postura', 'andromeda', 'via-lactea', 'titan'];
export const planPrint = p => fnv(JSON.stringify(p.sections));
function migratePlansV10(s) {
  for (const p of s.plans) {
    if (!CHANGED_V10.includes(p.id)) continue;
    const def = DEFAULT_PLANS.find(d => d.id === p.id); if (!def) continue;
    if (planPrint(p) === FP_V126[p.id]) {
      p.sections = clone(def.sections); p.goal = def.goal; p.frequency = def.frequency;
      if (!SUB_V126[p.id] || p.subtitle === SUB_V126[p.id]) p.subtitle = def.subtitle;
      // Casiopea pasa a ser el circuito multiarticular (idea de Anita): entra en la rotación de destacados
      if (p.id === 'cuerpo-completo-20' && !p.starred) { p.starred = true; s.starOrder = (s.starOrder || []).filter(x => x !== p.id); const k = s.starOrder.indexOf('andromeda'); s.starOrder.splice(k >= 0 ? k + 1 : s.starOrder.length, 0, p.id); }
    } else p.updateAvailable = 10;
  }
  if (!s.rotation || typeof s.rotation !== 'object') s.rotation = {};
  s.rotation = { cur: {}, rejected: {}, tried: {}, last: {}, ...s.rotation };
}
// estado de la rotación (idempotente)
function ensureRotation(s) { if (!s.rotation || typeof s.rotation !== 'object') s.rotation = {}; ['cur', 'rejected', 'tried', 'last'].forEach(k => { if (!s.rotation[k] || typeof s.rotation[k] !== 'object') s.rotation[k] = {}; }); }
// hitos nuevos de la v1.27: se registran en silencio con el historial (para que lo antiguo no aparezca como «nuevo»)
function migrateMilestonesV10(s) {
  const first = s.profiles[0].id;
  s.profiles.forEach(pr => { const have = pr.milestones || (pr.milestones = {}); const re = replayMilestones(entriesOf(s.history, pr.id, first), pr.id, pr.weeklyGoal || 3); Object.entries(re).forEach(([id, d]) => { if (!have[id]) have[id] = d; }); });
}

function initial() {
  return { version: VERSION, settings: { ...DEFAULT_SETTINGS }, plans: clone(DEFAULT_PLANS), activePlanId: DEFAULT_PLANS[0].id, history: [], hiddenBuiltins: [] };
}

export const store = {
  state: null,
  load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || !Array.isArray(s.plans)) s = initial();
    s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
    const settingsOld = (s.version || 1) < VERSION;
    migrateSettings(s.settings);
    s.history = s.history || [];
    s.hiddenBuiltins = s.hiddenBuiltins || [];
    s.plans.forEach(p => { if (!p.mode) p.mode = 'solo'; });
    const migrated = settingsOld || !Array.isArray(s.profiles);
    if (migrated) migrate(s);
    const needProgress = s.profiles.some(pr => !pr.milestones || !(pr.weeklyGoal >= 1));
    if (needProgress) migrateProgress(s);
    if (s.profiles.some(pr => !pr.reminders)) migrateReminders(s);
    const ringOld = (s.version || 1) < 6;
    if (ringOld) migrateRing(s);
    const ring6Old = (s.version || 1) < 7;
    if (ring6Old) migrateRing6(s);
    const namesOld = (s.version || 1) < 8;
    if (namesOld) migrateNames(s);
    const lettersOld = (s.version || 1) < 9;
    if (lettersOld && !namesOld) migrateLetterNames(s);
    const v10Old = (s.version || 1) < 10;
    if (v10Old && s.version) { migratePlansV10(s); migrateMilestonesV10(s); }
    s.version = VERSION;
    // agrega planes nuevos que vengan con la app (sin pisar los editados)
    for (const p of DEFAULT_PLANS) if (!s.plans.some(x => x.id === p.id) && !s.hiddenBuiltins.includes(p.id)) s.plans.push(clone(p));
    const starsOld = namesOld || s.plans.some(p => typeof p.starred !== 'boolean') || !Array.isArray(s.starOrder) || !s.adjust;
    migrateStars(s);
    const quickCh = migrateQuick(s);
    ensureRotation(s);
    if (!s.plans.some(p => p.id === s.activePlanId)) s.activePlanId = s.plans[0] ? s.plans[0].id : null;
    this.state = s;
    if (migrated || needProgress || ringOld || ring6Old || starsOld || quickCh || lettersOld || v10Old) this.save();
    return s;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) { console.warn(e); } },
  profile(id) { return this.state.profiles.find(p => p.id === id) || this.state.profiles[0]; },
  get active() { return this.profile(this.state.activeProfile); },
  plan(id) { return this.state.plans.find(p => p.id === id); },
  restoreBuiltin(id) {
    const orig = DEFAULT_PLANS.find(p => p.id === id); if (!orig) return;
    const i = this.state.plans.findIndex(p => p.id === id);
    const keep = i >= 0 ? this.state.plans[i].starred : undefined;
    if (i >= 0) this.state.plans[i] = clone(orig); else this.state.plans.push(clone(orig));
    if (typeof keep === 'boolean') this.state.plans[i >= 0 ? i : this.state.plans.length - 1].starred = keep;
    migrateStars(this.state); this.save();
  },
  // planes destacados en el orden de la rotación
  starred() {
    const s = this.state, ids = [...s.starOrder, ...s.plans.map(p => p.id)].filter((id, i, a) => a.indexOf(id) === i);
    return ids.map(id => s.plans.find(p => p.id === id)).filter(p => p && p.starred);
  },
  setStar(id, on) {
    const s = this.state, p = s.plans.find(x => x.id === id); if (!p) return;
    p.starred = !!on; s.starOrder = s.starOrder.filter(x => x !== id); s.starOrder.push(id);
    this.save();
  },
  isBuiltin(id) { return DEFAULT_PLANS.some(p => p.id === id); },
  exportJSON() { return JSON.stringify({ app: 'pt-homeworkouts', exportedAt: new Date().toISOString(), ...this.state }, null, 2); },
  importJSON(txt) {
    const d = JSON.parse(txt);
    if (!Array.isArray(d.plans)) throw new Error('Archivo no válido');
    this.state = { version: Number.isInteger(d.version) && d.version >= 1 && d.version <= VERSION ? d.version : 1, settings: { ...DEFAULT_SETTINGS, ...d.settings }, plans: d.plans, activePlanId: d.activePlanId, history: d.history || [], hiddenBuiltins: d.hiddenBuiltins || [], profiles: d.profiles, activeProfile: d.activeProfile, starOrder: d.starOrder, adjust: d.adjust, rotation: d.rotation };
    this.save(); this.load();
  },
  // Pide al navegador no borrar los datos (Safari puede borrar datos de sitios no usados en 7 días;
  // la app instalada en la pantalla de inicio no tiene ese límite).
  async persist() {
    try { if (navigator.storage && navigator.storage.persist) { const already = await navigator.storage.persisted(); return already || await navigator.storage.persist(); } } catch (e) { }
    return false;
  },
  reset() { localStorage.removeItem(KEY); this.load(); this.save(); },
};

export const uid = () => Math.random().toString(36).slice(2, 9);
export { clone };
