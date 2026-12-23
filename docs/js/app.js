import { MOVES as ALL_MOVES, MOVE_BY_ID, CATEGORIES, EQUIPMENT } from '../data/catalog.js';
import { DEFAULT_PLANS } from '../data/plans.js';
import { store, uid, clone, todayISO } from './store.js';
import { buildSteps, estimateSecs, repsEst, sectionEstimate, doseOf, doseText, fmtSecs, clock, isDuo, unitText } from './engine.js';
import { configure as configureAudio, unlock as unlockAudio, sfx, say } from './audio.js';
import { I } from './icons.js';
import { Animator, stillURL } from './rig/anim.js';
import { FrameAnimator, hasFrames, frameURL, frameURLs, frameCount, posFrame } from './frames.js';
import { sessionKcal, kcalText, activityKcal, ACTIVITIES, ACTIVITY_BY_ID, INTENSITIES } from './calories.js';
import { muscleLoad, muscleLoadFromMoves, topMuscles, mountMuscleMap, muscleMapSVG, muscleLegendHTML, injectMuscleMapCSS, mmDarkVars } from './musclemap.js';
import { MUSCLES, GROUPS as MUSCLE_GROUPS, canonicalMuscles } from '../data/muscles.js';
import { HEALTH, hasInstallURL, DAY_ORDER, DAY_LABEL, DAY_NAME, daysText, cleanReminder, shortcutURL, remindersPayload, importPayload, logPayload, parseHealth, healthFromSearch, buildICS, appStartURL } from './health.js';
import { SUGGESTED, SPOTIFY_PREFIX, validSpotifyURL, spotifyBadge } from './music.js';
import { drawRecap, shareRecap, monthName } from './recap.js';
import { baselineStreak, monthRecap, recentWeeks, entriesOf, localISO, streakWeeks as streakWeeksOf, weekCounts, newMilestones, MILESTONES, MILESTONE_BY_ID, statsOf } from './progress.js';
import { sessionEffect, entryEffect, weekEffect, effectLabel, effortFactor, EFFORT_LABELS } from './effect.js';
import { available as photosAvailable, putPhoto, getPhoto, deletePhoto, prune as prunePhotos } from './photos.js';
import { composeCard } from './card.js';
import { propose, stillValid, applyTo } from './rotation.js';
import { CHALLENGES, CHALLENGE_BY_ID, RECIPE_NAMES } from '../data/food.js';
import { foodOf, current, daysOf, tickedToday, doneOf, justDone, position, foodText, tick as foodTickFn, undo as foodUndoFn, skip as foodSkipFn, restart as foodRestartFn, pathOf, foodXP, foodEvents, foodStats, benefitsOf, XP_TICK, XP_DONE, XP_RECIPE } from './food.js';
import { loadPack, savePack, deletePack, packNow, packSummary } from './recipes.js';
import { edgeBack, sheetDrag } from './gestures.js';
import { xpLedger, levelOf, LEVELS, XP_RULES, challengeFor, challengeProgress, gearState, gearNow } from './levels.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// movimientos con fotogramas (los recién definidos sin animación todavía no aparecen en el catálogo, el selector ni la rotación)
const MOVES = ALL_MOVES.filter(m => hasFrames(m.id));
const S = () => store.state;
const set = () => S().settings;
const APP_VERSION = '1.36';
// ajuste al terminar: «costó» = tardó más de 1,8× lo esperado; progresión por tope de repeticiones (mancuernas: más peso desde 20)
const EFFORT_FACES = ['😌', '🙂', '😅', '😓', '🥵'];
const REPS_STRIP_MS = 4200, SLOW = 1.8, DB_CAP = 20, REPS_TOP = 30, TIME_TOP = 90;
const BADGE = ['A', '1', '2', '3', '4', '5', '6', '7', '8'];
const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

store.load();
configureAudio(set());

// ───────────────────────── navegación
const TABS = [
  { id: 'train', name: 'Entrenar', icon: I.flame, root: 'home' },
  { id: 'moves', name: 'Movimientos', icon: I.grid, root: 'catalog' },
  { id: 'history', name: 'Historial', icon: I.calendar, root: 'history' },
  { id: 'settings', name: 'Ajustes', icon: I.gear, root: 'settings' },
];
const nav = { tab: 'train', stacks: Object.fromEntries(TABS.map(t => [t.id, [{ v: t.root }]])) };
const ui = { histTab: 'act', histPid: null, bodyDraft: null, q: '', f: { g: [], e: [], l: [], m: [] }, editing: {}, cal: null, moveShow: {}, healthPid: null, mmPerson: {}, mmRange: 'week', mmCtx: {}, rq: '', rbq: {}, movesMode: (() => { try { return localStorage.getItem('ptw.movesMode') === 'recipes' ? 'recipes' : 'moves'; } catch (e) { return 'moves'; } })(), dismissedInstall: sessionStorage.getItem('ptw.noinstall') === '1', persisted: null, eqOpen: {}, eq: null };
let anim = null;

const top = () => nav.stacks[nav.tab][nav.stacks[nav.tab].length - 1];
function push(v, params = {}) { nav.stacks[nav.tab].push({ v, ...params }); render('push'); }
function back() { if (nav.stacks[nav.tab].length > 1) { nav.stacks[nav.tab].pop(); render('pop'); } }
// vistas anteriores ya pintadas, por pestaña e índice en la pila: asoman debajo al deslizar para volver
const snaps = {};
function switchTab(id) {
  if (nav.tab === id) {
    // como en iOS: en la raíz, tocar la pestaña activa sube al principio; más adentro, vuelve a la raíz
    if (nav.stacks[id].length === 1) { const el = $('#screens').firstElementChild; if (el) el.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    nav.stacks[id] = nav.stacks[id].slice(0, 1); render('pop'); return;
  }
  nav.tab = id; render();
}

// ───────────────────────── render
function render(mode) {
  destroyMaps();
  const t = top();
  const view = VIEWS[t.v](t);
  const scr = $('#screens');
  const old = scr.firstElementChild, depth = nav.stacks[nav.tab].length;
  // push: guarda la vista que queda debajo (y su scroll) · pop/swipe: vuelve al scroll que tenía
  if (mode === 'push' && old) { old.classList.remove('anim-push', 'anim-pop'); old._sc = old.scrollTop; (snaps[nav.tab] = snaps[nav.tab] || [])[depth - 2] = old; nav.stacks[nav.tab][depth - 2]._sc = old.scrollTop; }
  const prevScroll = mode === 'push' ? 0 : mode ? (t._sc || 0) : (old ? old.scrollTop : 0);
  const left = depth > 1 ? `<button class="navbtn back" data-a="back">${I.chevL}<span>${esc(view.backLabel || 'Atrás')}</span></button>` : '';
  scr.innerHTML = `<section class="screen ${mode === 'push' || mode === 'pop' ? 'anim-' + mode : ''}" data-view="${t.v}">
    <div class="navbar ${view.large ? 'is-large' : ''}"><div class="nb-left">${left}</div><div class="nb-title">${esc(view.title || '')}</div><div class="nb-right">${view.right || ''}</div></div>
    <div class="content">${view.large ? `<header class="large-title ${view.titleRight ? 'has-r' : ''}"><div class="lt-text">${view.kicker ? `<p class="kicker">${view.kicker}</p>` : ''}<h1>${esc(view.title)}</h1></div>${view.titleRight || ''}</header>` : ''}${view.html}</div></section>`;
  const el = scr.firstElementChild;
  el.scrollTop = prevScroll;
  el.addEventListener('scroll', () => el.classList.toggle('scrolled', el.scrollTop > (view.large ? 44 : 4)), { passive: true });
  el.classList.toggle('scrolled', el.scrollTop > (view.large ? 44 : 4));
  const tabOf = tb => (tb.id === 'moves' && ui.movesMode === 'recipes' ? { ...tb, name: 'Recetas', icon: I.jar } : tb);
  $('#tabbar').innerHTML = TABS.map(tabOf).map(tb => `<button class="tab ${tb.id === nav.tab ? 'on' : ''}" data-a="tab" data-id="${tb.id}" aria-label="${tb.name}">${tb.icon}<span>${tb.name}</span></button>`).join('');
  if (view.after) view.after(el);
}

// ───────────────────────── helpers de UI
const group = (rows, { header = '', footer = '', cls = '' } = {}) => `${header ? `<h3 class="gh">${header}</h3>` : ''}<div class="group ${cls}">${rows.join('')}</div>${footer ? `<p class="gf">${footer}</p>` : ''}`;
const row = ({ icon = '', title, sub = '', right = '', chev = false, a = '', data = '', cls = '' }) =>
  `<${a ? 'button' : 'div'} class="row ${cls}" ${a ? `data-a="${a}"` : ''} ${data}>${icon ? `<span class="ri">${icon}</span>` : ''}<span class="rt"><span class="rtt">${title}</span>${sub ? `<span class="rts">${sub}</span>` : ''}</span><span class="rr">${right}</span>${chev ? `<span class="chev">${I.chevR}</span>` : ''}</${a ? 'button' : 'div'}>`;
const toggle = (k, on, extra = '') => `<label class="switch"><input type="checkbox" data-in="${k}" ${extra} ${on ? 'checked' : ''}><span></span></label>`;
const stepper = (a, data, val) => `<span class="stepper"><button data-a="${a}" ${data} data-d="-1" aria-label="menos">−</button><b>${val}</b><button data-a="${a}" ${data} data-d="1" aria-label="más">+</button></span>`;
const seg = (a, data, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="${a}" ${data} data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const fmtMin = secs => `${Math.max(1, Math.round(secs / 60))} min`;
const planMins = p => fmtMin(estimateSecs(buildSteps(p, set()), set()));
// ── calorías: opciones del motor según Ajustes, y estimación de un plan para un perfil (con los tiempos planeados)
const kcalOpts = () => ({ corrected: set().kcalCorrected !== false, load: set().kcalLoad !== false });
const moveLookup = id => MOVE_BY_ID[id];
function stepItems(steps, who = 0) {
  return steps.filter(s => s.type !== 'done').map(s => ({ secs: s.secs != null ? s.secs : (s.type === 'work' ? repsEst(s, set()) : 0), kind: s.type === 'work' ? 'work' : 'rest', moveId: s.type === 'work' ? (s.duo ? (who ? s.b.move.id : s.a.move.id) : s.move.id) : null }));
}
// kcal estimadas de un plan para el perfil activo (en planes en pareja, para su lugar en el plan; si no participa, la persona 1)
function planKcal(p, onlySection = null) {
  let who = 0, pr = store.active;
  if (isDuo(p)) { const ids = people(p).map(x => x.profile), k = ids.indexOf(pr.id); who = k < 0 ? 0 : k; pr = store.profile(ids[who]); }
  return sessionKcal(pr, stepItems(buildSteps(p, set(), onlySection), who), moveLookup, kcalOpts());
}
const kcalChip = r => `<span class="mchip" title="Estimación">${I.flame}${kcalText(r.kcal) || '—'}${r.estimated ? ' · estimado' : ''}</span>`;
const today = () => new Date();
const EQ = { silla: 'Silla', kettlebell: 'Kettlebell', ...EQUIPMENT };
const equipOf = p => [...new Set(p.sections.flatMap(sec => sec.items.flatMap(it => [it.move, it.b && it.b.move]))).values()].filter(Boolean).flatMap(id => (MOVE_BY_ID[id] || { equipment: [] }).equipment).filter(e => e !== 'ninguno').filter((e, i, a) => a.indexOf(e) === i);
// ── implementos: chips tocables (abren su hoja) y «+N» / «Menos» que despliega el resto en el mismo lugar
const eqName = e => (e === 'ninguno' ? 'Sin implementos' : EQ[e] || e);
const eqChip = (e, plan = '', extra = '') => `<button class="mchip eq ${extra}" data-a="eqOpen" data-id="${esc(e)}" ${plan ? `data-p="${esc(plan)}"` : ''} aria-haspopup="dialog">${esc(eqName(e))}</button>`;
function eqChips(ids, key, { limit = 3, plan = '' } = {}) {
  const open = !!ui.eqOpen[key], n = ids.length - limit;
  return ids.map((e, i) => eqChip(e, plan, i >= limit ? 'eq-x' : '')).join('') + (n > 0 ? `<button class="mchip eq more" data-a="eqMore" data-key="${esc(key)}" data-n="${n}" aria-expanded="${open}">${open ? 'Menos' : `+${n}`}</button>` : '');
}
const EQINFO = {
  ninguno: { name: 'Peso corporal', desc: 'Estos ejercicios no necesitan nada: tu propio peso es la carga. Solo necesitas un poco de espacio libre.' },
  mat: { name: 'Mat', desc: 'Superficie mullida para los ejercicios en el suelo. Extiéndelo sobre piso firme que no resbale; una toalla gruesa también sirve.' },
  mancuernas: { name: 'Mancuernas', desc: 'Un par de pesas de mano, una en cada mano. Elige un peso con el que puedas terminar todas las repeticiones con buena técnica.', adj: 'dumbbell' },
  kettlebell: { name: 'Kettlebell', desc: 'Pesa rusa con asa. Se sostiene con las dos manos (a la altura del pecho o entre las piernas) en los ejercicios que la piden.', adj: 'kettlebell' },
  banda: { name: 'Banda de brazos', desc: 'Banda elástica larga con manijas, para brazos y espalda. Ánclala firme en el lado de las bisagras de una puerta cerrada.', adj: 'band' },
  'mini-banda': { name: 'Mini banda (piernas)', desc: 'Banda corta de tela cerrada en aro, para piernas y glúteos. Se pone sobre las rodillas o los tobillos, según el ejercicio.', adj: 'miniBand' },
  aro: { name: 'Aro de Pilates', desc: 'Aro con agarres acolchados. Se aprieta entre las manos, los muslos o los tobillos para activar el core, los aductores y los brazos.' },
  silla: { name: 'Silla', desc: 'Para apoyarte o sentarte. Firme, sin ruedas; si se mueve, ponla contra una pared.' },
  puerta: { name: 'Marco de puerta', desc: 'Sirve de apoyo para estirar el pecho y para anclar la banda. Usa una puerta cerrada, con el anclaje del lado de las bisagras.' },
};
// convención de colores de bandas (varía según la marca; se indica en la hoja)
const BAND_LEVELS = [['suave', 'Suave', '#F2C94C', 'amarillo'], ['media', 'Media', '#E5484D', 'rojo'], ['fuerte', 'Fuerte', '#2F6FDE', 'azul']];
const BAND_HELP = { suave: 'Para empezar o para series largas.', media: 'La más usada; un esfuerzo moderado.', fuerte: 'Para cuando la media se queda corta.' };
const KB_STEPS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24];
const kgText = v => (v > 0 ? `${(+v).toLocaleString('es', { maximumFractionDigits: 1 })} kg` : 'Sin definir');
const eqPids = () => {
  const plan = ui.eq && ui.eq.plan && store.plan(ui.eq.plan);
  const ids = plan && isDuo(plan) ? people(plan).map(x => x.profile) : [S().activeProfile];
  return [...new Set(ids)];
};
function eqSheetHTML() {
  const id = ui.eq.id, info = EQINFO[id] || { name: eqName(id), desc: '' }, pids = eqPids();
  if (!pids.includes(ui.eq.pid)) ui.eq.pid = pids[0];
  const pr = profOf(ui.eq.pid), L = pr.loads, base = `data-id="${pr.id}"`, uses = MOVES.filter(m => m.equipment.includes(id)).length;
  let adj = '';
  if (info.adj === 'dumbbell') adj = `<div class="eq-adj"><p class="eq-lbl">Peso de cada mancuerna</p>${stepper('eqStep', `${base} data-k="dumbbellKg" data-st="0.5" data-max="40"`, kgText(L.dumbbellKg))}</div>`;
  else if (info.adj === 'kettlebell') adj = `<div class="eq-adj"><p class="eq-lbl">Peso de la kettlebell</p>${stepper('eqStep', `${base} data-k="kettlebellKg" data-list="kb"`, kgText(L.kettlebellKg))}</div>`;
  else if (info.adj) {
    const cur = L[info.adj] || 'media', lv = BAND_LEVELS.find(x => x[0] === cur) || BAND_LEVELS[1];
    adj = `<div class="eq-adj"><p class="eq-lbl">Resistencia</p><div class="seg eqseg">${BAND_LEVELS.map(([v, l, c]) => `<button data-a="eqLevel" ${base} data-k="${info.adj}" data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}"><i class="sw" style="background:${c}"></i>${l}</button>`).join('')}</div>
      <p class="eq-note">${BAND_HELP[cur]} Colores según tu banda: suave = amarillo, media = rojo, fuerte = azul.</p></div>`;
  }
  const who = pids.length > 1 ? `<div class="eq-who">${seg('eqWho', '', pids.map(pid => [pid, esc(profOf(pid).name || 'Perfil')]), ui.eq.pid)}</div>` : '';
  return `<div class="sheet-head"><span></span><h2>${esc(info.name)}</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body eq-body">
    <div class="eq-img"><img src="img/equipment/${esc(id)}.webp" alt="${esc(info.name)}" width="180" height="180"></div>
    <p class="eq-desc">${esc(info.desc)}</p>
    ${uses ? `<p class="eq-uses">Se usa en ${uses} ${uses === 1 ? 'movimiento' : 'movimientos'}</p>` : ''}
    ${info.adj ? who + `<div class="group eq-card">${adj}</div><p class="gf center">Se usa para estimar la carga y las calorías${pids.length > 1 ? '' : ` de ${esc(pr.name || 'tu perfil')}`}.</p>` : ''}</div>`;
}
const firstPid = () => S().profiles[0].id;
const profEntries = pid => entriesOf(S().history, pid, firstPid());
const weekSessions = (pid = S().activeProfile) => { const ws = weekStart(today()); return profEntries(pid).filter(h => new Date(h.date) >= ws); };
const histPid = () => (S().profiles.some(p => p.id === ui.histPid) ? ui.histPid : S().activeProfile);
const fmt1 = n => (+n).toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dShort = (iso, y = false) => new Date(iso + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) });
const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; };
const weekStart = d => { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - wd); return x; };

// ── animación: fotogramas del mismo personaje (js/frames.js, data/anim.js); el modelo vectorial de js/rig/
//    queda solo como respaldo para movimientos sin fotogramas.
const modelOf = model => model || store.active.gender || 'f';
const keyIdx = m => m.positions.map((p, i) => p.mid ? -1 : i).filter(i => i >= 0);
const imgOf = (m, i, model) => hasFrames(m.id) ? frameURL(m.id, modelOf(model), posFrame(m.id, i, m.positions.length)) : stillURL(m.id, modelOf(model), i);
const thumb = (m, n = 1, model) => `<span class="thumb"><img src="${imgOf(m, keyIdx(m)[n - 1] ?? 0, model)}" alt="" loading="lazy"></span>`;
const breathHTML = ps => `${ps.breath === 'in' ? I.inhale : I.exhale}<b>${ps.breath === 'in' ? 'INHALA' : 'EXHALA'}</b><span>${esc(ps.verb)}</span>`;
// caja del modelo animado + borde que indica la respiración
function mediaHTML(m, cur, { id = '', cls = 'p-media', extra = '' } = {}) {
  const ps = m.positions[cur];
  return `<div class="${cls} rigbox" ${id ? `id="${id}"` : ''}><div class="glow ${ps.breath}"></div><div class="p-breath ${ps.breath}">${breathHTML(ps)}</div>${extra}</div>`;
}
function setBreath(box, m, i) {
  if (!box) return;
  const ps = m.positions[i]; if (!ps) return;
  const g = box.querySelector('.glow'); if (g) g.className = `glow ${ps.breath}`;
  const b = box.querySelector('.p-breath'); if (b) { b.className = `p-breath ${ps.breath}`; b.innerHTML = breathHTML(ps); }
}
function mountRig(box, m, { model, fixed = null, play = true, isPaused, mirror = false } = {}) {
  if (!box) return () => {};
  const opts = { fixed, play: play && fixed == null, speed: set().animSpeed, isPaused, onPos: i => setBreath(box, m, i) };
  const an = hasFrames(m.id) ? new FrameAnimator(box, m.id, modelOf(model), { ...opts, nPos: m.positions.length }) : new Animator(box, m.id, modelOf(model), opts);
  if (mirror && box.firstElementChild) box.firstElementChild.classList.add('flip'); // solo la imagen, nunca el texto ni la respiración
  return () => an.destroy();
}

function toast(msg, ms = 1800) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms);
}
function undoToast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `${esc(msg)} <button data-a="undo">Deshacer</button>`; t.classList.add('on');
  A.undo = () => { t.classList.remove('on'); undo(); };
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 4000);
}

// ───────────────────────── sheets
function openSheet(html, { cls = '', onClose = null } = {}) {
  const layer = $('#sheet-layer');
  layer.innerHTML = `<div class="scrim" data-a="closeSheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grabber"></div>${html}</div>`;
  layer.classList.add('on');
  layer._onClose = onClose;
  requestAnimationFrame(() => layer.classList.add('show'));
}
function refreshSheet(html) { const sh = $('#sheet-layer .sheet'); if (sh) { const st = sh.scrollTop; sh.innerHTML = `<div class="grabber"></div>${html}`; sh.scrollTop = st; } }
function closeSheet() {
  sheetMaps.splice(0).forEach(x => { try { x.destroy(); } catch (e) { } });
  const layer = $('#sheet-layer');
  layer.classList.remove('show');
  setTimeout(() => { if (!layer.classList.contains('show')) { layer.classList.remove('on'); layer.innerHTML = ''; } }, 260);
  const cb = layer._onClose; layer._onClose = null; if (cb) cb();
}
const sheetOpen = cls => !!$(`#sheet-layer.show .sheet.${cls}`);
function actionSheet(title, actions) {
  openSheet(`<div class="actions">${title ? `<p class="as-title">${esc(title)}</p>` : ''}${actions.map((a, i) => `<button class="as-btn ${a.destructive ? 'destructive' : ''}" data-a="asPick" data-i="${i}">${esc(a.label)}</button>`).join('')}</div><button class="as-btn cancel" data-a="closeSheet">Cancelar</button>`, { cls: 'action' });
  actionSheet.actions = actions;
}
function confirmSheet(title, label, fn) { actionSheet(title, [{ label, destructive: true, fn }]); }

// ───────────────────────── participantes (planes en pareja)
// participantes de un plan en pareja: cada persona referencia un perfil ({profile:id}); el modelo sale de su género
const people = p => {
  const pr = S().profiles, ids = (p.people && p.people.length === 2 && p.people.every(x => x.profile)) ? p.people.map(x => x.profile) : [S().activeProfile, (pr.find(x => x.id !== S().activeProfile) || pr[0]).id];
  return ids.map(id => { const x = store.profile(id); return { profile: x.id, name: x.name, model: x.gender }; });
};
const defaultPeople = () => { const pr = S().profiles, a = store.active; return [{ profile: a.id }, { profile: (pr.find(x => x.id !== a.id) || a).id }]; };
const GENDER = { f: 'Mujer', m: 'Hombre' }, LEVEL = [['suave', 'Suave'], ['media', 'Media'], ['fuerte', 'Fuerte']];
const profSub = pr => [GENDER[pr.gender], pr.birthYear && `${new Date().getFullYear() - pr.birthYear} años`, pr.heightCm && `${pr.heightCm} cm`, pr.weights.length && `${pr.weights[pr.weights.length - 1].kg} kg`].filter(Boolean).join(' · ');

// ───────────────────────── mapa muscular (js/musclemap.js) · tarjetas «Qué trabaja»
const mms = [], sheetMaps = [];
const destroyMaps = () => { mms.splice(0).forEach(x => { try { x.destroy(); } catch (e) { } }); };
const secsPerRep = () => ({ secsPerRep: set().secsPerRep });
// carga del plan; en planes en pareja, por persona (0 | 1)
const planLoad = (p, person = 0) => muscleLoad(p, MOVE_BY_ID, { ...secsPerRep(), person });
const mmPerson = p => (isDuo(p) ? Math.min(1, ui.mmPerson[p.id] || 0) : 0);
function mmCardHTML({ id, title = 'Qué trabaja', head = '', hint = 'Toca un músculo para ver cuánto trabaja.', big = true, cls = '' }) {
  return `<div class="card mmcard ${cls}"><div class="mm-head"><h3>${esc(title)}</h3>${big ? `<button class="mm-big" data-a="mmBig" data-id="${id}" aria-label="Ver el mapa en grande">${I.expand}<span>Ampliar</span></button>` : ''}</div>${head}<div class="mm-body"><div class="mm-fig" id="${id}"></div><div class="mm-side" id="${id}Side"></div></div><p class="mm-hint">${esc(hint)}</p></div>`;
}
// monta el mapa pequeño y la leyenda (top 3) a su lado; guarda el contexto para «Ampliar»
function mountMapCard(id, load, opts = {}, inSheet = false) {
  const el = document.getElementById(id); if (!el) return;
  injectMuscleMapCSS();
  ui.mmCtx[id] = { load, opts };
  (inSheet ? sheetMaps : mms).push(mountMuscleMap(el, load, { views: 'both', titles: false, legend: false, ...opts }));
  const side = document.getElementById(id + 'Side');
  if (side) side.innerHTML = Object.keys(load).length ? muscleLegendHTML(load, { n: 3 }) : '<p class="muted">Sin datos todavía.</p>';
}
const moveFormat = (name, v) => ({ title: name, sub: v >= 1 ? 'En foco' : v > 0 ? 'Apoyo' : 'No trabaja en este ejercicio' });

// ───────────────────────── recordatorios y Apple Salud (js/health.js · project/SHORTCUT.md)
// Abre una URL de otra app (shortcuts://…) con un enlace: así se puede interceptar en las pruebas
function openURL(url) { const a = document.createElement('a'); a.href = url; a.rel = 'noopener'; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove(); }
const runShortcut = payload => openURL(shortcutURL(payload));
const remOf = pr => cleanReminder(pr.reminders);
const planForReminder = () => store.plan(S().activePlanId) || S().plans[0];
const remTitle = () => `Entrenar · ${planForReminder().name}`;
const remSummary = pr => { const r = remOf(pr); return r.on && r.days.length ? `${daysText(r.days)} · ${r.time}` : 'Apagados'; };
const fmtKg = n => `${fmt1(n)} kg`;
// agrega (o reemplaza el del mismo día) un peso/estatura que llegó de Salud; devuelve el texto para el aviso o null
function applyHealth(h, pidHint) {
  if (!h) return null;
  const pr = h.profile && S().profiles.some(x => x.id === h.profile) ? store.profile(h.profile) : store.profile(pidHint || S().activeProfile);
  if (h.kg) { pr.weights = (pr.weights || []).filter(w => w.date !== h.date); pr.weights.push({ date: h.date, kg: h.kg, ...(h.cm ? { cm: h.cm } : {}), source: 'salud' }); pr.weights.sort((a, b) => (a.date < b.date ? -1 : 1)); }
  if (h.cm) pr.heightCm = h.cm;
  store.save();
  return [h.kg && fmtKg(h.kg), h.cm && `${fmt1(h.cm)} cm`].filter(Boolean).join(' · ') + (S().profiles.length > 1 ? ` · ${pr.name}` : '');
}

// ── destacados (★) y rotación: el plan grande de Inicio es el siguiente destacado tras el último que terminaste
const starBtn = (pl, cls = '') => `<button class="starbtn ${pl.starred ? 'on' : ''} ${cls}" data-a="toggleStar" data-id="${pl.id}" aria-pressed="${!!pl.starred}" aria-label="${pl.starred ? 'Quitar de destacados' : 'Destacar'}">${pl.starred ? I.starFill : I.star}</button>`;
const planRow = pl => `<div class="row planrow ${pl.quick ? 'quick' : ''}"><button class="plrow-main" data-a="openPlan" data-id="${pl.id}"><span class="ri">${pl.quick ? `<span class="ri-moon">${I.moon}</span>` : `<span class="ri-dot">${I.play}</span>`}</span><span class="rt"><span class="rtt">${esc(pl.name)}${isDuo(pl) ? ' <span class="pill">Dúo</span>' : ''}</span><span class="rts">${pl.quick ? `${planMins(pl)} · ${esc(pl.subtitle || '').replace(/ ?·? ?\d+ min$/, '')}` : `${pl.sections.length} ${pl.sections.length === 1 ? 'bloque' : 'bloques'} · ${planMins(pl)}`}</span></span></button>${starBtn(pl)}</div>`;
function nextPlan() {
  const list = store.starred(); if (!list.length) return null;
  const done = profEntries(S().activeProfile).filter(h => h.type !== 'activity' && !h.partial && list.some(q => q.id === h.planId)).sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  if (!done) return list[0];
  return list[(list.findIndex(q => q.id === done.planId) + 1) % list.length];
}


// ───────────────────────── rotación de ejercicios (v1.27): una «novedad» por sesión, compatible con el bloque y su foco
// implementos que la usuaria tiene: los de sus planes + kettlebell si anotó su peso (el resto, de casa: mat, silla, puerta)
const gearSet = () => { const L = store.active.loads || {}; return [...new Set([...S().plans.flatMap(pl => equipOf(pl)), ...(L.kettlebellKg > 0 ? ['kettlebell'] : []), ...(L.dumbbellKg > 0 ? ['mancuernas'] : [])])]; };
const rot = () => S().rotation;
function novelty(p, { fresh = true } = {}) {
  if (!p || isDuo(p) || set().rotation === false || !p.sections.some(x => x.items.length)) return null;
  const R = rot(), cur = R.cur[p.id];
  if (cur && cur.off) return null;
  if (cur && cur.to && stillValid(p, cur) && hasFrames(cur.to)) return cur;
  if (!fresh) return null;
  const n = profEntries(S().activeProfile).filter(h => h.planId === p.id).length;
  const prop = propose(p, MOVE_BY_ID, { gear: gearSet(), isReady: hasFrames, userLevel: levelNow(S().activeProfile).n, rejected: R.rejected, tried: R.tried, lastRot: R.last[p.id] || {}, seed: `${p.id}|${n}|${(cur && cur.skip || []).join(',')}`, canon: canonicalMuscles, skip: cur && cur.skip });
  if (prop) { if (cur && cur.skip) prop.skip = cur.skip; R.cur[p.id] = prop; } else delete R.cur[p.id];
  store.save();
  return prop;
}
// tarjeta «Novedad de hoy» (Inicio y detalle del plan)
function novHTML(p, where) {
  const R = rot(), cur = R.cur[p.id];
  if (cur && cur.off) return `<div class="nov off"><span class="nov-ic">${I.sparkle}</span><span class="nov-tx"><small>Novedad de hoy</small><span>Hoy sin cambios</span></span><button class="btn plain small" data-a="novOn" data-id="${p.id}">Proponer una</button></div>`;
  const n = novelty(p); if (!n) return '';
  const to = MOVE_BY_ID[n.to], from = MOVE_BY_ID[n.from];
  return `<div class="nov ${where}"><span class="nov-th">${thumb(to)}</span><span class="nov-tx"><small>${I.sparkle}Novedad de hoy</small><b>${esc(to.name)}</b><em>en vez de ${esc(from.name)}</em></span><span class="nov-btns"><button class="iconbtn" data-a="novOther" data-id="${p.id}" aria-label="Proponer otra">${I.shuffle}</button><button class="iconbtn" data-a="novOff" data-id="${p.id}" aria-label="Hoy sin cambios">${I.x}</button></span></div>`;
}

// ───────────────────────── niveles y XP (v1.27)
const ledgerOf = (pid, extra = null) => { const L = xpLedger(extra ? [...profEntries(pid), extra] : profEntries(pid), pid, goalOf(pid)); L.food = foodXP(store.profile(pid)); L.total += L.food; return L; };
const levelNow = pid => levelOf(ledgerOf(pid).total);
const lvlBadge = (n, cls = '') => `<span class="lvl-badge ${cls}" aria-hidden="true">${n}</span>`;
// mensaje de «coach»: la app atenta a cómo va la semana, la racha y el nivel (uno solo, el más útil)
function coachLine(pid) {
  const ents = profEntries(pid), goal = goalOf(pid), week = weekSessions(pid).length, b = baselineStreak(ents), L = levelNow(pid);
  const last = ents.length ? Math.max(...ents.map(e => new Date(e.date).getTime())) : 0, days = last ? Math.floor((Date.now() - last) / 864e5) : null;
  const dow = (today().getDay() + 6) % 7; // 0 = lunes
  if (!ents.length) return 'Tu primera sesión ya suma XP y empieza tu racha.';
  if (!b.curDone && b.n > 0 && dow >= 4) return `Esta semana aún no suma: con una luna de 8 minutos mantienes tu racha de ${b.n}.`;
  if (days != null && days >= 5) return `Hace ${days} días que no entrenas. Hoy es un buen día para volver: una sesión corta también cuenta.`;
  if (week === goal - 1) return 'Te falta 1 entrenamiento para tu meta semanal (+30 XP).';
  if (L.next && L.toNext <= 200) return `Te faltan ${L.toNext} XP para ser «${L.next.name}».`;
  if (week >= goal) return b.weeks >= 2 ? `Meta cumplida y ${b.weeks} semanas seguidas: tu XP sube un ${Math.round(Math.min(10, b.weeks - 1) * 5)} % extra.` : '¡Meta cumplida! Lo que sumes ahora es extra.';
  return '';
}
function levelCardHTML(pid) {
  const led = ledgerOf(pid), L = levelOf(led.total), wk = weekStart(today()).getTime(), ch = led.challenges[wk] || { ...challengeFor(wk, goalOf(pid)), cur: 0, done: false };
  return `<button class="card lvl" data-a="levelOpen" aria-label="Nivel ${L.n}, ${esc(L.name)}. Ver niveles y logros">
    <span class="lvl-row">${lvlBadge(L.n)}<span class="lvl-tx"><small>Nivel ${L.n}</small><b>${esc(L.name)}</b></span><span class="lvl-xp">${L.next ? `${L.toNext} XP para <b>${esc(L.next.name)}</b>` : 'Nivel máximo'}</span></span>
    <span class="lvl-bar"><i style="width:${Math.round(L.frac * 100)}%"></i></span>
    <span class="lvl-ch ${ch.done ? 'done' : ''}">${ch.done ? I.check : I.flag}<span>Reto de la semana: ${esc(ch.text)}</span><em>${ch.done ? '+' + XP_RULES.challenge + ' XP' : `${ch.cur}/${ch.target}`}</em></span></button>`;
}
function levelSheetHTML(pid) {
  const pr = store.profile(pid), led = ledgerOf(pid), L = levelOf(led.total), wk = weekStart(today()).getTime(), ch = led.challenges[wk] || { ...challengeFor(wk, goalOf(pid)), cur: 0, done: false };
  const gear = gearState(pr, L.n), now = gearNow(pr, L.n), b = baselineStreak(profEntries(pid)), mult = Math.round(Math.min(XP_RULES.streakMaxWeeks, Math.max(0, b.weeks - 1)) * XP_RULES.streakStep * 100);
  const R = XP_RULES;
  const lvls = LEVELS.map(l => `<div class="lv-item ${l.n <= L.n ? 'on' : ''} ${l.n === L.n ? 'cur' : ''}">${lvlBadge(l.n, 'sm')}<span class="rt"><span class="rtt">${esc(l.name)}</span><span class="rts">${l.n <= L.n ? esc(l.tag) : `${l.xp.toLocaleString('es')} XP`}</span></span>${l.n === L.n ? '<span class="pill">Tú</span>' : l.n < L.n ? `<span class="lv-ok">${I.check}</span>` : ''}</div>`).join('');
  const gearRows = gear.map(g => `<div class="row gear ${g.owned ? 'own' : ''} ${g.unlocked ? '' : 'locked'}"><span class="rt"><span class="rtt">${esc(g.name)}</span><span class="rts">${g.unlocked ? esc(g.why) : `Se recomienda desde el nivel ${g.lvl}`}</span></span>${g.owned ? `<span class="lv-ok">${I.check}</span>` : g.unlocked ? `<button class="btn tinted small" data-a="gearHave" data-id="${pr.id}" data-g="${g.id}">Ya lo tengo</button>` : `<span class="muted">Nv ${g.lvl}</span>`}</div>`).join('');
  return `<div class="sheet-head"><span></span><h2>Tu nivel</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body lvl-sheet">
    <div class="lvl-hero">${lvlBadge(L.n, 'xl')}<p class="lvl-k">Nivel ${L.n}</p><h3>${esc(L.name)}</h3><p class="lvl-tag">${esc(L.tag)}</p>
      <div class="lvl-bar big"><i style="width:${Math.round(L.frac * 100)}%"></i></div><p class="lvl-sub">${L.total.toLocaleString('es')} XP${L.next ? ` · ${L.toNext} para «${esc(L.next.name)}»` : ''}</p>${(c => c ? `<p class="coach">${esc(c)}</p>` : '')(coachLine(pid))}</div>
    ${group([`<div class="row ch ${ch.done ? 'done' : ''}"><span class="rt"><span class="rtt">${esc(ch.text)}</span><span class="rts">${ch.done ? `¡Cumplido! +${R.challenge} XP` : `Vas ${ch.cur} de ${ch.target} · +${R.challenge} XP al cumplirlo · cambia el lunes`}</span></span><span class="ch-ring">${ringSvg(Math.min(1, ch.cur / ch.target), 40, 5)}</span></div>`], { header: 'Reto de la semana' })}
    ${now ? group([`<div class="row stack gear-now"><span class="rt"><span class="rtt">${esc(now.name)}</span><span class="rts">${esc(now.why)}</span></span><button class="btn tinted small" data-a="gearHave" data-id="${pr.id}" data-g="${now.id}">Ya lo tengo</button></div>`], { header: 'Tu próximo equipo', footer: 'A medida que subes de nivel, la app te pide un poco más: con más peso, los mismos ejercicios vuelven a hacer efecto.' }) : ''}
    ${group([row({ title: 'Cómo se gana XP', sub: `Sesión completa: ${R.session} + ${R.perMin} por minuto · probar la novedad: +${R.novelty} · anotar cómo te sentiste: +${R.effort} · primera de la semana: +${R.firstOfWeek} · cumplir tu meta semanal: +${R.goalMet} · reto: +${R.challenge} · desafío de alimentación: +${XP_TICK} por día marcado y +${XP_DONE} al cumplirlo (+${XP_RECIPE} si es una receta). Actividades: por minuto según la intensidad.` }), row({ title: 'La racha multiplica', sub: `Cada semana seguida con ejercicio suma +5 % a todo tu XP (hasta +50 %).${mult ? ` Ahora tienes +${mult} %.` : ''}` })], { header: 'XP' })}
    <h3 class="gh">Niveles</h3><div class="group lv-list">${lvls}</div>
    <h3 class="gh">Equipo por nivel</h3><div class="group">${gearRows}</div>
    <button class="btn tinted big" data-a="achOpen" data-id="${pr.id}">${I.sparkle}Ver logros</button></div>`;
}


// ───────────────────────── desafíos de alimentación (v1.29): uno a la vez y en orden, como los ejercicios de un plan
// Hoja con «pila» de vistas (desafío → recetario → libro → receta / guía) y botón atrás dentro de la misma hoja.
const foodOn = () => set().foodTips !== false;
const tickDots = (n, of) => of > 1 ? `<span class="fd-dots" aria-hidden="true">${Array.from({ length: of }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span>` : '';
function foodCardHTML(pid) {
  if (!foodOn()) return '';
  const pr = store.profile(pid), f = foodOf(pr), c = current(f), now = today(), jd = justDone(f, now);
  const done = jd ? `<p class="fd-done">${I.check}<span>Cumpliste «${esc(jd.title)}»</span><button class="fd-undo" data-a="foodUndo" data-id="${pr.id}">Deshacer</button></p>` : '';
  if (!c) return `<div class="card food"><button class="fd-main" data-a="foodOpen"><span class="fd-em" aria-hidden="true">🏆</span><span class="fd-tx"><small>Alimentación</small><b>¡Completaste todos los desafíos!</b><em>Toca para empezar otra vuelta.</em></span></button>${done}</div>`;
  const n = daysOf(f, c.id).length, on = tickedToday(f, now);
  const meta = `Desafío ${position(f)} de ${CHALLENGES.length}`;
  return `<div class="card food"><button class="fd-main" data-a="foodOpen" aria-label="Desafío de alimentación: ${esc(c.title)}. Ver detalles"><span class="fd-em" aria-hidden="true">${c.e}</span><span class="fd-tx"><small>${c.t === 'recipe' ? `${I.jar}` : ''}${meta}</small><b>${esc(foodText(c.title, pr))}</b><em>${esc(foodText(c.why, pr))}</em>${tickDots(n, c.target)}</span></button>
    <button class="fd-check ${on ? 'on' : ''}" data-a="foodTick" data-id="${pr.id}" aria-pressed="${on}" aria-label="${on ? 'Hecho hoy. Tocar para desmarcar' : 'Hoy lo hice'}">${I.check}</button>${done}</div>`;
}

// ilustración: el cuerpo de frente (mismo dibujo del mapa muscular, sin carga) con las zonas que el alimento ayuda
function foodBodyHTML(ben, sel) {
  injectMuscleMapCSS();
  const svg = muscleMapSVG({}, { views: 'front', titles: false, style: false, gender: store.active.gender === 'm' ? 'm' : 'f' });
  const pins = ben.map(b => `<button class="fb-pin ${sel === b.id ? 'on' : ''}" data-a="foodZone" data-z="${b.id}" style="left:${((100 + b.zone.x) / 2).toFixed(1)}%;top:${(b.zone.y / 420 * 100).toFixed(1)}%" aria-label="${esc(b.zone.name)}">${b.zone.e}</button>`).join('');
  const list = ben.map(b => `<div class="fb-z ${sel === b.id ? 'on' : ''}" data-z="${b.id}"><p class="fb-zh"><span aria-hidden="true">${b.zone.e}</span>${esc(b.zone.name)}</p>${b.items.map(x => `<p class="fb-it"><span aria-hidden="true">${x.food.e}</span><span>${esc(x.text)}</span></p>`).join('')}</div>`).join('');
  return `<div class="fb"><div class="fb-fig" role="img" aria-label="Zonas del cuerpo: ${esc(ben.map(b => b.zone.name).join(', '))}"><div class="fb-body">${svg}${pins}</div></div><div class="fb-list">${list}</div></div>`;
}

// ── pop-up al marcar «Hecho» (v1.35): el alimento «entra» al cuerpo y sus efectos aparecen de a uno.
// Avanza solo (según el largo del texto) o al tocar; al final quedan todas las zonas y se pueden releer tocándolas.
const FP = { t: null, ben: [], i: -1, back: null };
function foodPop(c, { title, sub = '' }) {
  const ben = benefitsOf(c), box = $('#food-pop'); if (!ben.length) return false;
  clearTimeout(FP.t); clearTimeout(FP.hide); injectMuscleMapCSS();
  Object.assign(FP, { ben, i: -1, back: document.activeElement });
  const svg = muscleMapSVG({}, { views: 'front', titles: false, style: false, gender: store.active.gender === 'm' ? 'm' : 'f' });
  const pins = ben.map((b, k) => `<button class="fb-pin fp-pin" data-a="fpPin" data-i="${k}" disabled style="left:${((100 + b.zone.x) / 2).toFixed(1)}%;top:${(b.zone.y / 420 * 100).toFixed(1)}%" aria-label="${esc(b.zone.name)}">${b.zone.e}</button>`).join('');
  box.innerHTML = `<div class="fp-scrim" data-a="fpNext"></div><div class="fp-card" role="dialog" aria-modal="true" aria-label="Qué hace en tu cuerpo" data-a="fpNext">
    <p class="lvl-k">${esc(title)}</p><h3>Qué hace en tu cuerpo</h3>${sub ? `<p class="fp-sub">${esc(sub)}</p>` : ''}
    <div class="fp-stage"><div class="fb-body">${svg}<span class="fp-wave" aria-hidden="true"></span>${pins}<span class="fp-food" aria-hidden="true">${c.e}</span></div></div>
    <div class="fp-cap" aria-live="polite"></div>
    <div class="fp-dots" aria-hidden="true">${ben.map(() => '<i></i>').join('')}</div>
    <button class="btn tinted big fp-btn" data-a="fpClose">Saltar</button></div>`;
  box.classList.add('on'); requestAnimationFrame(() => box.classList.add('show'));
  box.querySelector('.fp-btn').focus({ preventScroll: true });
  FP.t = setTimeout(() => fpStep(0), matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 1250);
  return true;
}
function fpShow(k) {
  const box = $('#food-pop'), b = FP.ben[k];
  box.querySelectorAll('.fp-pin').forEach((x, j) => x.classList.toggle('on', j === k));
  box.querySelector('.fp-cap').innerHTML = `<div class="fp-z"><p class="fb-zh"><span aria-hidden="true">${b.zone.e}</span>${esc(b.zone.name)}</p>${b.items.map(x => `<p class="fb-it"><span aria-hidden="true">${x.food.e}</span><span>${esc(x.text)}</span></p>`).join('')}</div>`;
}
function fpStep(k) {
  clearTimeout(FP.t); const box = $('#food-pop'); if (!box.classList.contains('show')) return;
  FP.i = k; const pins = box.querySelectorAll('.fp-pin');
  if (k >= FP.ben.length) {
    box.classList.add('end'); pins.forEach(x => { x.classList.remove('on'); x.classList.add('in'); x.disabled = false; });
    box.querySelector('.fp-cap').innerHTML = `<div class="fp-all">${FP.ben.map((b, j) => `<button class="mchip" data-a="fpPin" data-i="${j}">${b.zone.e} ${esc(b.zone.name)}</button>`).join('')}</div>`;
    const btn = box.querySelector('.fp-btn'); btn.textContent = 'Listo'; btn.classList.replace('tinted', 'primary'); return;
  }
  pins[k].classList.add('in'); fpShow(k);
  box.querySelectorAll('.fp-dots i').forEach((x, j) => x.classList.toggle('on', j <= k));
  FP.t = setTimeout(() => fpStep(k + 1), 1500 + 28 * FP.ben[k].items.reduce((n, x) => n + x.text.length, 0));
}
function fpClose() {
  clearTimeout(FP.t); const box = $('#food-pop'); box.classList.remove('show');
  FP.hide = setTimeout(() => { box.classList.remove('on', 'end'); box.innerHTML = ''; }, 240);
  if (FP.back && FP.back.isConnected) FP.back.focus({ preventScroll: true });
}

const recipeName = id => { const p = packNow(), r = p && p.recipes.find(x => x.id === id); return r ? r.name : (RECIPE_NAMES[id] || id); };
// viewId: ver el detalle de otro desafío del camino (futuro o cumplido); se puede marcar «Hecho» sin cambiar el orden
function foodSheetHTML(pid, viewId = null) {
  const pr = store.profile(pid), f = foodOf(pr), cur = current(f), now = today(), jd = justDone(f, now), hasPack = !!set().recipePack;
  const other = viewId && CHALLENGE_BY_ID[viewId] && (!cur || viewId !== cur.id), c = other ? CHALLENGE_BY_ID[viewId] : cur;
  const head = other ? fsHead('Desafío', true) : `<div class="sheet-head"><span></span><h2>Alimentación</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div>`;
  const doneBan = jd ? `<div class="fd-ban">${I.check}<span>Cumpliste «${esc(jd.title)}» · +${jd.t === 'recipe' ? XP_RECIPE : XP_DONE} XP</span><button class="fd-undo" data-a="foodUndo" data-id="${pr.id}">Deshacer</button></div>` : '';
  const recRow = row({ icon: `<span class="ri-ms">${I.jar}</span>`, title: 'Recetario', sub: hasPack ? `${set().recipePack.n} recetas en este teléfono` : 'Importa tus recetas para verlas aquí', chev: true, a: 'fsGo', data: 'data-v="lib"' });
  if (!c) return `${head}<div class="sheet-body fd-sheet">${doneBan}<div class="fd-hero"><span class="fd-em xl" aria-hidden="true">🏆</span><h3>¡Completaste todos los desafíos!</h3><p class="fd-why">${f.done.length} desafíos cumplidos. Puedes empezar otra vuelta: el XP y los logros se quedan.</p></div>
    <button class="btn primary big" data-a="foodRestart" data-id="${pr.id}">${I.loop}Empezar otra vuelta</button>${group([recRow])}</div>`;
  const n = daysOf(f, c.id).length, on = tickedToday(f, now, c.id), ben = benefitsOf(c), xp = c.t === 'recipe' ? XP_RECIPE : XP_DONE;
  const dn = doneOf(f, c.id), qi = f.queue.indexOf(c.id), chA = other ? ` data-ch="${c.id}"` : '';
  const kicker = !other ? `Desafío ${position(f)} de ${CHALLENGES.length}` : dn ? `Cumplido · ${dShort(dn.date)}` : qi > 0 ? `En la fila · faltan ${qi} para llegar` : 'Más adelante';
  const recBtns = [
    ...(c.recipe ? [row({ icon: `<span class="ri-ms">${I.jar}</span>`, title: `Ver receta: ${esc(recipeName(c.recipe))}`, sub: hasPack ? '' : 'Importa tu recetario en Ajustes → Alimentación', chev: hasPack, a: hasPack ? 'fsGo' : 'fsGo', data: hasPack ? `data-v="rec" data-id="${c.recipe}"` : 'data-v="lib"' })] : []),
    ...(c.pair ? [row({ icon: `<span class="ri-ms">${I.jar}</span>`, title: `Su aderezo: ${esc(recipeName(c.pair))}`, chev: hasPack, a: 'fsGo', data: hasPack ? `data-v="rec" data-id="${c.pair}"` : 'data-v="lib"' })] : []),
    ...(c.guide ? [row({ icon: `<span class="ri-ms">${I.info}</span>`, title: 'Guía: Antes de empezar', chev: true, a: 'fsGo', data: hasPack ? `data-v="guide" data-book="${c.guide}" data-i="0"` : 'data-v="lib"' })] : []),
  ];
  const path = pathOf(f), ci = Math.max(0, path.findIndex(x => x.cur)), shown = ui.foodPathAll ? path : path.slice(Math.max(0, ci - 2), ci + 4);
  const pathRows = shown.map(x => `<${x.cur ? 'div' : `button data-a="fsGo" data-v="ch" data-id="${x.c.id}"`} class="row fd-pr ${x.cur ? 'cur' : ''} ${x.done ? 'done' : ''}"><span class="fd-pe" aria-hidden="true">${x.c.e}</span><span class="rt"><span class="rtt">${esc(foodText(x.c.title, pr))}</span>${x.done ? `<span class="rts">Cumplido · ${dShort(x.done)}</span>` : x.skipped ? `<span class="rts">Saltado${x.days ? ` · ${x.days}/${x.c.target}` : ''}</span>` : ''}</span>${x.cur ? '<span class="pill">Ahora</span>' : x.done ? `<span class="lv-ok">${I.check}</span>` : x.days ? `<span class="muted">${x.days}/${x.c.target}</span>` : `<span class="chev">${I.chevR}</span>`}</${x.cur ? 'div' : 'button'}>`).join('');
  const howG = group(c.how.map(t => `<div class="row hb-how"><span class="hb-bul">${I.check}</span><span class="rt"><span class="rtt">${esc(foodText(t, pr))}</span></span></div>`), { header: 'Cómo hacerlo', footer: other ? `Puedes adelantarlo: +${XP_TICK} XP por día marcado y +${xp} al cumplirlo. Tu desafío actual sigue siendo «${esc(cur ? cur.title : '')}».` : `+${XP_TICK} XP cada día que lo marcas y +${xp} al cumplirlo. Saltar lo deja para el final, sin XP.` });
  const bodyG = ben.length ? `<h3 class="gh">Qué hace en tu cuerpo</h3><div class="group fb-g">${foodBodyHTML(ben, ui.foodZone)}</div>` : '';
  const hero = `<div class="fd-hero"><span class="fd-em xl" aria-hidden="true">${c.e}</span><p class="lvl-k">${kicker}${c.t === 'recipe' ? ' · receta' : ''}</p><h3>${esc(foodText(c.title, pr))}</h3><p class="fd-why">${esc(foodText(c.why, pr))}</p>
      ${c.target > 1 && !dn ? `<p class="fd-goal">${tickDots(n, c.target)}<span>${n} de ${c.target} días · un toque por día</span></p>` : ''}</div>`;
  if (other) return `${head}<div class="sheet-body fd-sheet">${hero}
    ${dn ? '' : `<div class="hb-btns"><button class="btn ${on ? 'tinted' : 'primary'} big" data-a="foodTick" data-id="${pr.id}"${chA}>${I.check}${on ? 'Hecho hoy' : 'Hecho'}</button></div>`}
    ${recBtns.length ? group(recBtns) : ''}${howG}${bodyG}</div>`;
  return `${head}<div class="sheet-body fd-sheet">${doneBan}
    <div class="fd-hero"><span class="fd-em xl" aria-hidden="true">${c.e}</span><p class="lvl-k">${kicker}${c.t === 'recipe' ? ' · receta' : ''}</p><h3>${esc(foodText(c.title, pr))}</h3><p class="fd-why">${esc(foodText(c.why, pr))}</p>
      ${c.target > 1 ? `<p class="fd-goal">${tickDots(n, c.target)}<span>${n} de ${c.target} días · un toque por día</span></p>` : ''}</div>
    <div class="hb-btns"><button class="btn ${on ? 'tinted' : 'primary'} big" data-a="foodTick" data-id="${pr.id}">${I.check}${on ? 'Hecho hoy' : c.target > 1 ? 'Hoy lo hice' : '¡Lo hice!'}</button>
      ${f.queue.length > 1 ? `<button class="btn plain" data-a="foodSkip" data-id="${pr.id}">Saltar por ahora</button>` : ''}</div>
    ${recBtns.length ? group(recBtns) : ''}
    ${group(c.how.map(t => `<div class="row hb-how"><span class="hb-bul">${I.check}</span><span class="rt"><span class="rtt">${esc(foodText(t, pr))}</span></span></div>`), { header: 'Cómo hacerlo', footer: `+${XP_TICK} XP cada día que lo marcas y +${xp} al cumplirlo. Saltar lo deja para el final, sin XP.` })}
    ${ben.length ? `<h3 class="gh">Qué hace en tu cuerpo</h3><div class="group fb-g">${foodBodyHTML(ben, ui.foodZone)}</div>` : ''}
    <h3 class="gh">El camino · ${f.done.filter(d => (d.round || 1) === f.round).length} de ${CHALLENGES.length}</h3><div class="group">${pathRows}<button class="row fd-more" data-a="foodPathAll">${ui.foodPathAll ? 'Ver menos' : `Ver los ${CHALLENGES.length}`}</button></div>
    ${group([recRow, row({ title: 'Sin gluten', sub: `Recetario y consejos${S().profiles.length > 1 ? ' · ' + esc(pr.name) : ''}`, right: toggle('food:noGluten', f.noGluten, `data-id="${pr.id}"`) })], { footer: 'Todos los desafíos son sin gluten. Si el gluten te cae mal, vale la pena descartar celiaquía con tu médico antes de dejarlo del todo: el examen necesita que lo sigas comiendo.' })}
    <p class="gf">Son metas generales para comer un poco mejor, no un plan médico ni una dieta. Si tienes una condición de salud, consulta con un nutricionista. Fuentes: Guías Alimentarias para Chile (MINSAL), Harvard «Healthy Eating Plate», ISSN (proteína y ejercicio).</p></div>`;
}

// ── recetario (privado, en IndexedDB de este teléfono)
const TAG_TXT = { SG: 'Sin gluten', SL: 'Sin lácteos', V: 'Vegetariana', VG: 'Vegana', AP: 'Alta en proteína' };
const tagChips = tags => (tags || []).map(t => { const k = t.split(' ')[0]; return `<span class="rc-tag ${k === 'SG' ? 'sg' : ''}">${esc(TAG_TXT[k] ? TAG_TXT[k] + (t.includes('opcional') ? ' (opcional)' : '') : t)}</span>`; }).join('');
const recipeOk = (r, ng) => !ng || (r.tags || []).some(t => t === 'SG' || t.startsWith('SG '));
const fsHead = (title, back = true) => `<div class="sheet-head">${back ? `<button class="navbtn back" data-a="fsBack" aria-label="Atrás">${I.chevL}Atrás</button>` : '<span></span>'}<h2>${esc(title)}</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div>`;
const blocksHTML = bl => (bl || []).map(b => b.t === 'step' ? `<div class="rc-step"><span>${b.n}</span><p><b>${esc(b.b || '')}</b> ${esc(b.x || '')}</p></div>` : b.t === 'card' ? `<div class="rc-card"><b>${esc(b.b || '')}</b><p>${esc(b.x || '')}</p></div>` : b.t === 'note' ? `<div class="rc-note">${b.b ? `<b>${esc(b.b)}</b> ` : ''}${esc(b.x || '')}</div>` : `<p class="rc-p">${b.b ? `<b>${esc(b.b)}</b> ` : ''}${esc(b.x || '')}</p>`).join('');
const fileBtn = (label, cls = 'btn primary big') => `<label class="${cls} file-btn">${I.download}${label}<input type="file" accept=".json,application/json" data-in="recipeFile" hidden></label>`;
function recLibHTML(back) {
  const p = packNow(), ng = foodOf(store.active).noGluten;
  if (!set().recipePack) return `${fsHead('Recetario', back)}<div class="sheet-body rc-sheet"><div class="fd-hero"><span class="fd-em xl" aria-hidden="true">🫙</span><h3>Tu recetario</h3><p class="fd-why">Las recetas de tus libros (ensaladas en frasco y aderezos) se guardan solo en este teléfono. Abre el archivo del recetario que te enviaron.</p></div>${fileBtn('Importar recetario')}<p class="gf center">El archivo se llama «recetario-anita.json». Si lo recibiste por WhatsApp o correo, primero guárdalo en Archivos.</p></div>`;
  if (!p) return `${fsHead('Recetario', back)}<div class="sheet-body rc-sheet"><p class="gf center">Cargando…</p></div>`;
  const books = p.books.map(b => `<button class="rc-book" data-a="fsGo" data-v="book" data-id="${esc(b.id)}">${b.cover ? `<img src="${b.cover}" alt="" loading="lazy">` : ''}<span><b>${esc(b.title)}</b><em>${p.recipes.filter(r => r.book === b.id && recipeOk(r, ng)).length} recetas${ng ? ' sin gluten' : ''}</em></span><span class="chev">${I.chevR}</span></button>`).join('');
  return `${fsHead('Recetario', back)}<div class="sheet-body rc-sheet"><div class="rc-books">${books}</div>
    ${group([row({ title: 'Solo sin gluten', sub: 'Oculta las recetas con gluten', right: toggle('food:noGluten', ng, `data-id="${store.active.id}"`) })])}
    <p class="gf center">Guardado solo en este teléfono · ${p.recipes.length} recetas</p></div>`;
}
function recBookHTML(id) {
  const p = packNow(), b = p && p.books.find(x => x.id === id); if (!b) return recLibHTML(true);
  const ng = foodOf(store.active).noGluten, list = p.recipes.filter(r => r.book === id);
  const guide = (b.guide || []).map((g, i) => row({ icon: `<span class="ri-ms">${I.info}</span>`, title: esc(g.title), chev: true, a: 'fsGo', data: `data-v="guide" data-book="${esc(id)}" data-i="${i}"` }));
  if (b.notice) guide.push(row({ icon: `<span class="ri-ms">${I.info}</span>`, title: esc(b.notice.title || 'Aviso'), chev: true, a: 'fsGo', data: `data-v="guide" data-book="${esc(id)}" data-i="notice"` }));
  const secs = (b.sections || []).map(s => {
    const rs = list.filter(r => r.section === s && recipeOk(r, ng)); if (!rs.length) return '';
    return group(rs.map(r => `<button class="row rc-row" data-a="fsGo" data-v="rec" data-id="${r.id}">${r.img ? `<img class="rc-th" src="${r.img}" alt="" loading="lazy">` : ''}<span class="rt"><span class="rtt">${esc(r.name)}</span><span class="rts">${esc((r.nutrition || '').replace(/^por 3 cdas\.: /, '').split(' · ').slice(0, 2).join(' · '))}</span></span><span class="chev">${I.chevR}</span></button>`), { header: esc(s) });
  }).join('');
  const hidden = list.filter(r => !recipeOk(r, ng)).length;
  return `${fsHead(b.title.replace(/^\d+\s+(Deliciosas\s+)?/, ''), true)}<div class="sheet-body rc-sheet">${b.cover ? `<img class="rc-cover" src="${b.cover}" alt="">` : ''}${b.subtitle ? `<p class="gf center">${esc(b.subtitle)}</p>` : ''}
    ${guide.length ? group(guide, { header: 'Guía' }) : ''}${secs}${hidden ? `<p class="gf center">${hidden} ${hidden === 1 ? 'receta oculta' : 'recetas ocultas'} por tener gluten.</p>` : ''}</div>`;
}
const recipeBody = r => `<div class="rc-top">${r.img ? `<div class="rc-side"><img src="${r.img}" alt="${esc(r.name)}"></div>` : ''}<div class="rc-head">
    <p class="lvl-k">${esc(r.section)}</p><h3 class="rc-title">${esc(r.name)}</h3><div class="rc-tags">${tagChips(r.tags)}</div>
    ${r.nutrition ? `<p class="rc-nut">${esc(r.nutrition)}</p>` : ''}${r.meta ? `<p class="rc-meta">${esc(r.meta)}</p>` : ''}</div></div>
    ${group(r.ingredients.map(t => `<div class="row rc-ing"><span class="rc-b"></span><span class="rt"><span class="rtt">${esc(t)}</span></span></div>`), { header: esc(r.ingHead || 'Ingredientes') })}
    <h3 class="gh">${esc(r.howHead || 'Cómo se hace')}</h3><div class="group rc-how"><p>${esc(r.how || '')}</p>${r.note ? `<p class="rc-noteline">${esc(r.note)}</p>` : ''}</div>`;
const guideBody = g => `${g.img ? `<img class="rc-float" src="${g.img}" alt="">` : ''}${blocksHTML(g.blocks)}`;
const recKind = r => (r.book === 'aderezos' ? 'Aderezo' : 'Ensalada');
const guideOf = (b, i) => (i === 'notice' ? b.notice : (b.guide || [])[+i]);
function recipeHTML(id) {
  const p = packNow(), r = p && p.recipes.find(x => x.id === id); if (!r) return recLibHTML(true);
  return `${fsHead(recKind(r), true)}<div class="sheet-body rc-sheet rc-rec">${recipeBody(r)}</div>`;
}
function recGuideHTML(bookId, i) {
  const p = packNow(), b = p && p.books.find(x => x.id === bookId); if (!b) return recLibHTML(true);
  const g = guideOf(b, i); if (!g) return recBookHTML(bookId);
  return `${fsHead(g.title, true)}<div class="sheet-body rc-sheet rc-guide">${guideBody(g)}</div>`;
}
// ── Recetas en la pestaña Movimientos (v1.30): un bloque grande por libro y, dentro, sus secciones
const recRow = r => `<button class="row rc-row" data-a="recOpen" data-id="${r.id}">${r.img ? `<img class="rc-th" src="${r.img}" alt="" loading="lazy">` : ''}<span class="rt"><span class="rtt">${esc(r.name)}</span><span class="rts">${esc((r.nutrition || '').replace(/^por 3 cdas\.: /, '').split(' · ').slice(0, 2).join(' · '))}${(r.tags || []).includes('AP') ? ' · alta en proteína' : ''}</span></span><span class="chev">${I.chevR}</span></button>`;
const recMatch = (r, q) => !q || fold(`${r.name} ${r.section} ${r.ingredients.join(' ')}`).includes(fold(q));
const recCount = (n, ng) => `${n} ${n === 1 ? 'receta' : 'recetas'}${ng ? ' sin gluten' : ''}`;
const bookHead = (b, n, ng, btn = false) => `<${btn ? `button class="rb-head rb-card" data-a="recBook" data-id="${esc(b.id)}"` : 'div class="rb-head"'}>${b.cover ? `<img src="${b.cover}" alt="" loading="lazy">` : ''}<div><h2>${esc(b.title)}</h2>${b.subtitle ? `<p>${esc(b.subtitle)}</p>` : ''}<em>${recCount(n, ng)}</em></div>${btn ? `<span class="chev">${I.chevR}</span>` : ''}</${btn ? 'button' : 'div'}>`;
const bookShort = b => b.title.replace(/^\d+\s+(Deliciosas\s+)?/, '');
const recBackLabel = () => { const st = nav.stacks[nav.tab], pv = st[st.length - 2], p = packNow(), b = pv && pv.v === 'recBook' && p && p.books.find(x => x.id === pv.id); return b ? bookShort(b) : 'Recetas'; };
// un libro: guía + sus secciones (con búsqueda dentro del libro)
function bookList(b, q) {
  const p = packNow(), ng = foodOf(store.active).noGluten, list = p.recipes.filter(r => r.book === b.id && recipeOk(r, ng) && recMatch(r, q));
  let html = '';
  if (!q) {
    const gs = (b.guide || []).map((g, i) => row({ icon: `<span class="ri-ms">${I.info}</span>`, title: esc(g.title), chev: true, a: 'recGuide', data: `data-book="${esc(b.id)}" data-i="${i}"` }));
    if (b.notice) gs.push(row({ icon: `<span class="ri-ms">${I.info}</span>`, title: esc(b.notice.title || 'Aviso'), chev: true, a: 'recGuide', data: `data-book="${esc(b.id)}" data-i="notice"` }));
    if (gs.length) html += group(gs, { header: 'Guía' });
  }
  (b.sections || []).forEach(s => { const rs = list.filter(r => r.section === s); if (rs.length) html += group(rs.map(recRow), { header: esc(s) }); });
  return list.length ? html : `<p class="empty">Ninguna receta coincide con «${esc(q)}».</p>`;
}
// portada de Recetas: los dos libros como bloques grandes; con búsqueda, los resultados de ambos
function recipesList() {
  const p = packNow(); if (!p) return '';
  const ng = foodOf(store.active).noGluten, q = ui.rq.trim();
  if (!q) return `<div class="rb-books">${p.books.map(b => bookHead(b, p.recipes.filter(r => r.book === b.id && recipeOk(r, ng)).length, ng, true)).join('')}</div>`;
  let html = '', total = 0;
  p.books.forEach(b => {
    const list = p.recipes.filter(r => r.book === b.id && recipeOk(r, ng) && recMatch(r, q)); total += list.length;
    if (list.length) html += group(list.map(recRow), { header: `${esc(b.title)} · ${list.length}` });
  });
  return total ? html : `<p class="empty">Ninguna receta coincide con «${esc(q)}».</p>`;
}
function recipesPage() {
  if (!set().recipePack) return `<div class="fd-hero"><span class="fd-em xl" aria-hidden="true">🫙</span><h3>Tu recetario</h3><p class="fd-why">Las recetas de tus libros (ensaladas en frasco y aderezos) se guardan solo en este teléfono. Abre el archivo del recetario que te enviaron.</p></div>${fileBtn('Importar recetario')}<p class="gf center">El archivo se llama «recetario-anita.json». Si lo recibiste por WhatsApp o correo, primero guárdalo en Archivos.</p>`;
  if (!packNow()) { loadPack().then(p => { if (!p) { delete set().recipePack; store.save(); } if (nav.tab === 'moves' && ui.movesMode === 'recipes') render(); }); return '<p class="gf center">Cargando recetas…</p>'; }
  const ng = foodOf(store.active).noGluten;
  return `<div class="searchbar">${I.search}<input type="search" placeholder="Buscar receta o ingrediente" value="${esc(ui.rq)}" data-in="rsearch" autocomplete="off" aria-label="Buscar receta"></div>
    <div class="chips"><button class="chip ${ng ? 'on' : ''}" data-a="recGluten" aria-pressed="${ng}">${ng ? I.check : ''}Solo sin gluten</button></div>
    <div id="recList">${recipesList()}</div>`;
}
// pila de vistas de la hoja de alimentación
function fsHTML() {
  const st = ui.fs || [{ v: 'food' }], top = st[st.length - 1], back = st.length > 1;
  if (top.v === 'lib') return recLibHTML(back);
  if (top.v === 'book') return recBookHTML(top.id);
  if (top.v === 'rec') return recipeHTML(top.id);
  if (top.v === 'guide') return recGuideHTML(top.book, top.i);
  if (top.v === 'ch') return foodSheetHTML(store.active.id, top.id);
  return foodSheetHTML(store.active.id);
}
function fsShow(first) {
  const html = fsHTML();
  if (first || !$('#sheet-layer.show .sheet.fd-layer')) openSheet(html, { cls: 'tall fd-layer' }); else { refreshSheet(html); const sh = $('#sheet-layer .sheet'); if (sh && !first) sh.scrollTop = 0; }
  const top = (ui.fs || [])[ui.fs.length - 1];
  if (top && top.v !== 'food' && set().recipePack && !packNow()) loadPack().then(p => { if (!p) { delete set().recipePack; store.save(); } if ($('#sheet-layer.show .sheet.fd-layer')) refreshSheet(fsHTML()); });
}
const foodRefresh = () => { if ($('#sheet-layer.show .sheet.fd-layer') && ['food', 'ch'].includes((ui.fs || []).slice(-1)[0].v)) refreshSheet(fsHTML()); render(); };
// Historial → Actividad: tarjeta de alimentación y su hoja (desafíos cumplidos, días marcados, recetas, XP)
function foodHistHTML(pr) {
  if (!foodOn() && !pr.food) return '';
  const st = foodStats(pr), c = pr.food ? current(foodOf(pr)) : null;
  return `<button class="card ach-card" data-a="foodHistOpen" data-id="${pr.id}"><span class="ach-ic leaf">${I.leaf}</span><span class="rt"><span class="rtt">Alimentación · ${st.foodDone} ${st.foodDone === 1 ? 'desafío cumplido' : 'desafíos cumplidos'}</span><span class="rts">${st.foodDays} ${st.foodDays === 1 ? 'día marcado' : 'días marcados'}${st.foodRecipes ? ` · ${st.foodRecipes} ${st.foodRecipes === 1 ? 'receta' : 'recetas'}` : ''}${c ? ` · Ahora: ${esc(foodText(c.title, pr))}` : ''}</span></span><span class="chev">${I.chevR}</span></button>`;
}
function foodHistSheetHTML(pid) {
  const pr = store.profile(pid), f = foodOf(pr), st = foodStats(pr), xp = foodXP(pr);
  const done = [...f.done].sort((x, y) => (x.date < y.date ? 1 : -1)).map(d => { const c = CHALLENGES.find(x => x.id === d.id); return c ? row({ icon: `<span class="fd-pe">${c.e}</span>`, title: esc(foodText(c.title, pr)), sub: c.t === 'recipe' ? 'Receta' : `${c.target} ${c.target === 1 ? 'vez' : 'días'}`, right: `<span class="muted">${dShort(d.date)}</span>` }) : ''; });
  const skipped = Object.keys(f.skips).filter(id => !f.done.some(d => d.id === id)).length;
  return `<div class="sheet-head"><span></span><h2>Alimentación</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    <div class="stats"><div><b>${st.foodDone}</b><span>Desafíos</span></div><div><b>${st.foodDays}</b><span>Días</span></div><div><b>${st.foodRecipes}</b><span>Recetas</span></div><div><b>${xp.toLocaleString('es')}</b><span>XP</span></div></div>
    ${pid === store.active.id ? `<button class="btn tinted big" data-a="foodOpen">${I.leaf}Ver el desafío de hoy</button>` : ''}
    ${done.length ? group(done, { header: 'Cumplidos', footer: skipped ? `${skipped} ${skipped === 1 ? 'desafío saltado espera' : 'desafíos saltados esperan'} al final de la fila.` : '' }) : '<p class="gf center">Aún no hay desafíos cumplidos. El primero es fácil: un kiwi.</p>'}
    ${pr.habit && Object.keys(pr.habit.log || {}).length ? `<p class="gf">Incluye ${Object.keys(pr.habit.log).length} días del hábito «1 % mejor» de la versión anterior.</p>` : ''}</div>`;
}
// logros de alimentación: se revisan al cumplir un desafío
function foodMilestones(pid) {
  const pr = store.profile(pid), have = pr.milestones || (pr.milestones = {});
  const ids = newMilestones(profEntries(pid), pid, goalOf(pid), have, foodStats(pr));
  ids.forEach(id => { have[id] = todayISO(); });
  return ids.length ? MILESTONE_BY_ID[ids[ids.length - 1]] : null;
}
async function importRecipes(file) {
  if (!file) return;
  try {
    toast('Importando recetario…', 6000);
    const d = JSON.parse(await file.text()), p = await savePack(d);
    set().recipePack = packSummary(p); store.save();
    toast(`Listo: ${p.recipes.length} recetas guardadas en este teléfono`, 2600);
    if ($('#sheet-layer.show .sheet.fd-layer')) refreshSheet(fsHTML()); render();
  } catch (e) { toast(e instanceof SyntaxError ? 'Ese archivo no es un recetario válido' : (e.message || 'No se pudo importar'), 3200); }
}

// ── actividades registradas a mano (bicicleta, caminata…): cuentan para la meta, el calendario y los totales; no para la rotación ni el mapa muscular
const actOf = x => ACTIVITY_BY_ID[x.activity] || ACTIVITY_BY_ID.otra;
const intName = v => (INTENSITIES.find(i => i[0] === v) || [])[1] || '';
const kmText = km => `${(+km).toLocaleString('es', { maximumFractionDigits: 1 })} km`;
function actRow(x, pr, kc) {
  const a = actOf(x);
  return row({ icon: `<span class="ri-act">${I[a.icon] || I.pulse}</span>`, title: esc(a.name), sub: `${new Date(x.date).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmtMin(x.secs)}${x.km ? ' · ' + kmText(x.km) : ''}${intName(x.intensity) ? ' · ' + intName(x.intensity).toLowerCase() : ''}${kc ? ' · ' + kc : ''}`, chev: true, a: 'actEdit', data: `data-id="${x.id}"` });
}
function actCalc(d) {
  const mins = parseFloat(String(d.mins).replace(',', '.')), km = parseFloat(String(d.km).replace(',', '.'));
  const ok = mins >= 1 && mins <= 720;
  return { mins, km: ACTIVITY_BY_ID[d.type].km && km > 0 ? Math.round(km * 10) / 10 : 0, ok, r: ok ? activityKcal(store.profile(d.pid), { activity: d.type, intensity: d.intensity, km: ACTIVITY_BY_ID[d.type].km && km > 0 ? km : 0, mins }, kcalOpts()) : null };
}
const actKcalText = d => { const c = actCalc(d); return c.ok ? `${kcalText(c.r.kcal) || '—'}${c.r.estimated ? ' · estimado' : ''} · MET ${fmt1(c.r.met)}` : 'Escribe la duración para ver las calorías estimadas.'; };
function actSheetHTML() {
  const d = ui.act, pr = store.profile(d.pid), edit = !!d.id, a = ACTIVITY_BY_ID[d.type];
  return `<div class="sheet-head"><button class="navbtn" data-a="closeSheet">Cancelar</button><h2>${edit ? 'Editar actividad' : 'Registrar actividad'}</h2><button class="navbtn strong" data-a="actSave">Guardar</button></div><div class="sheet-body">
    <div class="group"><div class="actchips" role="group" aria-label="Tipo de actividad">${ACTIVITIES.map(x => `<button class="chip ${x.id === d.type ? 'on' : ''}" data-a="actType" data-v="${x.id}" aria-pressed="${x.id === d.type}">${I[x.icon]}${x.name}</button>`).join('')}</div></div>
    ${group([row({ title: 'Fecha', right: `<input class="inline short" type="date" data-in="actDraft" data-k="date" value="${esc(d.date)}" max="${todayISO()}">` }),
      row({ title: 'Duración (min)', right: `<input class="inline short" type="number" inputmode="numeric" min="1" max="720" data-in="actDraft" data-k="mins" value="${esc(d.mins)}" placeholder="Ej. 45">` }),
      ...(a.km ? [row({ title: 'Distancia (km)', sub: 'Opcional', right: `<input class="inline short" type="number" inputmode="decimal" step="0.1" min="0" max="500" data-in="actDraft" data-k="km" value="${esc(d.km)}" placeholder="Ej. 15">` })] : []),
      `<div class="row stack"><span class="rt"><span class="rtt">Intensidad</span></span>${seg('actInt', '', INTENSITIES, d.intensity)}</div>`],
      { footer: `Para ${esc(pr.name)}.${d.type === 'bici' ? ' Con la distancia, la bicicleta usa la velocidad media; sin ella, la intensidad.' : ''}` })}
    <p class="gf center" id="actKcal">${esc(actKcalText(d))}</p>
    ${d.err ? `<p class="gf err">${esc(d.err)}</p>` : ''}
    ${edit ? group([row({ title: '<span class="danger">Eliminar actividad</span>', a: 'actDel' })]) : ''}</div>`;
}

// texto de una dosis para las sugerencias: «12–15 reps», «30 s»
const doseNum = d => d.type === 'ladder' ? `escalera ${d.from}→${d.to}` : d.type === 'time' ? fmtSecs(d.secs) : `${d.min === d.max ? d.min : `${d.min}–${d.max}`}${d.unit && d.unit !== 'reps' ? ' ' + d.unit : ''}`;
// alternativa más fácil: mismo grupo, músculo en foco en común, nivel ≤, solo implementos del plan, que no esté ya en el bloque (prefiere nivel menor)
function easierAlt(plan, sec, X) {
  const eq = new Set(['ninguno', ...equipOf(plan)]), here = new Set(sec.items.map(i => i.move));
  const fx = new Set((X.focus || []).flatMap(n => canonicalMuscles(n))), ov = m => (m.focus || []).flatMap(n => canonicalMuscles(n)).filter(n => fx.has(n)).length;
  return MOVES.filter(m => m.id !== X.id && !here.has(m.id) && groupOf(m) === groupOf(X) && (m.level || 1) <= (X.level || 1) && (m.equipment || []).every(e => eq.has(e)) && ov(m) > 0)
    .sort((a, b) => ((a.level || 1) - (b.level || 1)) || (ov(b) - ov(a)) || a.name.localeCompare(b.name, 'es'))[0] || null;
}

// ───────────────────────── VISTAS
const VIEWS = {
  home() {
    const s = S(), p = nextPlan() || store.plan(s.activePlanId) || s.plans[0];
    const now = today(), goal = goalOf(s.activeProfile);
    const week = weekSessions(), trainedDays = new Set(week.map(h => (new Date(h.date).getDay() + 6) % 7));
    const dateStr = now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    let html = '';
    if (!standalone() && !ui.dismissedInstall) html += `<div class="card install">${I.share}<div><b>Instala la app</b><p>Así tus datos no se borran. Toca <b>Compartir → Agregar a inicio</b>.</p></div><button class="iconbtn" data-a="dismissInstall" aria-label="Cerrar">${I.x}</button></div>`;
    // semana: solo los círculos con la letra del día (lleno = entrenó); el detalle está en la racha y en Historial
    html += `<div class="wk-dots" role="img" aria-label="Esta semana: ${trainedDays.size} ${trainedDays.size === 1 ? 'día' : 'días'} con ejercicio de ${goal} de tu meta">${DAYS.map((d, i) => `<span class="wd ${trainedDays.has(i) ? 'on' : ''} ${i === (now.getDay() + 6) % 7 ? 'td' : ''}">${d}</span>`).join('')}</div>`;
    html += foodCardHTML(s.activeProfile);
    // oferta amable de recordatorios (una vez, tras la 2.ª sesión completa; se puede descartar para siempre)
    if (!s.settings.reminderOffer && !remOf(store.active).on && profEntries(s.activeProfile).filter(h => !h.partial).length >= 2) html += `<div class="card install offer">${I.bell}<div><b>¿Te recordamos entrenar?</b><p>Elige días y hora; aparece en tu Calendario con una alerta.</p><div class="offer-btns"><button class="btn tinted small" data-a="offerGo">Configurar</button><button class="btn plain small" data-a="offerNo">Ahora no</button></div></div><button class="iconbtn" data-a="offerNo" aria-label="Descartar">${I.x}</button></div>`;
    if (p) {
      const nSec = p.sections.filter(x => x.items.length).length, eq = equipOf(p);
      const thumbs = [...new Set(p.sections.flatMap(x => x.items.map(it => it.move)))].map(id => MOVE_BY_ID[id]).filter(Boolean).slice(0, 4);
      const pp0 = isDuo(p) ? people(p) : null;
      html += `<div class="card today"><div class="today-top"><p class="eyebrow">${s.history.length ? 'Te toca hoy' : 'Para empezar'}${isDuo(p) ? ' · en pareja' : ''}</p><div class="thumbstack">${thumbs.map(m => thumb(m, 1, pp0 ? pp0[0].model : undefined)).join('')}</div></div>
        <h2>${esc(p.name)}</h2><p class="sub">${esc(isDuo(p) ? people(p).map(x => x.name).join(' + ') : (p.subtitle || ''))}</p>
        <div class="mchips eqrow ${ui.eqOpen.home ? 'open' : ''}"><span class="mchip">${I.clock}${planMins(p)}</span>${kcalChip(planKcal(p))}<span class="mchip">${I.grid}${nSec} ${nSec === 1 ? 'bloque' : 'bloques'}</span>${eqChips(eq.length ? eq : ['ninguno'], 'home', { plan: p.id })}</div>
        ${novHTML(p, 'home')}
        <button class="btn primary cta big" data-a="start" data-id="${p.id}">${I.play}Comenzar</button>
        <button class="btn plain" data-a="openPlan" data-id="${p.id}">Ver plan</button></div>`;
    }
    html += group([row({ icon: `<span class="ri-sp">${spotifyBadge()}</span>`, title: 'Música', sub: 'Playlists de Spotify para entrenar', a: 'musicOpen', chev: true })], { cls: 'music-group' });
    const st = store.starred(), others = st.filter(pl => !p || pl.id !== p.id), arch = s.plans.filter(pl => !pl.starred && (!p || pl.id !== p.id));
    if (others.length) html += group(others.map(planRow), { header: 'Tus planes destacados' });
    const archQ = arch.filter(pl => pl.quick), archO = arch.filter(pl => !pl.quick);
    const archBody = archO.map(planRow).join('') + (archQ.length ? `<div class="arch-sub">${I.moon}<span>Rápidos · lunas</span><em>5–12 min</em></div>${archQ.map(planRow).join('')}` : '');
    if (arch.length) html += `<div class="group archive"><button class="row archive-head" data-a="toggleArchive" aria-expanded="${!!ui.archiveOpen}"><span class="rt"><span class="rtt">Archivado</span><span class="rts">${arch.length} ${arch.length === 1 ? 'plan' : 'planes'} sin destacar</span></span><span class="chev ${ui.archiveOpen ? 'open' : ''}">${I.chevR}</span></button>${ui.archiveOpen ? archBody : ''}</div>`;
    html += group([row({ icon: `<span class="ri-plus">${I.plus}</span>`, title: '<span class="accent">Crear plan nuevo</span>', a: 'newPlan' })], { header: others.length || arch.length ? '' : 'Tus planes' });
    const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
    return { title: `Hola, ${store.active.name || ''}`.trim(), kicker: cap(dateStr), large: true, html, titleRight: `<div class="tr-chips">${levelChip(s.activeProfile)}${streakChip(s.activeProfile)}</div>` };
  },

  plan(t) {
    const p = store.plan(t.id);
    if (!p) return { title: 'Plan', html: '<p class="empty">Este plan ya no existe.</p>' };
    const editing = !!ui.editing[p.id], duo = isDuo(p), pp = people(p);
    const right = `${starBtn(p, 'nav')}<button class="navbtn strong" data-a="toggleEdit" data-id="${p.id}">${editing ? 'Listo' : 'Editar'}</button>`;
    let html;
    if (editing) {
      html = `<div class="plan-head edit-head"><input class="t" data-in="planName" data-p="${p.id}" value="${esc(p.name)}" placeholder="Nombre del plan" maxlength="40" aria-label="Nombre del plan" autocomplete="off"><input class="s" data-in="planSub" data-p="${p.id}" value="${esc(p.subtitle || '')}" placeholder="Descripción (opcional)" maxlength="60" aria-label="Descripción" autocomplete="off"></div>`;
    } else {
      html = `<div class="plan-head"><h1>${esc(p.name)}</h1>${duo ? `<p class="muted">${I.figure} ${esc(pp[0].name)} + ${esc(pp[1].name)}</p>` : (p.subtitle ? `<p class="muted">${esc(p.subtitle)}</p>` : '')}
      <div class="meta"><span>${I.clock}${planMins(p)}</span><button class="kchip" data-a="kcalInfo" aria-label="Cómo se estiman las calorías">${I.flame}${kcalText(planKcal(p).kcal) || '—'}${planKcal(p).estimated ? ' · estimado' : ''}</button>${p.frequency ? `<span>${I.calendar}${esc(p.frequency)}</span>` : ''}${duo ? '<span class="pill">En pareja</span>' : ''}</div>
      ${equipOf(p).length ? `<div class="mchips eqrow plan-eq ${ui.eqOpen['plan:' + p.id] ? 'open' : ''}">${eqChips(equipOf(p), 'plan:' + p.id, { plan: p.id })}</div>` : ''}
      <div class="btnrow"><button class="btn primary cta" data-a="start" data-id="${p.id}">${I.play}Comenzar</button><button class="btn tinted icon" data-a="planMenu" data-id="${p.id}" aria-label="Más opciones" style="min-height:60px;border-radius:20px">${I.more}</button></div>
      ${p.goal ? `<p class="goal">${esc(p.goal)}</p>` : ''}</div>`;
      if (p.updateAvailable && store.isBuiltin(p.id)) html += `<div class="card upd">${I.sparkle}<div><b>Hay una versión nueva de ${esc(p.name)}</b><p>Más ejercicios multiarticulares, calentamiento de 2 minutos y un final que quema. Tu versión tiene cambios tuyos: tú decides.</p><div class="offer-btns"><button class="btn tinted small" data-a="planUpdate" data-id="${p.id}">Usar la nueva</button><button class="btn plain small" data-a="planKeep" data-id="${p.id}">Mantener la mía</button></div></div></div>`;
      html += novHTML(p, 'plan');
    }
    let mapLoad = null, mapOpts = null;
    if (!editing) {
      const who = mmPerson(p);
      mapLoad = planLoad(p, who); mapOpts = { gender: duo ? pp[who].model : store.active.gender };
      html += mmCardHTML({ id: 'mmPlan', head: duo ? seg('mmPerson', `data-p="${p.id}"`, pp.map((x, k) => [k, esc(x.name)]), who) : '' });
    }
    p.sections.forEach((sec, si) => {
      const head = `<span class="gh-row"><span class="badge sm">${BADGE[si] || si + 1}</span><span class="gh-name">${esc(sec.name)}</span><span class="gh-meta">${secShort(sec)}</span>${editing ? '' : `<button class="mini" data-a="startSection" data-p="${p.id}" data-s="${si}" aria-label="Comenzar solo este bloque">${I.play}</button>`}</span>`;
      const rows = [];
      if (editing) rows.push(row({ icon: `<span class="ri-plus">${I.gear}</span>`, title: 'Bloque, rondas y descanso', sub: esc(secSub(sec)), a: 'editSection', data: `data-p="${p.id}" data-s="${si}"`, chev: true }));
      sec.items.forEach((it, ii) => {
        const m = MOVE_BY_ID[it.move]; if (!m) return;
        const mb = duo && it.b ? MOVE_BY_ID[it.b.move] : null;
        const d = doseOf(it);
        const icon = duo && mb ? `<span class="duo-th">${thumb(m, 1, pp[0].model)}${thumb(mb, 1, pp[1].model)}</span>` : thumb(m);
        const title = duo && mb ? (mb.id === m.id ? esc(m.name) : `${esc(m.name)} <span class="muted">/</span> ${esc(mb.name)}`) : esc(m.name);
        const dtxt = esc(doseText(d)), sub = duo && mb ? `${esc(pp[0].name)}: ${dtxt} · ${esc(pp[1].name)}: ${esc(doseText(doseOf(it.b)))}` : (d.note ? esc(d.note) : '');
        const base = `data-p="${p.id}" data-s="${si}" data-i="${ii}"`;
        if (editing) rows.push(`<div class="row edit withthumb ${duo ? 'duorow' : ''}"><button class="del" data-a="delItem" ${base} aria-label="Quitar">${I.minusCircle}</button>${icon}<button class="rt plain" data-a="editItem" ${base}><span class="rtt">${title}</span><span class="rts accent">${duo && mb ? sub : dtxt}${!duo && d.note ? ' · ' + esc(d.note) : ''}</span></button><span class="reorder"><button data-a="moveItem" ${base} data-d="-1" ${ii === 0 ? 'disabled' : ''} aria-label="Subir">${I.up}</button><button data-a="moveItem" ${base} data-d="1" ${ii === sec.items.length - 1 ? 'disabled' : ''} aria-label="Bajar">${I.down}</button></span></div>`);
        else rows.push(row({ icon, title: `${sec.kind === 'circuit' && BADGE[si] !== 'A' ? `<span class="ord">${BADGE[si]}.${ii + 1}</span>` : ''}${title}`, sub: duo && mb ? sub : sub, right: duo && mb ? '' : `<span class="dose">${dtxt}</span>`, chev: true, a: duo ? 'editItem' : 'openMove', data: duo ? base : `data-id="${m.id}"`, cls: 'withthumb' + (duo ? ' duorow' : '') }));
      });
      if (editing) rows.push(row({ icon: `<span class="ri-plus">${I.plus}</span>`, title: '<span class="accent">Añadir movimiento</span>', a: 'addMoves', data: `data-p="${p.id}" data-s="${si}"` }));
      if (!sec.items.length && !editing) rows.push(row({ title: '<span class="muted">Sin movimientos</span>' }));
      html += group(rows, { header: head, footer: !editing && sec.note ? esc(sec.note) : '' });
    });
    if (editing) html += group([row({ icon: `<span class="ri-plus">${I.plus}</span>`, title: '<span class="accent">Añadir bloque</span>', a: 'addSection', data: `data-p="${p.id}"` })]);
    if (editing) html += `<p class="gf center">Toca un ejercicio para cambiar su dosis. Usa las flechas para ordenar.</p>`;
    return { title: p.name, backLabel: 'Entrenar', right, html, after: mapLoad ? () => mountMapCard('mmPlan', mapLoad, mapOpts) : null };
  },

  catalog() {
    const nF = nFilters(ui.f);
    const active = [...ui.f.g.map(v => ['g', v, GROUP_NAME[v] || v]), ...ui.f.m.map(v => ['m', v, v]), ...ui.f.e.map(v => ['e', v, EQ[v] || v]), ...ui.f.l.map(v => ['l', v, LEVEL_NAME[v] || v])];
    const html = `<div class="searchbar">${I.search}<input type="search" placeholder="Buscar movimiento o músculo" value="${esc(ui.q)}" data-in="search" autocomplete="off" aria-label="Buscar"></div>
      <div class="chips"><button class="chip filter ${nF ? 'on' : ''}" data-a="openFilters">${I.sliders}Filtros${nF ? `<span class="n">${nF}</span>` : ''}</button>${active.map(([k, v, n]) => `<button class="chip removable" data-a="fRemove" data-k="${k}" data-v="${esc(v)}" aria-label="Quitar filtro ${esc(n)}">${esc(n)}${I.x}</button>`).join('')}</div>
      <div id="catList">${catalogList()}</div>`;
    const sw = to => `<button class="mode-btn" data-a="movesMode" data-v="${to}">${to === 'recipes' ? I.jar : I.grid}${to === 'recipes' ? 'Recetas' : 'Movimientos'}</button>`;
    if (ui.movesMode === 'recipes') return { title: 'Recetas', large: true, titleRight: sw('moves'), html: recipesPage() };
    return { title: 'Movimientos', large: true, titleRight: sw('recipes'), right: `<button class="navbtn" data-a="muscleMap">Músculos</button>`, html };
  },
  recBook(t) {
    const p = packNow(), b = p && p.books.find(x => x.id === t.id);
    if (!b) { if (set().recipePack && !p) loadPack().then(() => render()); return { title: 'Recetas', backLabel: 'Recetas', html: '<p class="gf center">Cargando recetas…</p>' }; }
    const ng = foodOf(store.active).noGluten, n = p.recipes.filter(r => r.book === b.id && recipeOk(r, ng)).length, q = (ui.rbq[b.id] || '').trim();
    return { title: bookShort(b), backLabel: 'Recetas', html: `${bookHead(b, n, ng)}
      <div class="searchbar rb-search">${I.search}<input type="search" placeholder="Buscar en este libro" value="${esc(ui.rbq[b.id] || '')}" data-in="rbsearch" data-id="${esc(b.id)}" autocomplete="off" aria-label="Buscar en ${esc(b.title)}"></div>
      <div id="rbList">${bookList(b, q)}</div>` };
  },
  recipe(t) {
    const p = packNow(), r = p && p.recipes.find(x => x.id === t.id);
    if (!r) return { title: 'Receta', backLabel: 'Recetas', html: '<p class="empty">Esta receta no está en este teléfono.</p>' };
    return { title: recKind(r), backLabel: recBackLabel(), html: `<div class="rc-rec rc-page">${recipeBody(r)}</div>` };
  },
  recGuide(t) {
    const p = packNow(), b = p && p.books.find(x => x.id === t.book), g = b && guideOf(b, t.i);
    if (!g) return { title: 'Guía', backLabel: 'Recetas', html: '<p class="empty">No disponible.</p>' };
    return { title: g.title, backLabel: recBackLabel(), html: `<div class="rc-guide rc-page">${guideBody(g)}</div>` };
  },

  move(t) {
    const m = MOVE_BY_ID[t.id];
    const keys = keyIdx(m);
    const cur = ui.moveShow[m.id] ?? 0;
    const inPlans = [];
    S().plans.forEach(p => p.sections.forEach(sec => sec.items.forEach(it => { if (it.move === m.id || (it.b && it.b.move === m.id)) inPlans.push(`${p.name} · ${sec.name}`); })));
    if (ui.moveAuto !== m.id) { ui.moveAuto = m.id; stopAnim(); anim = { id: m.id }; } // al abrir, se anima solo
    const playing = anim && anim.id === m.id;
    let html = mediaHTML(m, cur, { id: 'mv', cls: 'viewer' });
    html += `<div class="viewer-ctl">${seg('showPos', `data-id="${m.id}"`, keys.map((k, n) => [k, `${n + 1} · ${esc(m.positions[k].label)}`]), playing ? -1 : cur)}<button class="iconbtn tinted" data-a="animMove" data-id="${m.id}" aria-label="${playing ? 'Detener animación' : 'Ver animación'}">${playing ? I.pause : I.play}</button></div>
      <h1 class="detail-title">${esc(m.name)}</h1>${m.alias ? `<p class="muted center">${esc(m.alias)}</p>` : ''}
      <div class="keycue">${I.check}<span>${esc(m.cue)}</span></div>${m.setup ? `<p class="setup">${I.info}<span>${esc(m.setup)}</span></p>` : ''}`;
    html += group([row({ title: 'En foco', right: `<span class="tags">${m.focus.map(f => `<span class="tag"><u></u>${esc(f)}</span>`).join('')}</span>`, cls: 'tall' }),
      ...(m.support.length ? [row({ title: 'Apoyo', right: `<span class="tags">${m.support.map(f => `<span class="tag"><u class="s"></u>${esc(f)}</span>`).join('')}</span>`, cls: 'tall' })] : []),
      row({ title: 'Implementos', right: `<span class="mchips eqrow inl">${eqChips(m.equipment, 'move:' + m.id, { limit: 99 })}${m.load ? `<span class="muted">${esc(m.load)}</span>` : ''}</span>`, cls: 'tall' }),
      row({ title: 'Dosis sugerida', right: `<span class="muted">${esc(doseText(m.dose))}</span>` })], { header: 'Detalles' });
    html += mmCardHTML({ id: 'mmMove', hint: 'El tono más intenso es el músculo en foco; el más suave, el de apoyo.' });
    html += group(m.tips.map((tp, i) => `<div class="row tip"><span class="num">${i + 1}</span><span class="rt"><span class="rtt">${esc(tp)}</span></span></div>`), { header: 'Técnica' });
    html += group(keys.map((k, n) => { const ps = m.positions[k]; return row({ icon: `<span class="badge sm">${n + 1}</span>`, title: esc(ps.label), right: `<span class="breath-txt ${ps.breath}">${ps.breath === 'in' ? 'Inhala' : 'Exhala'} · ${esc(ps.verb)}</span>` }); }), { header: 'Respiración', footer: 'Indica cómo respirar para llegar a cada posición. El borde de la imagen es azul, con un brillo que se expande, al inhalar (flecha ↑), y rojo, con una línea doble fina y un brillo suave, al exhalar (flecha ↓).' });
    html += group([...inPlans.map(x => row({ title: esc(x) })), row({ icon: `<span class="ri-plus">${I.plus}</span>`, title: '<span class="accent">Añadir a un plan</span>', a: 'addToPlan', data: `data-id="${m.id}"` })], { header: 'En tus planes' });
    return { title: m.name, backLabel: nav.tab === 'moves' ? 'Movimientos' : 'Atrás', html, after: () => { startAnim(m.id, playing ? null : cur); mountMapCard('mmMove', muscleLoadFromMoves([m], MOVE_BY_ID, secsPerRep()), { gender: store.active.gender, format: moveFormat }); } };
  },

  history() {
    const pid = histPid(), pr = store.profile(pid), body = ui.histTab === 'body';
    const many = S().profiles.length > 1;
    let html = `<div class="histctl">${seg('histTab', '', [['act', 'Actividad'], ['body', 'Cuerpo']], ui.histTab)}${many ? seg('histProf', '', S().profiles.map(x => [x.id, esc(x.name)]), pid) : ''}</div>`;
    html += body ? bodyHTML(pr) : activityHTML(pr);
    const hd = body ? null : histMapData(pr);
    return { title: 'Historial', large: true, html, right: body ? `<button class="navbtn strong" data-a="bodyAdd" data-id="${pid}">Registrar</button>` : '', after: hd && hd.n ? () => mountMapCard('mmHist', hd.load, { gender: pr.gender, format: histFormat }) : null };
  },

  settings() {
    const st = set();
    const g = n => `${n} ${n === 1 ? 'sesión' : 'sesiones'}`;
    let html = '';
    html += group(S().profiles.map(pr => row({ icon: `<span class="avatar ${pr.gender}">${esc((pr.name || '?').trim().charAt(0).toUpperCase())}</span>`, title: esc(pr.name), sub: esc(profSub(pr)), right: pr.id === S().activeProfile ? '<span class="pill">Activo</span>' : '', chev: true, a: 'editProfile', data: `data-id="${pr.id}"` })),
      { header: 'Perfiles', footer: 'El perfil activo es quien entrena en los planes individuales. Su género define los dibujos y el tema automático.' });
    html += group([
      row({ title: 'Meta semanal', sub: `Sesiones por semana${S().profiles.length > 1 ? ' · ' + esc(store.active.name) : ''}`, right: stepper('goalStep', '', g(goalOf(S().activeProfile))) }),
      row({ title: 'Preparación', sub: 'Cuenta regresiva antes de empezar', right: stepper('setStep', 'data-k="getReady" data-min="0" data-max="30" data-st="1"', `${st.getReady} s`) }),
      row({ title: 'Descanso entre ejercicios', right: stepper('setStep', 'data-k="transition" data-min="0" data-max="60" data-st="5"', `${st.transition} s`) }),
      row({ title: 'Descanso entre bloques', right: stepper('setStep', 'data-k="sectionRest" data-min="0" data-max="180" data-st="15"', `${st.sectionRest} s`) }),
      segRow('Ritmo en pareja', st.duoGovern === 'time' ? 'Las repeticiones se pasan a segundos y se usa el ejercicio más largo.' : 'Si alguien hace repeticiones, el reloj espera a que ambas toquen «Hecho».', 'duoGovern', [['time', 'Manda el tiempo'], ['reps', 'Mandan las reps']], st.duoGovern),
      row({ title: 'Más opciones', sub: 'Cambio de lado, repeticiones, pantalla', a: 'openMore', chev: true }),
    ], { header: 'Entrenamiento', footer: 'Los cambios se aplican de inmediato, también durante un entrenamiento (botón ⚙︎ del reproductor).' });
    html += soundGroup(st, true);
    html += group([
      segRow('Tema', 'Auto usa rosa para perfiles de mujer y estándar para hombres.', 'theme', [['auto', 'Auto'], ['rosa', 'Rosa'], ['estandar', 'Estándar']], st.theme),
      segRow('Modo', null, 'appearance', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']], st.appearance),
      row({ title: 'Animar movimientos', sub: 'Alterna las posiciones durante el ejercicio', right: toggle('set:animate', st.animate) }),
      row({ title: 'Velocidad', sub: 'Segundos por posición en la animación', right: stepper('setStep', 'data-k="animSpeed" data-min="0.8" data-max="4" data-st="0.4"', `${st.animSpeed.toFixed(1)} s`) }),
    ], { header: 'Apariencia' });
    html += group([row({ title: 'Desafíos en Inicio', sub: 'Una meta de alimentación a la vez', right: toggle('set:foodTips', st.foodTips !== false) }),
      row({ title: 'Sin gluten', sub: esc(store.active.name), right: toggle('food:noGluten', foodOf(store.active).noGluten, `data-id="${store.active.id}"`) }),
      ...(st.recipePack ? [row({ icon: `<span class="ri-ms">${I.jar}</span>`, title: 'Recetario', sub: `${st.recipePack.n} recetas · solo en este teléfono`, a: 'recipesOpen', chev: true }), row({ title: '<span class="danger">Eliminar recetario</span>', a: 'recipeDel' })]
        : [`<label class="row file-row"><span class="ri"><span class="ri-ms">${I.jar}</span></span><span class="rt"><span class="rtt accent">Importar recetario</span><span class="rts">Archivo .json que te enviaron (queda solo en este teléfono)</span></span><input type="file" accept=".json,application/json" data-in="recipeFile" hidden></label>`])],
      { header: 'Alimentación' });
    html += `<span id="kcalGroup"></span>` + group([
      row({ title: 'Ajustar por mi metabolismo', sub: 'Cálculo más conservador con tu peso, estatura y edad. Apagado usa la fórmula estándar.', right: toggle('set:kcalCorrected', st.kcalCorrected) }),
      row({ title: 'Ajustar por la carga', sub: 'Suma un poco si usas mancuernas o kettlebell (según tus cargas en el perfil).', right: toggle('set:kcalLoad', st.kcalLoad) }),
      row({ title: 'Cómo se calcula', a: 'kcalInfo', chev: true }),
    ], { header: 'Calorías', footer: 'Siempre son una estimación, nunca una medida exacta.' });
    html += group([row({ icon: `<span class="ri-ms">${I.bell}</span>`, title: 'Recordatorios', sub: `${esc(store.active.name)} · ${esc(remSummary(store.active))}`, a: 'openReminders', chev: true })], { header: 'Recordatorios', footer: 'Aparecen en tu Calendario como un evento semanal con alerta. iOS no permite que una app web programe avisos por sí sola.' });
    html += group([
      row({ icon: `<span class="ri-ms">${I.heart}</span>`, title: 'Conectar con Apple Salud', sub: st.healthShortcut ? 'Atajo «' + esc(HEALTH.shortcutName) + '» instalado' : 'Importa peso y estatura, y guarda entrenamientos', a: 'healthOpen', data: `data-id="${S().activeProfile}"`, chev: true }),
      ...(st.healthShortcut ? [row({ title: 'Importar peso y estatura', sub: esc(store.active.name), a: 'healthImport', data: `data-id="${S().activeProfile}"`, chev: true }), row({ title: 'Pegar datos del atajo', sub: 'Si el Atajo abrió Safari en vez de la app', a: 'healthPaste', data: `data-id="${S().activeProfile}"`, chev: true }), row({ title: 'Guardar entrenamientos en Salud', sub: 'Botón «Guardar en Salud» al terminar', right: toggle('set:healthLog', st.healthLog) })] : []),
    ], { header: 'Apple Salud', footer: 'La app no accede a Salud: lo hace un Atajo de Apple que instalas una sola vez. Nada sale de tu teléfono salvo lo que tú envías al Atajo.' });
    html += group([
      row({ title: 'Exportar respaldo', sub: st.lastBackup ? `Último: ${new Date(st.lastBackup).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Aún no has exportado uno', a: 'exportData', chev: true }),
      row({ title: 'Importar respaldo', a: 'importData', chev: true }),
      row({ title: 'Almacenamiento', sub: 'Dónde se guardan tus datos', a: 'openStorage', chev: true }),
      row({ title: 'Restaurar planes originales', a: 'restorePlans', chev: true }),
      row({ title: '<span class="danger">Borrar todos los datos</span>', a: 'resetAll' }),
    ], { header: 'Datos', footer: 'Todo se guarda solo en este teléfono, sin cuentas. Exporta un respaldo de vez en cuando.' });
    html += group([row({ title: 'Cómo instalar en el iPhone', a: 'installHelp', chev: true }), row({ title: 'Versión', right: `<span class="muted">${APP_VERSION}</span>` })], { header: 'Acerca de' });
    return { title: 'Ajustes', large: true, html };
  },

  settingsReminders() {
    const pr = store.active, r = remOf(pr), st = set(), p = planForReminder();
    const days = DAY_ORDER.map(d => `<button class="daybtn ${r.days.includes(d) ? 'on' : ''}" data-a="remDay" data-d="${d}" aria-pressed="${r.days.includes(d)}" aria-label="${DAY_NAME[d]}">${DAY_LABEL[d]}</button>`).join('');
    let html = group([
      row({ title: 'Recordatorios', sub: esc(pr.name), right: toggle('rem:on', r.on) }),
      `<div class="row stack"><span class="rt"><span class="rtt">Días</span></span><div class="days-pick" role="group" aria-label="Días de la semana">${days}</div></div>`,
      row({ title: 'Hora', right: `<input class="inline short" type="time" data-in="remTime" value="${esc(r.time)}" aria-label="Hora del recordatorio">` }),
    ], { footer: r.on && r.days.length ? `«${esc(remTitle())}» · ${esc(daysText(r.days))} a las ${esc(r.time)}.` : (r.on ? 'Elige al menos un día.' : 'Apagados. Actívalos y guárdalos en tu Calendario.') });
    html += `<div class="rem-actions">`;
    if (st.healthShortcut) html += `<button class="btn primary big" data-a="remShortcut">${I.bell}${r.on ? 'Aplicar con el Atajo' : 'Quitar con el Atajo'}</button><p class="gf center">El Atajo «${esc(HEALTH.shortcutName)}» borra y vuelve a crear los eventos del calendario «${esc(HEALTH.calendarName)}». Tócalo cada vez que cambies algo.</p>`;
    html += `<button class="btn ${st.healthShortcut ? 'tinted' : 'primary'} big" data-a="remICS" ${r.on && !r.days.length ? 'disabled' : ''}>${I.download}${r.on ? 'Guardar en mi Calendario' : 'Quitar de mi Calendario'}</button><p class="gf center">Descarga un archivo .ics: al abrirlo, Calendario puede pedirte que reemplaces o quites el evento anterior.</p></div>`;
    if (!st.healthShortcut) html += group([row({ title: 'Con el Atajo «Entrena»', sub: 'Activar, cambiar y apagar desde la app, sin archivos', a: 'healthOpen', data: `data-id="${pr.id}"`, chev: true })]);
    void p;
    return { title: 'Recordatorios', backLabel: 'Ajustes', html };
  },

  settingsMore() {
    const st = set();
    let html = group([
      row({ title: 'Cambio de lado', right: stepper('setStep', 'data-k="switchSides" data-min="0" data-max="20" data-st="1"', `${st.switchSides} s`) }),
      row({ title: 'Cambio de posición', sub: 'Entre fases de un mismo ejercicio', right: stepper('setStep', 'data-k="phaseGap" data-min="0" data-max="15" data-st="1"', `${st.phaseGap} s`) }),
      row({ title: 'Descanso entre rondas', sub: st.roundRest ? 'Igual para todos los bloques' : 'El de cada bloque del plan', right: stepper('setStep', 'data-k="roundRest" data-min="0" data-max="180" data-st="15"', st.roundRest ? `${st.roundRest} s` : 'Plan') }),
    ], { header: 'Tiempos' });
    html += group([
      segRow('Ejercicios por repeticiones', st.repsMode === 'manual' ? 'Haces tus repeticiones a tu ritmo y tocas «Hecho».' : 'El reloj avanza solo (repeticiones máximas × segundos).', 'repsMode', [['manual', 'Manual'], ['auto', 'Con tiempo']], st.repsMode),
      row({ title: 'Segundos por repetición', sub: 'Para «Con tiempo» y para planes en pareja', right: stepper('setStep', 'data-k="secsPerRep" data-min="1" data-max="8" data-st="1"', `${st.secsPerRep} s`) }),
    ], { header: 'Repeticiones' });
    html += group([
      row({ title: 'Mantener pantalla encendida', sub: 'Durante el entrenamiento', right: toggle('set:wakeLock', st.wakeLock) }),
      row({ title: 'Sonar en modo silencio', sub: 'Apagado: los sonidos se mezclan con tu música y respetan el silencio', right: toggle('set:ignoreSilent', st.ignoreSilent) }),
    ], { header: 'Pantalla y sonido' });
    return { title: 'Más opciones', backLabel: 'Ajustes', html };
  },

  settingsStorage() {
    const st = set(), persisted = ui.persisted;
    const html = group([
      row({ title: 'Dónde se guardan', right: `<span class="muted">${standalone() ? 'App instalada' : 'Navegador'}</span>` }),
      row({ title: 'Protección contra borrado', right: `<span class="${persisted ? 'ok' : 'muted'}">${persisted == null ? '…' : persisted ? 'Activa' : (standalone() ? 'Instalada (sin límite)' : 'No')}</span>` }),
      row({ title: 'Último respaldo', right: `<span class="muted">${st.lastBackup ? new Date(st.lastBackup).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Nunca'}</span>` }),
    ], { footer: 'Todo se guarda solo en este teléfono, sin cuentas, y no caduca mientras uses la app instalada en la pantalla de inicio. En Safari (sin instalar), el iPhone puede borrar los datos tras 7 días sin abrirla. Safari y la app instalada no comparten datos.' });
    return { title: 'Almacenamiento', backLabel: 'Ajustes', html };
  },
};

// fila con título (y ayuda) y un control segmentado a todo el ancho debajo
const segRow = (title, sub, k, opts, cur) => `<div class="row stack"><span class="rt"><span class="rtt">${title}</span>${sub ? `<span class="rts">${sub}</span>` : ''}</span>${seg('setSeg', `data-k="${k}"`, opts, cur)}</div>`;

function soundGroup(st, music = false) {
  return group([
    row({ title: 'Sonidos', right: toggle('set:sound', st.sound) }),
    row({ title: 'Volumen', right: `<input type="range" min="0.1" max="1" step="0.1" value="${st.volume}" data-in="set:volume" class="slider" aria-label="Volumen">` }),
    row({ title: 'Pitidos finales', sub: 'Últimos segundos de cada ejercicio y descanso', right: stepper('setStep', 'data-k="beepLast" data-min="0" data-max="10" data-st="1"', st.beepLast ? `${st.beepLast} s` : 'No') }),
    row({ title: 'Voz guía', sub: 'Anuncia cada ejercicio en voz alta', right: toggle('set:voice', st.voice) }),
    row({ title: 'Hápticos', sub: 'Vibración breve en los cambios. En iPhone el navegador no la permite.', right: toggle('set:haptics', st.haptics) }),
    row({ title: 'Probar sonido', a: 'testSound', right: I.speaker, cls: 'accent-row' }),
    ...(music ? [row({ icon: `<span class="ri-sp">${spotifyBadge()}</span>`, title: 'Música', sub: 'Playlists de Spotify', a: 'musicOpen', chev: true })] : []),
  ], { header: 'Sonido y voz' });
}
function timesGroup(st) {
  return group([
    row({ title: 'Cuenta regresiva inicial', right: stepper('setStep', 'data-k="getReady" data-min="0" data-max="30" data-st="1"', `${st.getReady} s`) }),
    row({ title: 'Pausa entre ejercicios', right: stepper('setStep', 'data-k="transition" data-min="0" data-max="60" data-st="5"', `${st.transition} s`) }),
    row({ title: 'Cambio de lado', right: stepper('setStep', 'data-k="switchSides" data-min="0" data-max="20" data-st="1"', `${st.switchSides} s`) }),
    row({ title: 'Cambio de posición', sub: 'Entre fases de un mismo ejercicio', right: stepper('setStep', 'data-k="phaseGap" data-min="0" data-max="15" data-st="1"', `${st.phaseGap} s`) }),
    row({ title: 'Descanso entre rondas', sub: st.roundRest ? 'Igual para todos los bloques' : 'El de cada bloque del plan', right: stepper('setStep', 'data-k="roundRest" data-min="0" data-max="180" data-st="15"', st.roundRest ? `${st.roundRest} s` : 'Plan') }),
    row({ title: 'Descanso entre bloques', right: stepper('setStep', 'data-k="sectionRest" data-min="0" data-max="180" data-st="15"', `${st.sectionRest} s`) }),
  ], { header: 'Tiempos' });
}

// ── filtros del catálogo: grupo muscular (`group`), implementos (`equipment`) y nivel (`level`); tolera movimientos sin esos campos
const GROUP_ORDER = ['piernas', 'gluteos', 'core', 'pecho', 'espalda', 'hombros', 'brazos', 'cardio', 'movilidad', 'torso', 'elongacion', 'otros'];
const GROUP_NAME = { piernas: 'Piernas', gluteos: 'Glúteos', core: 'Core', pecho: 'Pecho', espalda: 'Espalda', hombros: 'Hombros', brazos: 'Brazos', cardio: 'Cardio', movilidad: 'Movilidad', torso: 'Torso y hombros', elongacion: 'Elongación', otros: 'Otros' };
const CAT_GROUP = Object.fromEntries((CATEGORIES || []).map(c => [c.id, c.id === 'core' ? 'core' : c.id]));
const LEVEL_NAME = { 1: 'Principiante', 2: 'Intermedio', 3: 'Avanzado' };
const EQUIP_ORDER = ['ninguno', 'mat', 'mancuernas', 'kettlebell', 'banda', 'mini-banda', 'aro', 'silla', 'puerta'];
const groupOf = m => m.group || CAT_GROUP[m.category] || 'otros';
const fold = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const nFilters = f => f.g.length + f.e.length + f.l.length + f.m.length;
// músculos canónicos (foco y apoyo) de un movimiento
const musclesOf = m => [...new Set([...(m.focus || []), ...(m.support || [])].flatMap(n => canonicalMuscles(n)))];
const searchText = m => fold([m.name, m.alias, ...(m.focus || []), ...(m.support || []), ...musclesOf(m), GROUP_NAME[groupOf(m)], ...(m.equipment || []).map(e => EQ[e])].join(' '));
// la búsqueda reconoce nombres de músculo y alias («glúteos», «lumbar», «abdominales», «hombros»…)
function textOk(m, q) {
  if (!q) return true;
  const f = fold(q);
  if (searchText(m).includes(f)) return true;
  const c = canonicalMuscles(q); return c.length > 0 && musclesOf(m).some(x => c.includes(x));
}
function moveOk(m, q, f, skip) {
  if (!textOk(m, q)) return false;
  if (skip !== 'g' && f.g.length && !f.g.includes(groupOf(m))) return false;
  if (skip !== 'm' && f.m.length && !musclesOf(m).some(x => f.m.includes(x))) return false;
  if (skip !== 'e' && f.e.length && !(m.equipment || []).some(e => f.e.includes(e))) return false;
  if (skip !== 'l' && f.l.length && !f.l.includes(String(m.level))) return false;
  return true;
}
const filterMoves = (q, f) => MOVES.filter(m => moveOk(m, (q || '').trim(), f));
const musclesPresent = () => { const n = {}; MOVES.forEach(m => musclesOf(m).forEach(x => { n[x] = (n[x] || 0) + 1; })); const order = Object.keys(MUSCLE_GROUPS); return MUSCLES.filter(x => n[x.name]).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)).map(x => x.name); };
const groupsPresent = () => GROUP_ORDER.filter(g => MOVES.some(m => groupOf(m) === g));
const equipPresent = () => [...new Set([...EQUIP_ORDER, ...MOVES.flatMap(m => m.equipment || [])])].filter(e => MOVES.some(m => (m.equipment || []).includes(e)));
const levelsPresent = () => [1, 2, 3].filter(l => MOVES.some(m => m.level === l));
const mcard = m => `<button class="mcard" data-a="openMove" data-id="${m.id}"><span class="mimg"><img src="${imgOf(m, 0)}" alt="" loading="lazy"></span><span class="mname">${esc(m.name)}</span><span class="mfocus">${esc((m.focus || []).join(' · '))}</span>${m.level ? `<span class="mlevel" role="img" aria-label="Nivel: ${LEVEL_NAME[m.level]}">${[1, 2, 3].map(l => `<i class="${l <= m.level ? 'on' : ''}"></i>`).join('')}</span>` : ''}</button>`;
function catalogList() {
  const q = ui.q.trim(), list = filterMoves(q, ui.f), nF = nFilters(ui.f);
  if (!list.length) return '<p class="empty">Sin resultados.<br><span class="hint">Prueba con menos filtros.</span></p>';
  if (nF || q) return `<div class="grid">${list.map(mcard).join('')}</div><p class="gf center">${list.length} ${list.length === 1 ? 'movimiento' : 'movimientos'}</p>`;
  // sin filtros: la galería se separa por grupo muscular
  return groupsPresent().map(g => { const ms = list.filter(m => groupOf(m) === g); return ms.length ? `<div class="sec-title"><h3>${GROUP_NAME[g]}</h3><span>${ms.length}</span></div><div class="grid">${ms.map(mcard).join('')}</div>` : ''; }).join('');
}
function filtersHTML() {
  const q = ui.q.trim(), f = ui.f, total = filterMoves(q, f).length;
  const opt = (k, v, label, cur) => {
    const n = MOVES.filter(m => moveOk(m, q, f, k) && (k === 'g' ? groupOf(m) === v : k === 'm' ? musclesOf(m).includes(v) : k === 'e' ? (m.equipment || []).includes(v) : String(m.level) === String(v))).length;
    const on = cur.includes(String(v));
    return row({ title: esc(label), right: `<span class="opt-n">${n}</span><span class="checkc sq ${on ? 'on' : ''}">${on ? I.check : ''}</span>`, a: 'fToggle', data: `data-k="${k}" data-v="${esc(v)}"`, cls: 'opt' + (!n && !on ? ' dim' : '') });
  };
  const lv = levelsPresent();
  return `<div class="sheet-head"><button class="navbtn" data-a="fClear" ${nFilters(f) ? '' : 'disabled'}>Borrar</button><h2>Filtros</h2><button class="navbtn strong" data-a="closeSheet">Ver ${total}</button></div>
    <div class="sheet-body">${group(groupsPresent().map(g => opt('g', g, GROUP_NAME[g], f.g)), { header: 'Grupo muscular' })}
    <h3 class="gh">Músculo específico</h3><div class="chips wrap" role="group" aria-label="Músculo específico">${musclesPresent().map(mn => { const n = MOVES.filter(m => moveOk(m, q, f, 'm') && musclesOf(m).includes(mn)).length, on = f.m.includes(mn); return `<button class="chip ${on ? 'on' : ''} ${!n && !on ? 'dim' : ''}" data-a="fToggle" data-k="m" data-v="${esc(mn)}" aria-pressed="${on}">${esc(mn)}<span class="n">${n}</span></button>`; }).join('')}</div><p class="gf">Incluye los movimientos donde el músculo está en foco o de apoyo.</p>
    ${group(equipPresent().map(e => opt('e', e, EQ[e] || e, f.e)), { header: 'Implementos', footer: 'Muestra los movimientos que usan cualquiera de los implementos elegidos.' })}
    ${lv.length ? group(lv.map(l => opt('l', l, LEVEL_NAME[l], f.l)), { header: 'Nivel' }) : ''}</div>`;
}

const secShort = sec => sec.kind === 'circuit' ? `${sec.rounds} ${sec.rounds === 1 ? 'ronda' : 'rondas'} · ${sec.items.length} ej.` : `Secuencia · ${sec.items.length} ej.`;
function secSub(sec) {
  const n = sec.items.length, rest = set().roundRest || sec.rest;
  return sec.kind === 'circuit' ? `Circuito · ${sec.rounds} rondas · ${n} ej.${rest ? ` · descanso ${rest} s` : ''}` : `Secuencia · ${n} ejercicios`;
}

const pctTxt = v => `${Math.round(v * 100)} % · ${v < 0.34 ? 'ligero' : v < 0.67 ? 'medio' : 'alto'}`;
// músculos del periodo (semana o mes) a partir de los segundos por movimiento de cada sesión (moveSecs, v1.6+)
function histMapData(pr) {
  const now = today(), from = ui.mmRange === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1) : weekStart(now);
  const acc = {}; let n = 0;
  profEntries(pr.id).forEach(x => {
    const ms = x.moveSecs && x.moveSecs[pr.id]; if (!ms || new Date(x.date) < from) return;
    n++; Object.entries(ms).forEach(([id, sc]) => { acc[id] = (acc[id] || 0) + sc; });
  });
  return { n, load: muscleLoadFromMoves(Object.entries(acc).map(([id, secs]) => ({ move: id, secs })), MOVE_BY_ID) };
}
const histFormat = (name, v) => ({ title: name, sub: v > 0 ? pctTxt(v) : 'sin trabajo en este periodo' });
function histMapHTML(pr) {
  const d = histMapData(pr), week = ui.mmRange !== 'month';
  const head = seg('mmRange', '', [['week', 'Esta semana'], ['month', 'Este mes']], ui.mmRange);
  if (!d.n) return `<div class="card mmcard"><div class="mm-head"><h3>Músculos</h3></div>${head}<p class="muted mm-empty">${week ? 'Cuando entrenes esta semana verás aquí qué músculos trabajaste.' : 'Aún no hay sesiones este mes con detalle de músculos.'}</p></div>`;
  return mmCardHTML({ id: 'mmHist', title: 'Músculos', head, hint: 'Relativo al músculo que más trabajaste en el periodo.' });
}

function activityHTML(pr) {
  const h = [...profEntries(pr.id)].sort((a, b) => new Date(b.date) - new Date(a.date));
  const now = today();
  const month = h.filter(x => { const d = new Date(x.date); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
  const mins = Math.round(h.reduce((a, x) => a + (x.secs || 0), 0) / 60);
  if (!ui.cal) ui.cal = { y: now.getFullYear(), m: now.getMonth() };
  let html = `<button class="act-btn first" data-a="actAdd" data-id="${pr.id}">${I.plus}Registrar actividad</button><div class="stats"><div><b>${h.length}</b><span>Sesiones</span></div><div><b>${month.length}</b><span>Este mes</span></div><div><b>${mins}</b><span>Minutos</span></div><div><b>${streakWeeks(pr.id)}</b><span>Semanas seguidas</span></div></div>`;
  html += levelCardHTML(pr.id);
  html += trendsHTML(pr);
  html += teWeekHTML(pr);
  html += calendarHTML(h);
  html += histMapHTML(pr);
  html += exProgressHTML(pr);
  html += achievementsHTML(pr);
  html += foodHistHTML(pr);
  if (!h.length) return html + `<div class="emptystate"><img src="img/cover.webp" alt=""><p><b>Aún no hay sesiones</b></p><p class="muted">Cuando termines un entrenamiento aparecerá aquí.</p></div>`;
  const byMonth = {};
  h.forEach(x => { const k = new Date(x.date).toLocaleDateString('es', { month: 'long', year: 'numeric' }); (byMonth[k] = byMonth[k] || []).push(x); });
  Object.entries(byMonth).forEach(([k, xs]) => {
    html += group(xs.map(x => { const kc = kcalText(x.kcal && x.kcal[pr.id]); if (x.type === 'activity') return actRow(x, pr, kc); return row({ icon: `<span class="mood">${x.mood || '✓'}</span>`, title: esc(x.planName), sub: `${new Date(x.date).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmtMin(x.secs)}${kc ? ' · ' + kc : ''}${x.people ? ' · ' + esc(x.people.join(' + ')) : ''}${x.partial ? ' · parcial' : ''}`, chev: true, a: 'openSession', data: `data-id="${x.id}"` }); }), { header: k });
  });
  return html;
}

// ── Logros (v1.27): desbloqueados con fecha y, debajo, los que faltan con su progreso
function achievementsHTML(pr) {
  const have = pr.milestones || {}, got = MILESTONES.filter(m => have[m.id]);
  const st = statsOf(profEntries(pr.id), pr.id, goalOf(pr.id), foodStats(pr));
  const nextUp = MILESTONES.filter(m => !have[m.id]).map(m => ({ m, p: m.p(st) })).sort((x, y) => (y.p[0] / y.p[1]) - (x.p[0] / x.p[1]))[0];
  return `<button class="card ach-card" data-a="achOpen" data-id="${pr.id}"><span class="ach-ic">${I.trophy}</span><span class="rt"><span class="rtt">Logros · ${got.length} de ${MILESTONES.length}</span><span class="rts">${nextUp ? `Próximo: ${esc(nextUp.m.name)} · ${nextUp.p[0]}/${nextUp.p[1]}` : '¡Todos desbloqueados!'}</span></span><span class="chev">${I.chevR}</span></button>`;
}
function achSheetHTML(pid) {
  const pr = store.profile(pid), have = pr.milestones || {}, st = statsOf(profEntries(pid), pid, goalOf(pid), foodStats(pr));
  const got = MILESTONES.filter(m => have[m.id]).sort((x, y) => (have[y.id] > have[x.id] ? 1 : -1));
  const todo = MILESTONES.filter(m => !have[m.id]).map(m => ({ m, p: m.p(st) })).sort((x, y) => (y.p[0] / y.p[1]) - (x.p[0] / x.p[1]));
  const ic = m => `<span class="ri-ms">${I[m.icon] || I.sparkle}</span>`;
  const rowsGot = got.map(m => row({ icon: ic(m), title: esc(m.name), sub: esc(m.desc), right: `<span class="muted">${dShort(have[m.id])}</span>` }));
  const rowsTodo = todo.map(({ m, p }) => `<div class="row ach-lock"><span class="ri"><span class="ri-ms off">${I.lock}</span></span><span class="rt"><span class="rtt">${esc(m.name)}</span><span class="rts">${esc(m.desc)}</span>${p[1] > 1 ? `<span class="ach-bar"><i style="width:${Math.round(p[0] / p[1] * 100)}%"></i></span>` : ''}</span><span class="muted ach-n">${p[1] > 1 ? `${p[0].toLocaleString('es')}/${p[1].toLocaleString('es')}` : ''}</span></div>`);
  return `<div class="sheet-head"><span></span><h2>Logros</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    <p class="gf center">${got.length} de ${MILESTONES.length} desbloqueados${S().profiles.length > 1 ? ` · ${esc(pr.name)}` : ''}</p>
    ${got.length ? group(rowsGot, { header: 'Desbloqueados' }) : ''}${todo.length ? group(rowsTodo, { header: 'Por desbloquear' }) : ''}</div>`;
}

// ── Tendencias (v1.27): barras por semana de las últimas 12 (minutos, sesiones, kcal o XP), como en Salud o Garmin.
// Una sola serie en el color de acento, la semana en curso resaltada; tocar una barra muestra su valor arriba.
const TREND = { min: ['Minutos', 'min'], n: ['Sesiones', ''], kcal: ['kcal', 'kcal'], xp: ['XP', 'XP'] };
function trendData(pr, k) {
  const W = 12, end = weekStart(today()).getTime(), WK = 7 * 864e5, ents = profEntries(pr.id), led = k === 'xp' ? ledgerOf(pr.id) : null;
  const vals = Array.from({ length: W }, (_, i) => ({ t: end - (W - 1 - i) * WK, v: 0 }));
  ents.forEach(e => {
    const t = weekStart(new Date(e.date)).getTime(), i = vals.findIndex(x => x.t === t); if (i < 0) return;
    vals[i].v += k === 'min' ? (e.secs || 0) / 60 : k === 'n' ? 1 : k === 'kcal' ? ((e.kcal && e.kcal[pr.id]) || 0) : (led.byId[e.id || e.date] || 0);
  });
  if (led) { vals.forEach(x => { const c = led.challenges[x.t]; if (c && c.done) x.v += XP_RULES.challenge; }); foodEvents(pr).forEach(ev => { const t = weekStart(new Date(ev.date + 'T12:00')).getTime(), i = vals.findIndex(x => x.t === t); if (i >= 0) vals[i].v += ev.xp; }); }
  vals.forEach(x => { x.v = Math.round(x.v); });
  return vals;
}
// barra con las esquinas de arriba redondeadas (4 px), apoyada en la línea base
const barPath = (x, y0, w, h) => { const r = Math.min(4, h, w / 2); return `M${x.toFixed(1)} ${y0.toFixed(1)}V${(y0 - h + r).toFixed(1)}Q${x.toFixed(1)} ${(y0 - h).toFixed(1)} ${(x + r).toFixed(1)} ${(y0 - h).toFixed(1)}H${(x + w - r).toFixed(1)}Q${(x + w).toFixed(1)} ${(y0 - h).toFixed(1)} ${(x + w).toFixed(1)} ${(y0 - h + r).toFixed(1)}V${y0.toFixed(1)}Z`; };
function trendsHTML(pr) {
  const k = TREND[ui.trend] ? ui.trend : 'min', vals = trendData(pr, k), [name, unit] = TREND[k];
  if (!profEntries(pr.id).length) return '';
  const W = 340, H = 150, L = 4, R = 4, T = 18, B = 22, pw = W - L - R, ph = H - T - B, n = vals.length, gap = 4, bw = (pw - gap * (n - 1)) / n, y0 = T + ph;
  const goal = k === 'n' ? goalOf(pr.id) : null, max = Math.max(1, ...vals.map(x => x.v), goal || 0) * 1.12;
  const Y = v => y0 - v / max * ph;
  const sum4 = a => a.reduce((t, x) => t + x.v, 0) / 4, last4 = sum4(vals.slice(-4)), prev4 = sum4(vals.slice(-8, -4));
  const d = prev4 > 0 ? Math.round((last4 - prev4) / prev4 * 100) : null, avg = Math.round(last4);
  const lab = t => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');
  const bars = vals.map((x, i) => {
    const x0 = L + i * (bw + gap), h = x.v ? Math.max(3, y0 - Y(x.v)) : 0;
    return `<g class="tb ${i === n - 1 ? 'cur' : ''}" data-a="trendBar" data-v="${x.v}" data-t="${lab(x.t)}" role="img" aria-label="Semana del ${lab(x.t)}: ${x.v} ${unit || name.toLowerCase()}"><rect x="${(x0 - gap / 2).toFixed(1)}" y="${T}" width="${(bw + gap).toFixed(1)}" height="${ph}" class="tb-hit"/>${h ? `<path d="${barPath(x0, y0, bw, h)}" class="tb-bar"/>` : ''}</g>`;
  }).join('');
  const goalLine = goal ? `<line x1="${L}" x2="${W - R}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}" class="tgoal"/><text x="${W - R}" y="${(Y(goal) - 4).toFixed(1)}" text-anchor="end" class="ttxt">meta ${goal}</text>` : '';
  const xl = [0, 6, n - 1].map(i => `<text x="${(L + i * (bw + gap) + (i === 0 ? 0 : i === n - 1 ? bw : bw / 2)).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" class="ttxt">${i === n - 1 ? 'esta' : lab(vals[i].t)}</text>`).join('');
  const u = unit || (avg === 1 ? 'sesión' : 'sesiones');
  return `<div class="card trend"><div class="tr-head"><h3>${I.chart}Tendencias</h3><p class="tr-read" id="trRead"><b>${avg.toLocaleString('es')}</b> ${esc(u)} por semana${d ? ` <span class="tr-d ${d > 0 ? 'up' : 'down'}">${d > 0 ? '↑' : '↓'} ${Math.abs(d)} %</span>` : ''}<small class="muted">Promedio de las últimas 4 semanas</small></p></div>
    ${seg('trend', '', Object.entries(TREND).map(([v, [l]]) => [v, l]), k)}
    <svg class="tchart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(name)} por semana, últimas 12 semanas">${goalLine}${bars}<line x1="${L}" x2="${W - R}" y1="${y0}" y2="${y0}" class="tbase"/>${xl}</svg>
    <p class="gf">Toca una barra para ver esa semana.${d ? ' La flecha compara las últimas 4 semanas con las 4 anteriores.' : ''}</p></div>`;
}
// progreso por ejercicio: máximo de repeticiones por serie en cada sesión (repeticiones reales anotadas, v1.18)
function exProgressHTML(pr) {
  const by = {};
  profEntries(pr.id).filter(e => e.reps && e.reps[pr.id]).sort((a, b) => new Date(a.date) - new Date(b.date))
    .forEach(e => Object.entries(e.reps[pr.id]).forEach(([id, ns]) => { if (ns && ns.length) (by[id] || (by[id] = [])).push(Math.max(...ns)); }));
  const list = Object.entries(by).filter(([id, v]) => v.length >= 2 && MOVE_BY_ID[id]).sort((a, b) => b[1].length - a[1].length).slice(0, 5);
  if (!list.length) return '';
  const spark = v0 => {
    const v = v0.slice(-10), W = 84, H = 28, lo = Math.min(...v), hi = Math.max(...v), sp = Math.max(1, hi - lo);
    const pts = v.map((n, i) => [3 + i * (W - 6) / Math.max(1, v.length - 1), H - 5 - (n - lo) / sp * (H - 10)]), q = pts[pts.length - 1];
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('')}"/><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3.5"/></svg>`;
  };
  return group(list.map(([id, v]) => { const f = v[0], l = v[v.length - 1], dd = l - f; return row({ icon: thumb(MOVE_BY_ID[id]), title: esc(MOVE_BY_ID[id].name), sub: `${f} → ${l} reps por serie${dd > 0 ? ` · +${dd}` : ''} · ${v.length} sesiones`, right: spark(v), cls: 'withthumb exprog' }); }), { header: 'Progreso por ejercicio', footer: 'Máximo de repeticiones por serie que anotaste en cada sesión.' });
}

// ── Cuerpo: peso con fecha (y estatura opcional), gráfico, IMC discreto y totales
const wlog = pr => [...(pr.weights || [])].filter(w => w && w.kg > 0 && w.date).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
function totalsOf(pid) {
  const ws = weekStart(today()), now = today(), all = profEntries(pid);
  const sum = es => ({ n: es.length, mins: Math.round(es.reduce((a, x) => a + (x.secs || 0), 0) / 60), kcal: es.reduce((a, x) => a + ((x.kcal && x.kcal[pid]) || 0), 0), hasK: es.some(x => x.kcal && x.kcal[pid] != null) });
  return { week: sum(all.filter(x => new Date(x.date) >= ws)), month: sum(all.filter(x => { const d = new Date(x.date); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); })) };
}
function weightChart(ws) {
  const W = 340, H = 196, L = 40, R = 16, T = 22, B = 30, pw = W - L - R, ph = H - T - B;
  const ts = ws.map(w => new Date(w.date + 'T12:00:00').getTime()), vs = ws.map(w => w.kg);
  let t0 = Math.min(...ts), t1 = Math.max(...ts);
  if (t1 - t0 < 6 * 864e5) { const mid = (t0 + t1) / 2; t0 = mid - 3.5 * 864e5; t1 = mid + 3.5 * 864e5; } // pocos días: la línea no se aprieta
  let lo = Math.min(...vs), hi = Math.max(...vs);
  const span = Math.max(hi - lo, 2), pad = span * 0.25, mid = (hi + lo) / 2;
  lo = mid - span / 2 - pad; hi = mid + span / 2 + pad;
  const step = [0.5, 1, 2, 5, 10, 20].find(s => (hi - lo) / s <= 4) || 20;
  const yMin = Math.floor(lo / step) * step, yMax = Math.ceil(hi / step) * step;
  const X = ts_ => L + (ts_ - t0) / (t1 - t0) * pw, Y = v => T + (1 - (v - yMin) / (yMax - yMin)) * ph;
  const grid = []; for (let v = yMin; v <= yMax + 1e-9; v += step) grid.push(v);
  const pts = ws.map((w, i) => [X(ts[i]), Y(w.kg)]);
  const line = pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('');
  const area = pts.length > 1 ? `${line}L${pts[pts.length - 1][0].toFixed(1)} ${T + ph}L${pts[0][0].toFixed(1)} ${T + ph}Z` : '';
  const many = ws.length > 30, last = pts[pts.length - 1];
  const yr = (t1 - t0) > 300 * 864e5, lab = iso => yr ? new Date(iso + 'T12:00:00').toLocaleDateString('es', { month: 'short', year: '2-digit' }) : dShort(iso);
  const midI = ws.length > 2 ? ts.reduce((bi, v, i) => Math.abs(v - (t0 + t1) / 2) < Math.abs(ts[bi] - (t0 + t1) / 2) ? i : bi, 0) : -1;
  const midOk = midI > 0 && midI < ws.length - 1 && Math.abs(X(ts[midI]) - X(ts[0])) > 85 && Math.abs(X(ts[ws.length - 1]) - X(ts[midI])) > 85;
  const xs = ws.length === 1 ? [[0]] : [[0], ...(midOk ? [[midI]] : []), [ws.length - 1]];
  const lastX = Math.min(Math.max(last[0], L + 18), W - R - 18);
  return `<svg class="wchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de peso: ${ws.length} ${ws.length === 1 ? 'registro' : 'registros'}, el último ${fmt1(vs[vs.length - 1])} kg">
    <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${grid.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="wgrid"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" class="wtxt">${step < 1 ? fmt1(v) : v}</text>`).join('')}
    ${area ? `<path d="${area}" fill="url(#wg)"/>` : ''}
    ${pts.length > 1 ? `<path d="${line}" class="wline"/>` : ''}
    ${(many ? [last] : pts).map(q => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3.5" class="wdot"/>`).join('')}
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="6" class="wlast"/>
    <text x="${lastX.toFixed(1)}" y="${(last[1] - 12).toFixed(1)}" text-anchor="middle" class="wval">${fmt1(vs[vs.length - 1])}</text>
    ${xs.map(([i]) => { const x = ws.length === 1 ? L + pw / 2 : pts[i][0], an = ws.length === 1 ? 'middle' : x < L + 34 ? 'start' : x > W - R - 34 ? 'end' : 'middle'; return `<text x="${(an === 'start' ? Math.max(x, L) : an === 'end' ? Math.min(x, W - R) : x).toFixed(1)}" y="${H - 8}" text-anchor="${an}" class="wtxt">${lab(ws[i].date)}</text>`; }).join('')}
  </svg>`;
}
function bodyHTML(pr) {
  const ws = wlog(pr), tot = totalsOf(pr.id), cm = pr.heightCm, many = S().profiles.length > 1;
  let html = '';
  if (!ws.length) {
    html += `<div class="card bodycard empty"><p><b>Peso y medidas</b></p><p class="muted">Es opcional. Si quieres, registra tu peso para ver su evolución y afinar las calorías estimadas.</p><button class="btn tinted" data-a="bodyAdd" data-id="${pr.id}">${I.plus}Registrar peso</button></div>`;
  } else {
    const last = ws[ws.length - 1], first = ws[0], d = last.kg - first.kg;
    const delta = ws.length > 1 ? `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmt1(Math.abs(d))} kg desde el ${dShort(first.date, true)}` : `Registrado el ${dShort(last.date, true)}`;
    html += `<div class="card bodycard"><div class="bc-top"><div><p class="bc-k">Peso</p><p class="bc-v"><b>${fmt1(last.kg)}</b> kg</p></div><p class="bc-d">${delta}</p></div>${weightChart(ws)}</div>`;
    if (cm) { const bmi = last.kg / ((cm / 100) ** 2); html += group([row({ title: 'IMC', sub: 'Referencia general; no distingue músculo de grasa.', right: `<span class="muted">${fmt1(bmi)}</span>` })]); }
  }
  html += group([row({ icon: `<span class="ri-ms">${I.heart}</span>`, title: 'Apple Salud', sub: S().settings.healthShortcut ? 'Importar peso y estatura' : 'Conectar con Apple Salud', a: 'healthOpen', data: `data-id="${pr.id}"`, chev: true })]);
  const T = x => `${x.n} ${x.n === 1 ? 'sesión' : 'sesiones'} · ${x.mins} min · ${x.hasK ? kcalText(x.kcal) || '—' : '—'}`;
  html += group([row({ title: 'Esta semana', right: `<span class="muted">${T(tot.week)}</span>`, cls: 'tall' }), row({ title: 'Este mes', right: `<span class="muted">${T(tot.month)}</span>`, cls: 'tall' })], { header: `Totales${many ? ' · ' + esc(pr.name) : ''}`, footer: 'Las calorías son una estimación y suman solo las sesiones que las registraron.' });
  if (ws.length) html += group([...ws.slice().reverse().map(w => row({ title: `${fmt1(w.kg)} kg`, sub: dShort(w.date, true) + (w.cm ? ` · ${w.cm} cm` : '') + (w.source === 'salud' ? ' · Salud' : ''), chev: true, a: 'bodyEdit', data: `data-id="${pr.id}" data-date="${w.date}"` }))], { header: 'Registros' });
  return html;
}
function bodySheetHTML() {
  const d = ui.bodyDraft, pr = store.profile(d.pid), edit = !!d.orig;
  return `<div class="sheet-head"><button class="navbtn" data-a="closeSheet">Cancelar</button><h2>${edit ? 'Editar registro' : 'Nuevo registro'}</h2><button class="navbtn strong" data-a="bodySave">Guardar</button></div><div class="sheet-body">
    ${group([row({ title: 'Fecha', right: `<input class="inline short" type="date" data-in="bodyDraft" data-k="date" value="${esc(d.date)}" max="${todayISO()}">` }),
      row({ title: 'Peso (kg)', right: `<input class="inline short" type="number" inputmode="decimal" step="0.1" min="20" max="400" data-in="bodyDraft" data-k="kg" value="${esc(d.kg)}" placeholder="Ej. 62,5">` }),
      row({ title: 'Estatura (cm)', sub: 'Opcional', right: `<input class="inline short" type="number" inputmode="decimal" min="80" max="250" data-in="bodyDraft" data-k="cm" value="${esc(d.cm)}" placeholder="Opcional">` })], { footer: `Para ${esc(pr.name)}. Se usa solo en este teléfono y para afinar las calorías estimadas.` })}
    ${d.err ? `<p class="gf err">${esc(d.err)}</p>` : ''}
    ${edit ? group([row({ title: '<span class="danger">Eliminar registro</span>', a: 'bodyDel' })]) : ''}</div>`;
}

function ringSvg(frac, size = 54, w = 6) {
  const r = (size - w) / 2, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg" stroke-width="${w}" fill="none"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}

function streakWeeks(pid) { return streakWeeksOf(profEntries(pid), goalOf(pid)); }
// «Semana 3 seguida» solo cuando es verdad (2 o más semanas cumpliendo la meta); si no, no se muestra nada
function streakLine(pid) {
  const n = streakWeeks(pid); if (n < 2) return '';
  const cur = (weekCounts(profEntries(pid)).get(weekStart(today()).getTime()) || 0) >= goalOf(pid);
  return `<p class="wk-streak">${I.sparkle}${cur ? `Semana ${n} seguida` : `${n} semanas seguidas`}</p>`;
}
// Racha base («Rachas»): semanas seguidas con al menos una sesión o actividad, aunque la meta sea mayor
// Llama grande con el número DENTRO (sin el hueco interior del ícono: el número ocupa el cuerpo). Llena = semana cumplida.
const FLAME_D = 'M12 1C13.2 4.4 16.4 6.2 17.8 9.6C18.4 8.4 18.4 7 18 5.6C20.4 8 21 11.6 21 14.4C21 19 17 22.8 12 22.8C7 22.8 3 19 3 14.4C3 11.4 4.6 9 6.6 7.2C6.6 9 7.2 10.2 8.2 11C8 7.4 9.6 3.8 12 1Z';
// v1.34: los dos números son HTML con el mismo tamaño y la misma línea central (.chip-n), no texto SVG escalado distinto
function streakChip(pid) {
  const b = baselineStreak(profEntries(pid)), n = b.n;
  return `<button class="streak-chip ${b.curDone ? 'done' : ''}" data-a="streakOpen" aria-label="Racha: ${n}"><svg viewBox="2.6 0.4 18.8 23.2" class="flame" aria-hidden="true"><path d="${FLAME_D}" ${b.curDone ? 'class="fl-fill"' : 'class="fl-line"'}/></svg><span class="chip-n" aria-hidden="true">${n}</span></button>`;
}
// Nivel: insignia de rango (escudo con galones: 1 cada 6 niveles, máx. 3) que se llena desde abajo según el XP del nivel
const RANK_D = 'M20 2L37 7V24C37 35 29.5 42.5 20 46C10.5 42.5 3 35 3 24V7Z';
function levelChip(pid) {
  const L = levelNow(pid), ch = Math.min(3, 1 + Math.floor((L.n - 1) / 6)), fy = (46 - 44 * L.frac).toFixed(1);
  const chev = Array.from({ length: ch }, (_, i) => `<path d="M10 ${17 - i * 4.6}L20 ${11 - i * 4.6}L30 ${17 - i * 4.6}" class="rk-ch"/>`).join('');
  return `<button class="lvl-chip" data-a="levelOpen" aria-label="Nivel ${L.n}, ${esc(L.name)}. ${L.next ? `${L.toNext} XP para el siguiente` : 'Nivel máximo'}"><svg viewBox="0 0 40 48" aria-hidden="true"><defs><clipPath id="rkClip"><path d="${RANK_D}"/></clipPath></defs><path d="${RANK_D}" class="rk-bg"/><rect x="0" y="${fy}" width="40" height="48" class="rk-fill" clip-path="url(#rkClip)"/><path d="${RANK_D}" class="rk-line"/>${chev}</svg><span class="chip-n" aria-hidden="true">${L.n}</span></button>`;
}
function streakSheetHTML(pid) {
  const ents = profEntries(pid), b = baselineStreak(ents), wk = recentWeeks(ents, 8), goal = goalOf(pid);
  const lbl = t => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' });
  const msg = b.n === 0 ? 'Con un entrenamiento o actividad hoy empieza tu racha.' : b.curDone ? '¡Esta semana ya suma!' : 'Un entrenamiento o actividad esta semana la mantiene.';
  return `<div class="sheet-head"><span></span><h2>Rachas</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body streak-sheet">
    <div class="streak-big ${b.curDone ? 'done' : ''}">${b.curDone ? I.flame : I.flameLine}<b>${b.n}</b><span>Racha${b.weeks > 1 ? ` · ${b.weeks} semanas seguidas` : ''}</span></div>
    <p class="streak-msg">${msg}</p>
    <p class="gf center">La racha se mantiene con al menos 1 día de ejercicio por semana (lunes a domingo) y suma +1 por cada día que entrenas. Tu meta es ${goal} por semana; la racha solo pide 1.</p>
    <div class="streak-dots" role="img" aria-label="Últimas 8 semanas: ${wk.filter(w => w.on).length} con actividad">${wk.map(w => `<span class="sd ${w.on ? 'on' : ''}"><i></i><em>${lbl(w.start)}</em></span>`).join('')}</div>
    <p class="streak-best">Mejor racha: <b>${b.best}</b> ${b.best === 1 ? 'día' : 'días'}</p>
    <button class="act-btn" data-a="actAdd" data-id="${pid}">${I.plus}Registrar actividad</button></div>`;
}
const goalOf = pid => Math.min(7, Math.max(1, store.profile(pid).weeklyGoal || set().weeklyGoal || 3));

// ── Música (Spotify): las propias primero, luego las sugeridas (búsquedas). Se abre en una pestaña nueva.
const myLists = () => (Array.isArray(set().playlists) ? set().playlists : []).filter(x => x && validSpotifyURL(x.url));
const plLink = (x, edit) => `<div class="row planrow sp-row"><a class="plrow-main" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"><span class="ri"><span class="ri-sp">${spotifyBadge()}</span></span><span class="rt"><span class="rtt">${esc(x.name)}</span></span></a>${edit ? `<button class="starbtn" data-a="musicEdit" data-id="${x.id}" aria-label="Editar ${esc(x.name)}">${I.pencil}</button>` : `<span class="sp-ext">${I.chevR}</span>`}</div>`;
function musicHTML() {
  const m = ui.music;
  if (m && m.mode === 'form') {
    return `<div class="sheet-head"><button class="navbtn" data-a="musicBack">Cancelar</button><h2>${m.id ? 'Editar playlist' : 'Nueva playlist'}</h2><button class="navbtn strong" data-a="musicSave">Guardar</button></div><div class="sheet-body">
      ${group([row({ title: 'Nombre', right: `<input class="inline" data-in="musicDraft" data-k="name" value="${esc(m.name)}" placeholder="Mi playlist" maxlength="40" autocomplete="off" aria-label="Nombre">` }), row({ title: 'Enlace', right: `<input class="inline" type="url" data-in="musicDraft" data-k="url" value="${esc(m.url)}" placeholder="https://open.spotify.com/…" autocapitalize="off" autocorrect="off" autocomplete="off" aria-label="Enlace de Spotify">` })], { footer: 'En Spotify: Compartir → Copiar enlace (open.spotify.com o spotify.link).' })}
      ${m.err ? `<p class="gf err">${esc(m.err)}</p>` : ''}
      ${m.id ? `<button class="btn plain danger-btn" data-a="musicDel" data-id="${m.id}">Eliminar playlist</button>` : ''}</div>`;
  }
  const mine = myLists();
  return `<div class="sheet-head"><span></span><h2>Música</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    ${mine.length ? group(mine.map(x => plLink(x, true)), { header: 'Mis playlists' }) : ''}
    ${SUGGESTED.length ? group(SUGGESTED.map(x => plLink(x, false)), { header: 'Sugeridas' }) : ''}
    ${mine.length ? '' : `<p class="gf">Agrega tus playlists favoritas: en Spotify abre la playlist → <b>···</b> → <b>Compartir</b> → <b>Copiar enlace</b>, y pégalo aquí. Se abren directo en Spotify.</p>`}
    ${group([row({ icon: `<span class="ri-plus">${I.plus}</span>`, title: '<span class="accent">Agregar mi playlist</span>', a: 'musicAdd' })])}</div>`;
}

// ── Resumen del mes: tarjeta de logro (canvas → PNG). Sale sola una vez al empezar un mes y siempre está en Historial → calendario.
const ymKey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
function openRecap(pid, y, m) {
  const pr = store.profile(pid), r = monthRecap(profEntries(pr.id), y, m, pr, { muscles: list => muscleLoadFromMoves(list, MOVE_BY_ID) });
  if (!r.entries) { toast('Ese mes no tiene entrenamientos'); return false; }
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#E0457B';
  const cv = drawRecap(r, { name: pr.name, accent });
  ui.recap = { cv, y, m };
  const url = cv.toDataURL('image/png');
  openSheet(`<div class="sheet-body recap-body"><h2 class="recap-h">${esc(monthName(y, m))}: tu resumen</h2><img class="recap-img" src="${url}" alt="Tarjeta de logro de ${esc(monthName(y, m))} ${y}: ${r.entries} entrenamientos, ${r.minutes} minutos, ${r.activeDays} días activos"><button class="btn primary big" data-a="recapShare">${I.share}Compartir</button><button class="btn plain" data-a="closeSheet">Listo</button></div>`, { cls: 'recap', onClose: () => { ui.recap = null; } });
  return true;
}
// primera apertura de un mes nuevo: muestra el resumen del mes anterior una sola vez (si tuvo al menos una entrada)
function maybeRecap() {
  if (P.steps || $('#sheet-layer.on')) return;
  const pr = store.active, now = today(), py = now.getMonth() ? now.getFullYear() : now.getFullYear() - 1, pm = (now.getMonth() + 11) % 12, key = ymKey(py, pm);
  if (pr.recapSeen === key) return;
  const had = profEntries(pr.id).some(x => { const d = new Date(x.date); return d.getFullYear() === py && d.getMonth() === pm; });
  pr.recapSeen = key; store.save();
  if (had) openRecap(pr.id, py, pm);
}

function calendarHTML(entries) {
  const { y, m } = ui.cal;
  const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
  const off = (first.getDay() + 6) % 7;
  const done = new Set(entries.map(x => dayKey(x.date))), shot = new Set(entries.filter(x => x.photo).map(x => dayKey(x.date)));
  const tk = dayKey(today());
  let cells = '';
  for (let i = 0; i < off; i++) cells += '<span></span>';
  for (let d = 1; d <= days; d++) { const k = `${y}-${m + 1}-${d}`; cells += done.has(k) ? `<button class="cd on ${shot.has(k) ? 'shot' : ''} ${k === tk ? 'today' : ''}" data-a="calDay" data-k="${k}" aria-label="${d}: ver ${shot.has(k) ? 'sesiones y fotos' : 'sesiones'}">${d}</button>` : `<span class="cd ${k === tk ? 'today' : ''}">${d}</span>`; }
  const t0 = first.toLocaleDateString('es', { month: 'long', year: 'numeric' }), title = t0.charAt(0).toUpperCase() + t0.slice(1);
  const hasMonth = entries.some(x => { const d = new Date(x.date); return d.getFullYear() === y && d.getMonth() === m; });
  const recapBtn = hasMonth ? `<button class="cal-recap" data-a="recapOpen" data-y="${y}" data-m="${m}" data-pid="${histPid()}">${I.sparkle}Resumen del mes</button>` : '';
  return `<div class="card cal"><div class="cal-head"><b>${title}</b><span><button class="iconbtn" data-a="calMove" data-d="-1" aria-label="Mes anterior">${I.chevL}</button><button class="iconbtn" data-a="calMove" data-d="1" aria-label="Mes siguiente">${I.chevR}</button></span></div>${recapBtn}<div class="cal-grid">${DAYS.map(d => `<i>${d}</i>`).join('')}${cells}</div></div>`;
}

// efecto del entrenamiento de una sesión (detalle): dos barras + esfuerzo percibido
function teSessHTML(x) {
  const e = entryEffect(x, effPid(x), moveLookup); if (!e) return '';
  const bar = (n, v) => `<div class="te-row"><span>${n}</span><i><b style="width:${(v / 5 * 100).toFixed(0)}%"></b></i><em><b>${fmt1(v)}</b> ${esc(effectLabel(v))}</em></div>`;
  return group([`<div class="row stack te-card">${bar('Fuerza', e.str)}${bar('Cardio', e.aer)}</div>`, ...(x.effort ? [row({ title: 'Esfuerzo', right: `<span class="muted">${EFFORT_LABELS[x.effort - 1]}</span>` })] : [])],
    { header: 'Efecto del entrenamiento', footer: `Estimación a partir de tiempo, descansos e intensidad de los ejercicios; sin pulso. ${x.effect ? '' : 'Calculado con los datos guardados. '}` });
}
// resumen semanal (Historial → Actividad): Fuerza y Cardio de la semana en curso
function teWeekHTML(pr) {
  const ws = weekStart(today()), es = profEntries(pr.id).filter(x => new Date(x.date) >= ws).map(x => entryEffect(x, pr.id, moveLookup)).filter(Boolean);
  if (!es.length) return '';
  const w = weekEffect(es);
  return `<div class="te-week" role="group" aria-label="Efecto de la semana, estimado"><span class="te-wk-t">Esta semana</span><span class="te-wk-v">Fuerza <b>${fmt1(w.str)}</b></span><span class="te-wk-v">Cardio <b>${fmt1(w.aer)}</b></span><button class="te-info" data-a="teInfo" aria-label="Qué es el efecto del entrenamiento">${I.info}</button></div>`;
}
// ── Día del calendario, foto y tarjeta para compartir (v1.18)
const accentHex = () => getComputedStyle(document.documentElement).getPropertyValue('--p-accent').trim() || '#FF6E9C';
const effPid = h => { const pids = (h.profiles && h.profiles.length ? h.profiles : [firstPid()]); return pids.includes(histPid()) ? histPid() : pids[0]; };
const effBars = e => e ? `Fuerza ${fmt1(e.str)} · Cardio ${fmt1(e.aer)}` : '';
// datos del póster a partir de una sesión (guardada, o el resultado del reproductor): duración = secs de la sesión (tiempo activo, sin pausas)
function posterData(pid, o) {
  const ms = o.moveSecs || {}, load = muscleLoadFromMoves(Object.entries(ms).map(([id, secs]) => ({ move: id, secs })), MOVE_BY_ID);
  const reps = Object.values(o.reps || {}).reduce((a, n) => a + n.reduce((x, y) => x + y, 0), 0);
  return { planName: o.planName || 'Entrenamiento', date: o.date, secs: o.secs || 0, partial: !!o.partial, kcal: o.kcal, effect: o.effect, streak: o.streak, effort: o.effort || null,
    gender: store.profile(pid).gender, exercises: Object.keys(ms).length, reps, load: topMuscles(load, 1).length ? load : null, milestone: o.milestone || null, accent: accentHex(), appName: 'Entrena' };
}
function cardInfoOf(h) {
  const pid = effPid(h), at = new Date(h.date), goal = goalOf(pid), day = localISO(h.date);
  const upto = profEntries(pid).filter(x => new Date(x.date) <= at), have = store.profile(pid).milestones || {};
  const mid = MILESTONES.filter(m => have[m.id] === day).map(m => m.id).pop();
  return posterData(pid, { planName: h.planName, date: h.date, secs: h.secs, partial: h.partial, kcal: h.kcal ? h.kcal[pid] : null, effect: entryEffect(h, pid, moveLookup), streak: baselineStreak(upto, at).n,
    effort: h.effort, moveSecs: h.moveSecs && h.moveSecs[pid], reps: h.reps && h.reps[pid], milestone: mid ? MILESTONE_BY_ID[mid].name : null });
}
const dayRowHTML = (x, pr) => {
  const kc = kcalText(x.kcal && x.kcal[pr.id]);
  if (x.type === 'activity') return actRow(x, pr, kc);
  const e = entryEffect(x, pr.id, moveLookup), time = new Date(x.date).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  return `<div class="row dayrow withthumb">${x.photo ? `<button class="day-thumb" data-a="photoOpen" data-id="${x.id}" aria-label="Ver foto de esta sesión"><img alt="" data-pid="${x.id}"></button>` : ''}<button class="plrow-main ${x.photo ? 'nopad' : ''}" data-a="openSession" data-id="${x.id}"><span class="rt"><span class="rtt">${esc(x.planName)}</span><span class="rts">${time} · ${fmtMin(x.secs)}${kc ? ' · ' + kc : ''}${x.partial ? ' · parcial' : ''}</span>${e ? `<span class="rts">${effBars(e)}</span>` : ''}</span><span class="chev">${I.chevR}</span></button></div>`;
};
function fillThumbs(root) {
  [...root.querySelectorAll('img[data-pid]')].forEach(img => getPhoto(img.dataset.pid).then(r => {
    if (!r || !img.isConnected) { if (img.isConnected) img.closest('.day-thumb').classList.add('gone'); return; }
    const u = URL.createObjectURL(r.thumb); img.onload = () => URL.revokeObjectURL(u); img.src = u;
  }).catch(() => { const t = img.closest('.day-thumb'); if (t) t.classList.add('gone'); }));
}
// elegir la foto (cámara frontal) → se guarda en IndexedDB (solo en este teléfono) con el id de la sesión
function pickPhoto(id, done) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'user');
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try { await putPhoto(id, f); done(); } catch (e) { console.warn(e); toast('No pude guardar la foto en este teléfono'); }
  };
  inp.click();
}
// hoja con la tarjeta compuesta (foto + panel) y sus acciones. infoFn() → datos de la tarjeta; onGone() cuando se quita la foto.
async function showCard(id, infoFn, onGone) {
  let rec = null; try { rec = await getPhoto(id); } catch (e) { rec = null; }
  if (!rec) { toast('Esa foto no está en este teléfono'); onGone && onGone(); return; }
  let blob; try { blob = await composeCard(rec.full, infoFn()); } catch (e) { console.warn(e); toast('No pude crear la tarjeta'); return; }
  const url = URL.createObjectURL(blob);
  openSheet(`<div class="sheet-head"><span></span><h2>Tu tarjeta</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    <div class="card-prev"><img id="cardImg" src="${url}" alt="Tarjeta del entrenamiento con tu foto"></div>
    <div class="card-btns"><button class="btn primary big" data-a="cardShare">${I.share}Compartir</button><button class="btn tinted big" data-a="cardSave">Guardar</button></div>
    <p class="gf center">La foto se guarda solo en este teléfono y no va en el respaldo.</p>
    <button class="btn plain danger small" data-a="cardDel">Quitar foto</button></div>`, { cls: 'cardsheet', onClose: () => { URL.revokeObjectURL(url); if (ui.card && ui.card.url === url) ui.card = null; } });
  ui.card = { id, blob, url, onGone };
}
const cardFile = () => new File([ui.card.blob], `entrena-${localISO(new Date())}.png`, { type: 'image/png' });
function downloadFile(f) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

// ───────────────────────── animación en el detalle del movimiento
function startAnim(id, fixed = null) {
  stopAnim(false);
  const m = MOVE_BY_ID[id];
  const stop = mountRig($('#mv'), m, { fixed });
  anim = fixed == null ? { id, stop } : { id: null, stop, fixedFor: id };
}
function stopAnim(clear = true) { if (anim && anim.stop) anim.stop(); if (clear) anim = null; }

// ───────────────────────── editores (sheets)
const itemOf = el => store.plan(el.dataset.p).sections[+el.dataset.s].items[+el.dataset.i];
const holderOf = el => { const it = itemOf(el); return el.dataset.side === 'b' ? it.b : it; };

function itemSheetHTML(pid, si, ii, side = 'a') {
  const p = store.plan(pid), it = p.sections[si].items[ii], duo = isDuo(p), pp = people(p);
  const h = side === 'b' ? it.b : it, m = MOVE_BY_ID[h.move], d = doseOf(h);
  const base = `data-p="${pid}" data-s="${si}" data-i="${ii}" data-side="${side}"`;
  const types = [['time', 'Tiempo'], ['reps', 'Repeticiones'], ['ladder', 'Escalera']];
  if (m.dose.type === 'phases' || d.type === 'phases') types.push(['phases', 'Fases']);
  let body = '';
  if (d.type === 'time') body = group([row({ title: 'Duración', right: stepper('dose', `${base} data-k="secs" data-st="5" data-min="5" data-max="600"`, fmtSecs(d.secs)) }), row({ title: 'Por lado', sub: 'Se repite en el lado izquierdo', right: toggle('dose:perSide', d.perSide, base) })]);
  if (d.type === 'reps') body = group([row({ title: 'Mínimo', right: stepper('dose', `${base} data-k="min" data-st="1" data-min="1" data-max="100"`, d.min) }), row({ title: 'Máximo', right: stepper('dose', `${base} data-k="max" data-st="1" data-min="1" data-max="100"`, d.max) }), row({ title: 'Por lado', right: toggle('dose:perSide', d.perSide, base) }), row({ title: 'Alternadas', right: toggle('dose:alternating', d.alternating, base) })]);
  if (d.type === 'ladder') body = group([row({ title: 'Desde', sub: 'Repeticiones de la primera serie', right: stepper('dose', `${base} data-k="from" data-st="1" data-min="1" data-max="30"`, d.from) }), row({ title: 'Hasta', right: stepper('dose', `${base} data-k="to" data-st="1" data-min="1" data-max="30"`, d.to) }), row({ title: 'Descanso entre series', right: stepper('dose', `${base} data-k="rest" data-st="5" data-min="5" data-max="90"`, fmtSecs(d.rest)) }), row({ title: 'Por lado', right: toggle('dose:perSide', d.perSide, base) })], { footer: 'Series cortas que suben de a una repetición con descansos breves: el músculo no alcanza a recuperarse y cada serie exige más.' });
  if (d.type === 'phases') body = group(d.phases.map((ph, k) => row({ title: esc(ph.label) + (ph.perSide ? ' <span class="muted">· c/lado</span>' : ''), sub: `Posición ${ph.pos + 1}`, right: stepper('phase', `${base} data-k="${k}" data-st="5" data-min="5" data-max="300"`, fmtSecs(ph.secs)) })));
  return `<div class="sheet-head"><span></span><h2>${esc(duo ? 'Ejercicio en pareja' : m.name)}</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div>
    <div class="sheet-body">${duo ? seg('itemSide', base, [['a', esc(pp[0].name)], ['b', esc(pp[1].name)]], side) : ''}
    <div class="item-preview">${thumb(m, 1, duo ? pp[side === 'b' ? 1 : 0].model : undefined)}${thumb(m, 2, duo ? pp[side === 'b' ? 1 : 0].model : undefined)}</div>
    <p class="center item-name">${esc(m.name)}</p>
    ${seg('doseType', base, types, d.type)}${body}
    <p class="gf center">${esc(doseText(d))}</p>
    ${group([row({ title: '<span class="accent">Cambiar movimiento</span>', a: 'replaceMove', data: base, chev: true }), row({ title: '<span class="accent">Ver movimiento</span>', a: 'sheetOpenMove', data: `data-id="${m.id}"` }), row({ title: '<span class="danger">Quitar del plan</span>', a: 'delItem', data: base + ' data-close="1"' })])}</div>`;
}

function sectionSheetHTML(pid, si) {
  const p = store.plan(pid), sec = p.sections[si];
  const base = `data-p="${pid}" data-s="${si}"`;
  return `<div class="sheet-head"><span></span><h2>Bloque ${BADGE[si] || si + 1}</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    ${group([row({ title: 'Nombre', right: `<input class="inline" data-in="secName" ${base} value="${esc(sec.name)}">` }),
      row({ title: 'Tipo', right: seg('secKind', base, [['circuit', 'Circuito'], ['sequence', 'Secuencia']], sec.kind) }),
      ...(sec.kind === 'circuit' ? [row({ title: 'Rondas', right: stepper('secStep', `${base} data-k="rounds" data-st="1" data-min="1" data-max="10"`, sec.rounds) }), row({ title: 'Descanso entre rondas', right: stepper('secStep', `${base} data-k="rest" data-st="15" data-min="0" data-max="300"`, `${sec.rest} s`) })] : [])],
      { footer: (sec.kind === 'circuit' ? 'Circuito: haces todos los ejercicios seguidos y repites. Descansas al final de cada ronda.' : 'Secuencia: cada ejercicio una vez, en orden.') + (set().roundRest ? ` Ahora mismo Ajustes fija ${set().roundRest} s para todos los bloques.` : '') })}
    ${group([row({ title: 'Subir bloque', a: 'moveSection', data: `${base} data-d="-1"`, right: I.up }), row({ title: 'Bajar bloque', a: 'moveSection', data: `${base} data-d="1"`, right: I.down })])}
    ${group([row({ title: '<span class="danger">Eliminar bloque</span>', a: 'delSection', data: base })])}</div>`;
}

function peopleSheetHTML(pid) {
  const p = store.plan(pid), pp = people(p), opts = S().profiles.map(x => [x.id, esc(x.name)]);
  return `<div class="sheet-head"><span></span><h2>Participantes</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    ${pp.map((x, k) => group([row({ title: 'Perfil', right: seg('personProfile', `data-p="${pid}" data-k="${k}"`, opts, x.profile) }), row({ title: 'Dibujos', right: `<span class="muted">${GENDER[x.model]}</span>` })], { header: k === 0 ? 'Persona 1 · imagen de arriba' : 'Persona 2 · imagen de abajo' })).join('')}
    <p class="gf">El nombre, el género y las cargas se editan en Ajustes → Perfiles. Cada persona puede hacer un ejercicio distinto en el mismo turno: edita cada ejercicio del plan y elige la persona arriba.</p></div>`;
}

// ── calorías: hoja informativa (3 ideas, límites y fuentes)
function kcalInfoHTML() {
  const li = x => `<div class="row tip"><span class="num">${x[0]}</span><span class="rt"><span class="rtt">${x[1]}</span></span></div>`;
  return `<div class="sheet-head"><span></span><h2>Cómo se estiman las kcal</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    ${group([
      [1, 'Cada ejercicio tiene una intensidad (MET). Calorías ≈ MET × 3,5 × tu peso ÷ 200 × minutos reales; las pausas cuentan como reposo activo.'],
      [2, 'Se ajusta con tu metabolismo en reposo (peso, estatura, edad y sexo) y, si registraste mancuernas o kettlebell, un poco por la carga. Sin esos datos se usan promedios y se marca «estimado».'],
      [3, 'Es una aproximación: el error típico es de ±20 a 30 %. No es una medida ni una meta, y no sirve para «compensar» la comida.'],
    ].map(li))}
    ${group([row({ title: 'Cambiar el ajuste', sub: 'En Ajustes → Calorías', a: 'kcalSettings', chev: true })])}
    <p class="gf">Fuentes: Compendio de Actividad Física (Ainsworth et al. 2011, Med Sci Sports Exerc 43:1575; Herrmann et al. 2024, J Sport Health Sci 13:6) para los MET; Mifflin et al. 1990 (Am J Clin Nutr 51:241) para el metabolismo en reposo; Byrne et al. 2005 (J Appl Physiol 99:1112) para la corrección individual.</p></div>`;
}

// ── perfiles
const profOf = id => store.profile(id);
function profileSheetHTML(id) {
  const pr = profOf(id), L = pr.loads, last = pr.weights.length ? pr.weights[pr.weights.length - 1].kg : '';
  const base = `data-id="${id}"`, kg = v => v ? `${v} kg` : 'Sin';
  return `<div class="sheet-head"><span></span><h2>${esc(pr.name || 'Perfil')}</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    ${group([row({ title: 'Nombre', right: `<input class="inline" data-in="profName" ${base} value="${esc(pr.name)}" placeholder="Nombre" autocomplete="off" maxlength="24">` }),
      row({ title: 'Género', sub: 'Define el modelo de las animaciones', right: seg('profGender', base, [['f', 'Mujer'], ['m', 'Hombre']], pr.gender) }),
      row({ title: 'Perfil activo', sub: 'Se usa en los planes individuales', right: toggle('prof:active', pr.id === S().activeProfile, base) })])}
    ${group([row({ title: 'Año de nacimiento', right: `<input class="inline short" type="number" inputmode="numeric" data-in="profNum" data-k="birthYear" ${base} value="${pr.birthYear ?? ''}" placeholder="Opcional" min="1920" max="${new Date().getFullYear()}">` }),
      row({ title: 'Estatura (cm)', right: `<input class="inline short" type="number" inputmode="decimal" data-in="profNum" data-k="heightCm" ${base} value="${pr.heightCm ?? ''}" placeholder="Opcional" min="80" max="250">` }),
      row({ title: 'Peso actual (kg)', right: `<input class="inline short" type="number" inputmode="decimal" step="0.1" data-in="profWeight" ${base} value="${last}" placeholder="Opcional" min="20" max="400">` })],
      { header: 'Datos corporales', footer: 'Opcionales. Al cambiar el peso se guarda con la fecha de hoy.' })}
    ${group([row({ title: 'Peso y medidas', sub: 'Registros, gráfico y totales', a: 'openBody', data: base, chev: true }), row({ title: 'Conectar con Apple Salud', sub: S().settings.healthShortcut ? 'Conectado · importar peso y estatura' : 'Trae tu peso y estatura con un Atajo', a: 'healthOpen', data: base, chev: true })])}
    ${group([row({ title: 'Mancuernas', right: stepper('profStep', `${base} data-k="dumbbellKg" data-st="0.5" data-max="40"`, kg(L.dumbbellKg)) }),
      row({ title: 'Kettlebell', right: stepper('profStep', `${base} data-k="kettlebellKg" data-st="1" data-max="48"`, kg(L.kettlebellKg)) }),
      row({ title: 'Banda de brazos', right: seg('profLevel', `${base} data-k="band"`, LEVEL, L.band) }),
      row({ title: 'Mini banda (piernas)', right: seg('profLevel', `${base} data-k="miniBand"`, LEVEL, L.miniBand) })], { header: 'Cargas', footer: 'Lo que usas normalmente; sirve para sugerir y estimar.' })}</div>`;
}

let picker = null;
function pickerList() {
  const q = picker.q.trim();
  const list = MOVES.filter(m => (picker.cat === 'all' || groupOf(m) === picker.cat) && textOk(m, q));
  return group(list.map(m => row({ icon: thumb(m), title: esc(m.name), sub: esc(m.focus.join(' · ')), right: `<span class="checkc ${picker.sel.includes(m.id) ? 'on' : ''}">${picker.sel.includes(m.id) ? I.check : ''}</span>`, a: 'pickerToggle', data: `data-id="${m.id}"`, cls: 'withthumb' })));
}
function pickerBtnLabel() { return picker.mode === 'replace' ? 'Cambiar' : `Añadir${picker.sel.length ? ` (${picker.sel.length})` : ''}`; }
function pickerHTML() {
  return `<div class="sheet-head"><button class="navbtn" data-a="closeSheet">Cancelar</button><h2>${picker.mode === 'replace' ? 'Cambiar' : 'Añadir'}</h2><button class="navbtn strong" data-a="pickerDone" ${picker.sel.length ? '' : 'disabled'}>${pickerBtnLabel()}</button></div>
    <div class="sheet-body"><div class="searchbar">${I.search}<input type="search" placeholder="Buscar" value="${esc(picker.q)}" data-in="pickerSearch"></div>
    <div class="chips">${[['all', 'Todos'], ...groupsPresent().map(g => [g, GROUP_NAME[g]])].map(([id, n]) => `<button class="chip ${picker.cat === id ? 'on' : ''}" data-a="pickerCat" data-id="${id}">${n}</button>`).join('')}</div>
    <div id="pickList">${pickerList()}</div></div>`;
}

function planSave() { store.save(); render(); warmFrames(); }
const newItem = (id, duo) => duo ? { move: id, dose: clone(MOVE_BY_ID[id].dose), b: { move: id, dose: clone(MOVE_BY_ID[id].dose) } } : { move: id, dose: clone(MOVE_BY_ID[id].dose) };
function toDuo(p) {
  const c = clone(p); c.id = uid(); c.mode = 'duo'; c.builtin = false; c.name = `${p.name} · en pareja`; c.starred = true;
  c.people = defaultPeople();
  c.sections.forEach(sec => sec.items.forEach(it => { it.dose = clone(doseOf(it)); it.b = { move: it.move, dose: clone(it.dose) }; }));
  return c;
}

// ───────────────────────── ACCIONES
const A = {
  eqOpen: el => { ui.eq = { id: el.dataset.id, pid: S().activeProfile, plan: el.dataset.p || null }; openSheet(eqSheetHTML(), { cls: 'eq', onClose: () => { ui.eq = null; render(); } }); },
  eqWho: el => { ui.eq.pid = el.dataset.v; refreshSheet(eqSheetHTML()); },
  eqLevel: el => { profOf(el.dataset.id).loads[el.dataset.k] = el.dataset.v; store.save(); refreshSheet(eqSheetHTML()); },
  eqStep: el => {
    const L = profOf(el.dataset.id).loads, k = el.dataset.k, d = +el.dataset.d, cur = L[k] || 0;
    if (el.dataset.list === 'kb') L[k] = d > 0 ? (KB_STEPS.find(v => v > cur) ?? KB_STEPS[KB_STEPS.length - 1]) : ([...KB_STEPS].reverse().find(v => v < cur) ?? 0);
    else L[k] = Math.round(clamp(cur + d * +el.dataset.st, 0, +el.dataset.max) * 10) / 10;
    store.save(); refreshSheet(eqSheetHTML());
  },
  eqMore: el => {
    const row = el.closest('.eqrow'), open = !row.classList.contains('open'), n = el.dataset.n;
    ui.eqOpen[el.dataset.key] = open;
    const h0 = row.offsetHeight; row.classList.toggle('open', open); el.setAttribute('aria-expanded', open); el.textContent = open ? 'Menos' : `+${n}`;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const h1 = row.offsetHeight; if (h0 === h1) return;
    row.style.height = h0 + 'px'; row.style.overflow = 'hidden'; row.getBoundingClientRect();
    row.style.transition = 'height .3s cubic-bezier(.2,.8,.2,1)'; row.style.height = h1 + 'px';
    const end = () => { row.style.height = row.style.overflow = row.style.transition = ''; };
    row.addEventListener('transitionend', end, { once: true }); setTimeout(end, 450);
  },
  tab: el => { stopAnim(); switchTab(el.dataset.id); },
  back: () => { stopAnim(); back(); },
  openPlan: el => { if (nav.tab !== 'train') nav.tab = 'train'; push('plan', { id: el.dataset.id }); },
  openMove: el => { stopAnim(); ui.moveAuto = null; push('move', { id: el.dataset.id }); },
  sheetOpenMove: el => { closeSheet(); if (P.steps) return; push('move', { id: el.dataset.id }); },
  dismissInstall: () => { ui.dismissedInstall = true; sessionStorage.setItem('ptw.noinstall', '1'); render(); },
  closeSheet: () => closeSheet(),
  asPick: el => { const a = actionSheet.actions[+el.dataset.i]; closeSheet(); setTimeout(() => a.fn(), 50); },
  openFilters: () => openSheet(filtersHTML(), { onClose: render }),
  fToggle: el => { const a = ui.f[el.dataset.k], v = el.dataset.v, i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); refreshSheet(filtersHTML()); },
  fRemove: el => { const a = ui.f[el.dataset.k]; a.splice(a.indexOf(el.dataset.v), 1); render(); },
  fClear: () => { ui.f = { g: [], e: [], l: [], m: [] }; refreshSheet(filtersHTML()); },
  calMove: el => { let { y, m } = ui.cal; m += +el.dataset.d; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } ui.cal = { y, m }; render(); },
  showPos: el => { stopAnim(); ui.moveShow[el.dataset.id] = +el.dataset.v; render(); },
  animMove: el => { const id = el.dataset.id; if (anim && anim.id === id) { stopAnim(); } else { stopAnim(); anim = { id }; } render(); },
  goalStep: el => { const pr = store.active; pr.weeklyGoal = clamp(goalOf(pr.id) + +el.dataset.d, 1, 7); store.save(); render(); },
  trend: el => { ui.trend = el.dataset.v; render(); },
  trendBar: el => {
    const r = $('#trRead'), k = TREND[ui.trend] ? ui.trend : 'min';
    if (r) r.innerHTML = `<b>${(+el.dataset.v).toLocaleString('es')}</b> ${esc(TREND[k][1] || 'sesiones')}<small class="muted">Semana del ${esc(el.dataset.t)}</small>`;
    document.querySelectorAll('.tchart .tb.sel').forEach(x => x.classList.toggle('sel', false));
    el.classList.toggle('sel', true);
  },
  // rotación (v1.27)
  novOther: el => { const R = rot(), c = R.cur[el.dataset.id]; if (c) { R.cur[el.dataset.id] = { skip: [...(c.skip || []), c.to].slice(-12) }; } sfx.tap(); const n = novelty(store.plan(el.dataset.id)); render(); if (!n) toast('No hay otra alternativa compatible por ahora'); },
  novOff: el => { rot().cur[el.dataset.id] = { off: true }; store.save(); render(); },
  novOn: el => { delete rot().cur[el.dataset.id]; store.save(); render(); },
  // niveles y logros
  movesMode: el => { ui.movesMode = el.dataset.v === 'recipes' ? 'recipes' : 'moves'; try { localStorage.setItem('ptw.movesMode', ui.movesMode); } catch (e) { } nav.stacks.moves = nav.stacks.moves.slice(0, 1); stopAnim(); render(); },
  recBook: el => push('recBook', { id: el.dataset.id }),
  recOpen: el => push('recipe', { id: el.dataset.id }),
  recGuide: el => push('recGuide', { book: el.dataset.book, i: el.dataset.i }),
  recGluten: () => { const f = foodOf(store.active); f.noGluten = !f.noGluten; store.save(); render(); },
  foodHistOpen: el => openSheet(foodHistSheetHTML(el.dataset.id), { cls: 'tall' }),
  foodOpen: () => { ui.fs = [{ v: 'food' }]; ui.foodZone = null; fsShow(true); },
  fsGo: el => { const d = el.dataset; (ui.fs = ui.fs || [{ v: 'food' }]).push({ v: d.v, id: d.id, book: d.book, i: d.i }); fsShow(); },
  fsBack: () => { if ((ui.fs || []).length > 1) ui.fs.pop(); fsShow(); },
  recipesOpen: () => { ui.fs = [{ v: 'lib' }]; fsShow(true); },
  foodZone: el => { ui.foodZone = ui.foodZone === el.dataset.z ? null : el.dataset.z; const box = $('#sheet-layer .fb'); if (box) { box.querySelectorAll('[data-z]').forEach(x => x.classList.toggle('on', x.dataset.z === ui.foodZone)); const t = box.querySelector(`.fb-z[data-z="${ui.foodZone}"]`); if (t) t.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
  foodPathAll: () => { ui.foodPathAll = !ui.foodPathAll; refreshSheet(fsHTML()); },
  foodTick: el => {
    const pr = store.profile(el.dataset.id), f = foodOf(pr), ch = el.dataset.ch, r = ch ? foodTickFn(f, today(), ch) : foodTickFn(f, today()); store.save();
    if (r.completed) {
      sfx.tap(); const ms = foodMilestones(pr.id); store.save();
      const xp = `+${r.completed.t === 'recipe' ? XP_RECIPE : XP_DONE} XP`;
      if (!foodPop(r.completed, { title: `¡Desafío cumplido! ${xp}`, sub: ms ? `Logro: ${ms.name}` : '' })) toast(ms ? `¡Desafío cumplido! Logro: ${ms.name}` : `¡Desafío cumplido! ${xp}`, 2600);
      ui.foodZone = null; const sh = $('#sheet-layer .sheet'); if (sh) sh.scrollTop = 0;
    } else if (r.on) {
      sfx.tap(); const c = ch ? CHALLENGE_BY_ID[ch] : current(f), msg = c.target > 1 ? `+${XP_TICK} XP · ${daysOf(f, c.id).length} de ${c.target} días` : `+${XP_TICK} XP`;
      if (!foodPop(c, { title: msg })) toast(msg);
    }
    foodRefresh();
  },
  // tocar la tarjeta adelanta; al final, tocar fuera cierra
  fpNext: el => { if (FP.i < FP.ben.length) fpStep(FP.i + 1); else if (el.classList.contains('fp-scrim')) fpClose(); },
  fpPin: el => { if (FP.i >= FP.ben.length) fpShow(+el.dataset.i); },
  fpClose: () => fpClose(),
  foodUndo: el => {
    const pr = store.profile(el.dataset.id); if (!foodUndoFn(foodOf(pr), today())) return;
    // los logros de alimentación de hoy que ya no se cumplen se retiran (fue un toque por error)
    const have = pr.milestones || {}, st = statsOf(profEntries(pr.id), pr.id, goalOf(pr.id), foodStats(pr));
    MILESTONES.forEach(m => { if (have[m.id] === todayISO() && /^(food|fdays|recipe)/.test(m.id) && !m.test(st)) delete have[m.id]; });
    store.save(); foodRefresh();
  },
  foodSkip: el => { const pr = store.profile(el.dataset.id), f = foodOf(pr), was = current(f), n = foodSkipFn(f); if (!n) return; store.save(); ui.foodZone = null; foodRefresh(); const sh = $('#sheet-layer .sheet'); if (sh) sh.scrollTop = 0; toast(`«${was.title}» queda para el final`); },
  foodRestart: el => { const pr = store.profile(el.dataset.id); foodRestartFn(foodOf(pr)); store.save(); foodRefresh(); },
  recipeDel: () => { if (!confirm('¿Eliminar el recetario de este teléfono? Puedes volver a importarlo cuando quieras.')) return; deletePack().catch(() => { }); delete set().recipePack; store.save(); render(); toast('Recetario eliminado'); },
  levelOpen: () => openSheet(levelSheetHTML(S().activeProfile), { cls: 'tall' }),
  achOpen: el => { closeSheet(); setTimeout(() => openSheet(achSheetHTML(el.dataset.id), { cls: 'tall' }), 260); },
  gearHave: el => { const pr = store.profile(el.dataset.id); pr.gear = pr.gear || {}; pr.gear[el.dataset.g] = todayISO(); store.save(); refreshSheet(levelSheetHTML(pr.id)); toast('Anotado. Ajusta el peso en Perfil → Cargas'); },
  planUpdate: el => { const pl = store.plan(el.dataset.id); if (!pl) return; const before = clone(pl); store.restoreBuiltin(pl.id); render(); undoToast('Plan actualizado', () => { const i = S().plans.findIndex(x => x.id === before.id); if (i >= 0) S().plans[i] = before; store.save(); render(); }); },
  planKeep: el => { const pl = store.plan(el.dataset.id); if (!pl) return; delete pl.updateAvailable; store.save(); render(); toast('Mantienes tu versión'); },
  toggleStar: el => { const pl = store.plan(el.dataset.id); if (!pl) return; store.setStar(pl.id, !pl.starred); render(); toast(pl.starred ? `«${pl.name}» destacado` : `«${pl.name}» archivado`); },
  recapOpen: el => openRecap(el.dataset.pid, +el.dataset.y, +el.dataset.m),
  recapShare: async () => {
    const r = ui.recap; if (!r) return;
    try {
      const res = await shareRecap(r.cv, `resumen-${r.y}-${String(r.m + 1).padStart(2, '0')}.png`, `Mi ${monthName(r.y, r.m).toLowerCase()}`);
      if (res === 'download') toast('Imagen guardada');
    } catch (e) { toast('No pude crear la imagen'); }
  },
  musicOpen: () => { ui.music = null; openSheet(musicHTML(), { cls: 'tall', onClose: () => { ui.music = null; } }); },
  musicAdd: () => { ui.music = { mode: 'form', id: null, name: '', url: '', err: '' }; refreshSheet(musicHTML()); },
  musicEdit: el => { const x = myLists().find(y => y.id === el.dataset.id); if (!x) return; ui.music = { mode: 'form', id: x.id, name: x.name, url: x.url, err: '' }; refreshSheet(musicHTML()); },
  musicBack: () => { ui.music = null; refreshSheet(musicHTML()); },
  musicSave: () => {
    const m = ui.music; if (!m) return;
    const name = m.name.trim(), url = m.url.trim();
    if (!name) { m.err = 'Escribe un nombre.'; refreshSheet(musicHTML()); return; }
    if (!validSpotifyURL(url)) { m.err = `El enlace debe empezar con ${SPOTIFY_PREFIX}`; refreshSheet(musicHTML()); return; }
    const arr = Array.isArray(set().playlists) ? set().playlists : (set().playlists = []);
    const i = arr.findIndex(x => x.id === m.id);
    if (i >= 0) arr[i] = { ...arr[i], name, url }; else arr.push({ id: uid(), name, url });
    store.save(); ui.music = null; refreshSheet(musicHTML());
  },
  musicDel: el => { set().playlists = (set().playlists || []).filter(x => x.id !== el.dataset.id); store.save(); ui.music = null; refreshSheet(musicHTML()); },
  streakOpen: () => openSheet(streakSheetHTML(S().activeProfile)),
  toggleArchive: () => { ui.archiveOpen = !ui.archiveOpen; render(); },
  actAdd: el => { ui.act = { id: null, pid: el.dataset.id || S().activeProfile, type: 'bici', date: todayISO(), mins: '', km: '', intensity: 'moderada' }; openSheet(actSheetHTML(), { cls: 'tall' }); },
  actEdit: el => {
    const x = S().history.find(h => h.id === el.dataset.id); if (!x) return;
    ui.act = { id: x.id, pid: (x.profiles || [firstPid()])[0], type: x.activity, date: localISO(x.date), mins: String(Math.round(x.secs / 60)), km: x.km ? String(x.km) : '', intensity: x.intensity || 'moderada' };
    openSheet(actSheetHTML(), { cls: 'tall' });
  },
  actType: el => { const d = ui.act; d.type = el.dataset.v; if (!ACTIVITY_BY_ID[d.type].km) d.km = ''; refreshSheet(actSheetHTML()); },
  actInt: el => { ui.act.intensity = el.dataset.v; refreshSheet(actSheetHTML()); },
  actSave: () => {
    const d = ui.act, c = actCalc(d), bad = m => { d.err = m; refreshSheet(actSheetHTML()); };
    if (!c.ok) return bad('Escribe una duración entre 1 y 720 minutos.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || d.date > todayISO()) return bad('Elige una fecha válida (hoy o antes).');
    const h = S().history, old = d.id ? h.find(x => x.id === d.id) : null;
    const date = old && localISO(old.date) === d.date ? old.date : d.date === todayISO() ? new Date().toISOString() : new Date(d.date + 'T12:00:00').toISOString();
    const e = { id: old ? old.id : uid(), type: 'activity', activity: d.type, date, secs: Math.round(c.mins * 60), ...(c.km ? { km: c.km } : {}), intensity: d.intensity, profiles: [d.pid], kcal: { [d.pid]: c.r.kcal }, ...(c.r.estimated ? { kcalApprox: [d.pid] } : {}) };
    if (old) h[h.indexOf(old)] = e; else h.push(e);
    commitMilestones([d.pid], new Date(date).getTime(), e.secs, null);
    store.save(); ui.act = null; closeSheet(); render(); toast(old ? 'Actividad actualizada' : `${actOf(e).name} registrada${kcalText(c.r.kcal) ? ' · ' + kcalText(c.r.kcal) : ''}`);
  },
  actDel: () => {
    const h = S().history, i = h.findIndex(x => x.id === ui.act.id); if (i < 0) return;
    const rem = h.splice(i, 1)[0]; store.save(); ui.act = null; closeSheet(); render();
    undoToast('Actividad eliminada', () => { h.push(rem); planSave(); });
  },
  mmPerson: el => { ui.mmPerson[el.dataset.p] = +el.dataset.v; render(); },
  mmRange: el => { ui.mmRange = el.dataset.v; render(); },
  mmBig: el => {
    const c = ui.mmCtx[el.dataset.id]; if (!c) return;
    openSheet(`<div class="sheet-head"><span></span><h2>Qué trabaja</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body"><div id="mmBigFig" class="mm-bigfig"></div><p class="gf center">Toca un músculo para ver su nombre y cuánto trabaja.</p></div>`, { cls: 'tall' });
    injectMuscleMapCSS();
    sheetMaps.push(mountMuscleMap($('#mmBigFig'), c.load, { ...c.opts, views: 'both', titles: true, legend: true, topN: 5 }));
  },
  histTab: el => { ui.histTab = el.dataset.v; render(); },
  histProf: el => { ui.histPid = el.dataset.v; render(); },
  bodyAdd: el => { ui.bodyDraft = { pid: el.dataset.id || histPid(), orig: null, date: todayISO(), kg: '', cm: '' }; openSheet(bodySheetHTML(), { cls: 'tall' }); },
  bodyEdit: el => { const pr = store.profile(el.dataset.id), w = (pr.weights || []).find(x => x.date === el.dataset.date); if (!w) return; ui.bodyDraft = { pid: pr.id, orig: w.date, date: w.date, kg: String(w.kg), cm: w.cm ? String(w.cm) : '' }; openSheet(bodySheetHTML(), { cls: 'tall' }); },
  bodySave: () => {
    const d = ui.bodyDraft, pr = store.profile(d.pid), kg = Math.round(parseFloat(String(d.kg).replace(',', '.')) * 10) / 10, cm = parseFloat(String(d.cm).replace(',', '.'));
    const bad = m => { d.err = m; refreshSheet(bodySheetHTML()); };
    if (!(kg >= 20 && kg <= 400)) return bad('Escribe un peso entre 20 y 400 kg.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || d.date > todayISO()) return bad('Elige una fecha válida (hoy o antes).');
    if (d.cm !== '' && !(cm >= 80 && cm <= 250)) return bad('La estatura debe estar entre 80 y 250 cm.');
    pr.weights = (pr.weights || []).filter(w => w.date !== d.orig && w.date !== d.date);
    pr.weights.push({ date: d.date, kg, ...(cm > 0 ? { cm: Math.round(cm * 10) / 10 } : {}) });
    pr.weights.sort((a, b) => a.date < b.date ? -1 : 1);
    const lastCm = [...pr.weights].reverse().find(w => w.cm); if (lastCm) pr.heightCm = lastCm.cm;
    store.save(); ui.bodyDraft = null; closeSheet(); render(); toast('Registro guardado');
  },
  bodyDel: () => {
    const d = ui.bodyDraft, pr = store.profile(d.pid), removed = pr.weights.find(w => w.date === d.orig); if (!removed) return;
    pr.weights = pr.weights.filter(w => w !== removed); store.save(); ui.bodyDraft = null; closeSheet(); render();
    undoToast('Registro eliminado', () => { pr.weights.push(removed); pr.weights.sort((a, b) => a.date < b.date ? -1 : 1); store.save(); render(); });
  },
  openBody: el => { closeSheet(); ui.histTab = 'body'; ui.histPid = el.dataset.id; nav.tab = 'history'; nav.stacks.history = nav.stacks.history.slice(0, 1); render(); },
  kcalInfo: () => openSheet(kcalInfoHTML()),
  kcalSettings: () => { closeSheet(); if (P.steps) return; nav.tab = 'settings'; nav.stacks.settings = nav.stacks.settings.slice(0, 1); render(); setTimeout(() => { const g = document.getElementById('kcalGroup'); if (g) g.scrollIntoView({ block: 'center' }); }, 60); },
  muscleMap: () => openSheet(`<div class="sheet-head"><span></span><h2>Músculos</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body"><img class="musclemap" src="img/muscle-map.webp" alt="Mapa de músculos de frente y de espalda"><p class="gf">En cada ejercicio, el <b>naranja</b> marca el músculo que debes sentir trabajar y el <b>amarillo</b> el de apoyo.</p></div>`),
  toggleEdit: el => { ui.editing[el.dataset.id] = !ui.editing[el.dataset.id]; render(); },
  start: el => startSession(el.dataset.id),
  startSection: el => startSession(el.dataset.p, +el.dataset.s),
  planMenu: el => {
    const p = store.plan(el.dataset.id), s = S();
    const acts = [];
    acts.push({ label: p.starred ? 'Archivar (quitar de destacados)' : 'Destacar (★)', fn: () => { store.setStar(p.id, !p.starred); render(); toast(p.starred ? 'Plan destacado' : 'Plan archivado'); } });
    if (isDuo(p)) acts.push({ label: 'Participantes', fn: () => openSheet(peopleSheetHTML(p.id), { onClose: render }) });
    acts.push({ label: 'Duplicar', fn: () => { const c = clone(p); c.id = uid(); c.name = p.name + ' (copia)'; c.builtin = false; c.starred = true; s.plans.push(c); store.save(); push('plan', { id: c.id }); toast('Plan duplicado'); } });
    if (!isDuo(p)) acts.push({ label: 'Crear versión en pareja', fn: () => { const c = toDuo(p); s.plans.push(c); store.save(); push('plan', { id: c.id }); toast('Plan en pareja creado'); } });
    if (store.isBuiltin(p.id)) acts.push({ label: 'Restaurar plan original', destructive: true, fn: () => { store.restoreBuiltin(p.id); render(); toast('Plan restaurado'); } });
    if (s.plans.length > 1) acts.push({ label: 'Eliminar plan', destructive: true, fn: () => {
      const i = s.plans.indexOf(p); s.plans.splice(i, 1);
      if (store.isBuiltin(p.id)) s.hiddenBuiltins.push(p.id);
      if (s.activePlanId === p.id) s.activePlanId = s.plans[0].id;
      store.save(); back(); toast('Plan eliminado');
    } });
    actionSheet(p.name, acts);
  },
  newPlan: () => { ui.np = { mode: 'solo' }; openSheet(newPlanHTML(), { cls: 'newplan' }); const f = $('#npName'); if (f) f.focus(); },
  npMode: el => { const f = $('#npName'); ui.np.name = f ? f.value : ''; ui.np.mode = el.dataset.v; refreshSheet(newPlanHTML()); const g = $('#npName'); if (g) g.focus(); },
  npGo: () => createPlan(ui.np.mode, ($('#npName').value || '').trim() || 'Mi plan'),
  editItem: el => openSheet(itemSheetHTML(el.dataset.p, +el.dataset.s, +el.dataset.i, 'a'), { onClose: render }),
  itemSide: el => refreshSheet(itemSheetHTML(el.dataset.p, +el.dataset.s, +el.dataset.i, el.dataset.v)),
  editSection: el => openSheet(sectionSheetHTML(el.dataset.p, +el.dataset.s), { onClose: render }),
  delItem: el => {
    const sec = store.plan(el.dataset.p).sections[+el.dataset.s];
    const removed = sec.items.splice(+el.dataset.i, 1)[0]; store.save();
    if (el.dataset.close) closeSheet(); render();
    undoToast(`Quitado: ${MOVE_BY_ID[removed.move].name}`, () => { sec.items.splice(+el.dataset.i, 0, removed); planSave(); });
  },
  moveItem: el => { const sec = store.plan(el.dataset.p).sections[+el.dataset.s], i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= sec.items.length) return; [sec.items[i], sec.items[j]] = [sec.items[j], sec.items[i]]; planSave(); },
  addSection: el => { const p = store.plan(el.dataset.p); p.sections.push({ id: uid(), name: `Bloque ${p.sections.length + 1}`, kind: 'circuit', rounds: 3, rest: 45, items: [] }); planSave(); },
  moveSection: el => { const p = store.plan(el.dataset.p), i = +el.dataset.s, j = i + +el.dataset.d; if (j < 0 || j >= p.sections.length) return; [p.sections[i], p.sections[j]] = [p.sections[j], p.sections[i]]; store.save(); closeSheet(); },
  delSection: el => { const p = store.plan(el.dataset.p), i = +el.dataset.s; closeSheet(); setTimeout(() => confirmSheet(`¿Eliminar «${p.sections[i].name}»?`, 'Eliminar bloque', () => { p.sections.splice(i, 1); planSave(); }), 300); },
  secKind: el => { const sec = store.plan(el.dataset.p).sections[+el.dataset.s]; sec.kind = el.dataset.v; if (sec.kind === 'circuit' && !sec.rounds) sec.rounds = 3; store.save(); refreshSheet(sectionSheetHTML(el.dataset.p, +el.dataset.s)); },
  secStep: el => { const sec = store.plan(el.dataset.p).sections[+el.dataset.s], k = el.dataset.k; sec[k] = clamp((sec[k] || 0) + +el.dataset.d * +el.dataset.st, +el.dataset.min, +el.dataset.max); store.save(); refreshSheet(sectionSheetHTML(el.dataset.p, +el.dataset.s)); },
  personProfile: el => { const p = store.plan(el.dataset.p); p.people = people(p).map(x => ({ profile: x.profile })); p.people[+el.dataset.k].profile = el.dataset.v; store.save(); refreshSheet(peopleSheetHTML(p.id)); },
  editProfile: el => openSheet(profileSheetHTML(el.dataset.id), { onClose: render }),
  profGender: el => { profOf(el.dataset.id).gender = el.dataset.v; store.save(); applyTheme(); warmFrames(); refreshSheet(profileSheetHTML(el.dataset.id)); },
  profLevel: el => { profOf(el.dataset.id).loads[el.dataset.k] = el.dataset.v; store.save(); refreshSheet(profileSheetHTML(el.dataset.id)); },
  profStep: el => { const L = profOf(el.dataset.id).loads, k = el.dataset.k; L[k] = Math.round(clamp((L[k] || 0) + +el.dataset.d * +el.dataset.st, 0, +el.dataset.max) * 10) / 10; store.save(); refreshSheet(profileSheetHTML(el.dataset.id)); },
  doseType: el => {
    const h = holderOf(el), m = MOVE_BY_ID[h.move], v = el.dataset.v;
    if (v === 'time') h.dose = { type: 'time', secs: 30 }; else if (v === 'reps') h.dose = { type: 'reps', min: 10, max: 12 }; else if (v === 'ladder') h.dose = { type: 'ladder', from: 3, to: 7, rest: 15 }; else h.dose = clone(m.dose.type === 'phases' ? m.dose : doseOf(h));
    store.save(); refreshItem(el);
  },
  dose: el => {
    const h = holderOf(el); h.dose = clone(doseOf(h)); const k = el.dataset.k;
    h.dose[k] = clamp((h.dose[k] || 0) + +el.dataset.d * +el.dataset.st, +el.dataset.min, +el.dataset.max);
    if (k === 'min' && h.dose.max < h.dose.min) h.dose.max = h.dose.min;
    if (k === 'max' && h.dose.min > h.dose.max) h.dose.min = h.dose.max;
    if (k === 'from' && h.dose.to < h.dose.from) h.dose.to = h.dose.from;
    if (k === 'to' && h.dose.from > h.dose.to) h.dose.from = h.dose.to;
    store.save(); refreshItem(el);
  },
  phase: el => {
    const h = holderOf(el); h.dose = clone(doseOf(h)); const ph = h.dose.phases[+el.dataset.k];
    ph.secs = clamp(ph.secs + +el.dataset.d * +el.dataset.st, +el.dataset.min, +el.dataset.max);
    store.save(); refreshItem(el);
  },
  addMoves: el => { picker = { mode: 'add', p: el.dataset.p, s: +el.dataset.s, q: '', cat: 'all', sel: [] }; openSheet(pickerHTML(), { cls: 'tall' }); },
  replaceMove: el => { picker = { mode: 'replace', p: el.dataset.p, s: +el.dataset.s, i: +el.dataset.i, side: el.dataset.side, q: '', cat: 'all', sel: [] }; refreshSheet(pickerHTML()); $('#sheet-layer .sheet').classList.add('tall'); },
  pickerCat: el => { picker.cat = el.dataset.id; refreshSheet(pickerHTML()); },
  pickerToggle: el => {
    const id = el.dataset.id;
    if (picker.mode === 'replace') picker.sel = [id];
    else { const i = picker.sel.indexOf(id); if (i >= 0) picker.sel.splice(i, 1); else picker.sel.push(id); }
    $('#pickList').innerHTML = pickerList(); const b = $('[data-a="pickerDone"]'); b.disabled = !picker.sel.length; b.textContent = pickerBtnLabel();
  },
  pickerDone: () => {
    const p = store.plan(picker.p), sec = p.sections[picker.s];
    if (picker.mode === 'replace') {
      const it = sec.items[picker.i], h = picker.side === 'b' ? it.b : it, id = picker.sel[0];
      h.move = id; h.dose = clone(MOVE_BY_ID[id].dose); store.save();
      refreshSheet(itemSheetHTML(picker.p, picker.s, picker.i, picker.side)); $('#sheet-layer .sheet').classList.remove('tall'); toast('Movimiento cambiado'); return;
    }
    picker.sel.forEach(id => sec.items.push(newItem(id, isDuo(p))));
    toast(`${picker.sel.length} añadido${picker.sel.length > 1 ? 's' : ''}`); store.save(); closeSheet(); render();
  },
  addToPlan: el => {
    const id = el.dataset.id, acts = [];
    S().plans.forEach(p => p.sections.forEach(sec => acts.push({ label: `${p.name} · ${sec.name}`, fn: () => { sec.items.push(newItem(id, isDuo(p))); planSave(); toast(`Añadido a ${sec.name}`); } })));
    actionSheet('Añadir a…', acts);
  },
  openSession: el => {
    const x = S().history.find(h => h.id === el.dataset.id); if (!x) return;
    if (x.type === 'activity') return A.actEdit(el);
    const mp = x.moveSecs && Object.keys(x.moveSecs).find(k => store.state.profiles.some(q => q.id === k) && Object.keys(x.moveSecs[k]).length);
    openSheet(`<div class="sheet-head"><span></span><h2>${esc(x.planName)}</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
      <div class="sess-top">${x.photo ? `<button class="sess-photo" data-a="photoOpen" data-id="${x.id}" aria-label="Ver la foto de esta sesión"><img alt="" data-pid="${x.id}"></button>` : `<span class="mood big">${x.mood || '✓'}</span>`}<p>${new Date(x.date).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p></div>
      ${group([row({ title: 'Duración', right: `<span class="muted">${clock(x.secs)}</span>` }), ...(x.kcal ? S().profiles.filter(pr => x.kcal[pr.id] != null).map(pr => row({ title: `Calorías${Object.keys(x.kcal).length > 1 ? ' · ' + esc(pr.name) : ''}`, right: `<span class="muted">${kcalText(x.kcal[pr.id]) || '—'}${(x.kcalApprox || []).includes(pr.id) ? ' · estimado' : ''}</span>` })) : []), row({ title: 'Ejercicios', right: `<span class="muted">${x.worked} de ${x.total}</span>` }), row({ title: 'Bloques', right: `<span class="muted">${esc((x.sections || []).join(', '))}</span>` }), ...(x.people ? [row({ title: 'En pareja', right: `<span class="muted">${esc(x.people.join(' + '))}</span>` })] : [])])}
      ${teSessHTML(x)}
      ${mp ? mmCardHTML({ id: 'mmSess', title: `Músculos de esta sesión${Object.keys(x.moveSecs).length > 1 ? ' · ' + esc(store.profile(mp).name) : ''}`, big: false, hint: 'Relativo al músculo que más trabajó en la sesión.' }) : ''}
      ${x.note ? group([`<div class="row"><span class="rt"><span class="rtt">${esc(x.note)}</span></span></div>`], { header: 'Notas' }) : ''}
      ${group([row({ title: '<span class="danger">Eliminar sesión</span>', a: 'delSession', data: `data-id="${x.id}"` })])}</div>`);
    if (x.photo) fillThumbs($('#sheet-layer'));
    if (mp) mountMapCard('mmSess', muscleLoadFromMoves(Object.entries(x.moveSecs[mp]).map(([id, secs]) => ({ move: id, secs })), MOVE_BY_ID), { gender: store.profile(mp).gender, format: histFormat }, true);
  },
  calDay: el => {
    const k = el.dataset.k, pr = store.profile(histPid()), xs = profEntries(pr.id).filter(x => dayKey(x.date) === k).sort((a, b) => new Date(a.date) - new Date(b.date));
    if (!xs.length) return;
    const [y, m, d] = k.split('-').map(Number), t0 = new Date(y, m - 1, d).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    openSheet(`<div class="sheet-head"><span></span><h2>${esc(t0.charAt(0).toUpperCase() + t0.slice(1))}</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">${group(xs.map(x => dayRowHTML(x, pr)))}${xs.some(x => x.photo) ? '<p class="gf">Toca la foto para ver la tarjeta y compartirla.</p>' : ''}</div>`);
    fillThumbs($('#sheet-layer'));
  },
  photoOpen: el => { const x = S().history.find(h => h.id === el.dataset.id); if (!x) return; showCard(x.id, () => cardInfoOf(x), () => { delete x.photo; store.save(); render(); }); },
  cardShare: async () => {
    if (!ui.card) return; const f = cardFile();
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Mi entrenamiento' }); } catch (e) { if (!e || e.name !== 'AbortError') downloadFile(f); } }
    else downloadFile(f);
  },
  cardSave: () => { if (ui.card) { downloadFile(cardFile()); toast('Imagen lista para guardar'); } },
  cardDel: () => {
    const c = ui.card; if (!c) return;
    confirmSheet('Se borrará la foto de este teléfono. La sesión se queda.', 'Quitar foto', () => { deletePhoto(c.id).catch(() => { }).then(() => { c.onGone && c.onGone(); toast('Foto quitada'); }); });
  },
  delSession: el => { const h = S().history, i = h.findIndex(x => x.id === el.dataset.id); const rem = h.splice(i, 1)[0]; store.save(); closeSheet(); render(); let undone = false; if (rem.photo) setTimeout(() => { if (!undone) deletePhoto(rem.id).catch(() => { }); }, 6000); undoToast('Sesión eliminada', () => { undone = true; h.push(rem); planSave(); }); },
  setStep: el => { const st = set(), k = el.dataset.k; st[k] = Math.round(clamp(st[k] + +el.dataset.d * +el.dataset.st, +el.dataset.min, +el.dataset.max) * 10) / 10; afterSetting(); },
  setSeg: el => { set()[el.dataset.k] = el.dataset.v; afterSetting(); },
  testSound: () => { unlockAudio(); sfx.tick(); setTimeout(sfx.tick, 700); setTimeout(() => sfx.tick(true), 1400); setTimeout(sfx.go, 2100); setTimeout(sfx.side, 3000); setTimeout(sfx.rest, 3700); setTimeout(sfx.done, 4800); if (set().voice) setTimeout(() => say('Sentadilla goblet. Diez a doce repeticiones.'), 6200); },
  openMore: () => push('settingsMore'),
  openReminders: () => push('settingsReminders'),
  offerNo: () => { set().reminderOffer = true; store.save(); render(); },
  offerGo: () => { set().reminderOffer = true; store.save(); nav.tab = 'settings'; nav.stacks.settings = [{ v: 'settings' }, { v: 'settingsReminders' }]; render(); },
  remDay: el => { const pr = store.active, r = remOf(pr), d = +el.dataset.d; r.days = r.days.includes(d) ? r.days.filter(x => x !== d) : [...r.days, d]; pr.reminders = cleanReminder(r); store.save(); render(); },
  // .ics para Calendario (sin Atajo). SEQUENCE sube en cada archivo para que Calendario lo trate como actualización del mismo evento
  remICS: () => {
    const pr = store.active, r = remOf(pr); r.seq += 1; pr.reminders = r; store.save();
    const p = planForReminder(), mins = Math.max(10, Math.round(estimateSecs(buildSteps(p, set()), set()) / 60));
    const txt = buildICS({ profileId: pr.id, title: remTitle(), url: appStartURL(), reminder: r, minutes: mins, cancel: !r.on });
    const name = `entrena-${(pr.name || 'perfil').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'perfil'}${r.on ? '' : '-quitar'}.ics`;
    const blob = new Blob([txt], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(r.on ? 'Archivo listo: ábrelo para agregarlo a Calendario' : 'Archivo listo: ábrelo para quitar el evento');
  },
  remShortcut: () => { const pr = store.active, r = remOf(pr); r.seq += 1; pr.reminders = r; store.save(); runShortcut(remindersPayload({ profileName: pr.name, reminder: r, planName: planForReminder().name, url: appStartURL() })); },
  // Apple Salud
  healthOpen: el => { ui.healthPid = el.dataset.id || S().activeProfile; openSheet(healthSheetHTML(), { onClose: render }); },
  healthInstall: () => { if (hasInstallURL()) openURL(HEALTH.installURL); },
  healthInstalled: () => { set().healthShortcut = true; store.save(); refreshSheet(healthSheetHTML()); toast('Atajo marcado como instalado'); },
  healthUninstall: () => { set().healthShortcut = false; set().healthLog = false; store.save(); refreshSheet(healthSheetHTML()); },
  healthImport: el => { const pid = el.dataset.id || ui.healthPid || S().activeProfile, pr = store.profile(pid); closeSheet(); runShortcut(importPayload({ profileId: pr.id, profileName: pr.name, app: appStartURL() })); },
  healthPaste: el => {
    const pid = el.dataset.id || ui.healthPid || S().activeProfile;
    if (!navigator.clipboard || !navigator.clipboard.readText) { toast('Tu navegador no permite leer el portapapeles'); return; }
    navigator.clipboard.readText().then(t => { const m = applyHealth(parseHealth(t), pid); if (m) { closeSheet(); render(); toast(`Importado de Salud: ${m}`); } else toast('No encontré datos de Salud en el portapapeles'); }).catch(() => toast('No pude leer el portapapeles'));
  },
  pHealth: () => P.saveHealth(),
  openStorage: () => push('settingsStorage'),
  restorePlans: () => confirmSheet('Los planes incluidos volverán a su versión original. Tus planes propios no cambian.', 'Restaurar planes', () => { DEFAULT_PLANS.forEach(p => store.restoreBuiltin(p.id)); S().hiddenBuiltins = []; store.save(); render(); toast('Planes restaurados'); }),
  exportData: () => {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const name = `respaldo-entrenamiento-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    const done = () => { set().lastBackup = new Date().toISOString(); store.save(); render(); };
    if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: 'Respaldo' }).then(done).catch(() => {});
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); done(); }
  },
  importData: () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; f.text().then(t => { try { store.importJSON(t); configureAudio(set()); applyTheme(); render(); toast('Respaldo importado'); } catch (e) { toast('Archivo no válido'); } }); };
    inp.click();
  },
  resetAll: () => confirmSheet('Se borrarán tus planes editados, el historial y los ajustes.', 'Borrar todo', () => { store.reset(); configureAudio(set()); applyTheme(); render(); toast('Datos borrados'); }),
  installHelp: () => openSheet(`<div class="sheet-head"><span></span><h2>Instalar</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    ${group(['Abre esta página en <b>Safari</b>.', 'Toca el botón <b>Compartir</b> (cuadrado con flecha).', 'Elige <b>Agregar a inicio</b> y toca <b>Agregar</b>.', 'Abre siempre la app desde el ícono: funciona a pantalla completa, sin internet, y tus datos no caducan.'].map((t, i) => `<div class="row tip"><span class="num">${i + 1}</span><span class="rt"><span class="rtt">${t}</span></span></div>`))}
    <p class="gf">Safari y la app instalada guardan datos por separado. Si ya usaste la versión de Safari, exporta un respaldo allí e impórtalo en la app instalada.</p></div>`),
  // reproductor
  pToggle: () => P.toggle(), pNext: () => P.next(), pPrev: () => P.prev(), pDone: () => P.next(true), pAdd: () => P.addTime(15),
  pDuoDone: el => P.duoDone(el.dataset.w),
  pClose: () => P.askClose(), pSave: () => P.save(),
  pAnimToggle: () => { set().animate = !set().animate; store.save(); P.renderStep(); },
  pSettings: () => P.openSettings(),
  pAdj: el => P.adjPick(el.dataset.k), pAdjUndo: () => P.adjUndoDo(),
  teInfo: () => openSheet(`<div class="sheet-head"><span></span><h2>Efecto del entrenamiento</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
    ${group(['<b>Fuerza</b> mide el trabajo de resistencia: tiempo bajo carga, intensidad de cada ejercicio y cuánto descansaste. Si terminaste las series con menos repeticiones que el objetivo, suma un poco.', '<b>Cardio</b> mide el trabajo continuo de intensidad moderada o más: minutos activos, intensidad y descansos cortos. Una salida en bici o caminata cuenta sobre todo aquí.', 'Va de 0 a 5: <b>Ligero</b> (0–0,9) · <b>Recuperación</b> (1–1,9) · <b>Mantiene</b> (2–2,9) · <b>Mejora</b> (3–3,9) · <b>Mejora mucho</b> (4–4,9) · <b>Exigente</b> (5). «¿Cómo se sintió?» lo ajusta hasta un 15 %.'].map(t => `<div class="row tip"><span class="rt"><span class="rtt">${t}</span></span></div>`))}
    <p class="gf">Es una estimación relativa a partir de los datos del ejercicio, sin pulso: sirve para comparar tus sesiones entre sí, no como medida fisiológica. En «Esta semana», la sesión más exigente cuenta completa y las demás suman un 15 % de su valor.</p></div>`),
  pEffort: el => P.setEffort(+el.dataset.v),
  pEffortOpen: () => P.setEffort(null),
  pNov: el => P.novPick(el.dataset.k),
  pToPoster: () => P.renderPoster(), pToFeedback: () => P.renderDone(),
  pSelfie: () => P.selfie(),
  pPhoto: () => {
    const show = () => showCard(P.entryId, () => P.cardInfo(), () => { P.photo = false; P.paintPhoto(); });
    if (P.photo) show(); else pickPhoto(P.entryId, () => { P.photo = true; P.paintPhoto(); show(); });
  },
  pReps: el => P.repsAdj(+el.dataset.d), pRepsOk: () => P.hideReps(),
};

function healthSheetHTML() {
  const st = set(), pid = ui.healthPid || S().activeProfile, pr = store.profile(pid), li = (n, t) => `<div class="row tip"><span class="num">${n}</span><span class="rt"><span class="rtt">${t}</span></span></div>`;
  const head = `<div class="sheet-head"><span></span><h2>Apple Salud</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div>`;
  if (!st.healthShortcut) {
    return `${head}<div class="sheet-body">
      ${group([li(1, 'Trae tu <b>peso y estatura</b> desde Salud a esta app.'), li(2, 'Guarda tus <b>entrenamientos terminados</b> en Salud.'), li(3, `Funciona con un <b>Atajo de Apple</b> (${esc(HEALTH.shortcutName)}) que instalas una sola vez. La app no se conecta a Salud ni a ningún servidor.`)])}
      <button class="btn primary big cta" data-a="healthInstall" ${hasInstallURL() ? '' : 'disabled'}>${I.download}Instalar atajo</button>
      ${hasInstallURL() ? '' : '<p class="gf center">El enlace del atajo todavía no está configurado (project/SHORTCUT.md).</p>'}
      <button class="btn tinted big" data-a="healthInstalled">Ya lo instalé</button>
      <p class="gf">La primera vez, iOS pide permisos para Calendario y Salud.</p></div>`;
  }
  return `${head}<div class="sheet-body">
    ${group([row({ title: 'Importar peso y estatura', sub: `Para ${esc(pr.name)}`, a: 'healthImport', data: `data-id="${pid}"`, chev: true }), row({ title: 'Pegar datos del atajo', sub: 'Si volvió a Safari en vez de la app', a: 'healthPaste', data: `data-id="${pid}"`, chev: true })], { footer: 'El Atajo vuelve a la app con tus datos. Si usas la app instalada, iOS puede abrir Safari: entonces copia los datos y usa «Pegar datos del atajo».' })}
    ${group([row({ title: 'Guardar entrenamientos en Salud', sub: 'Botón «Guardar en Salud» al terminar', right: toggle('set:healthLog', st.healthLog) })])}
    ${group([row({ title: '<span class="danger">Ya no uso el atajo</span>', a: 'healthUninstall' })])}</div>`;
}

function newPlanHTML() {
  return `<div class="sheet-head"><button class="navbtn" data-a="closeSheet">Cancelar</button><h2>Nuevo plan</h2><span></span></div>
    <div class="sheet-body new-plan"><input id="npName" class="field" placeholder="Nombre del plan" value="${esc((ui.np && ui.np.name) || '')}" maxlength="40" autocomplete="off" aria-label="Nombre del plan" enterkeyhint="next">
    ${seg('npMode', '', [['solo', 'Individual'], ['duo', 'En pareja']], ui.np.mode)}
    <p class="gf">${ui.np.mode === 'duo' ? 'Dos personas entrenan al mismo tiempo, cada una con su ejercicio.' : 'Empieza con un circuito de 3 rondas; luego eliges los movimientos.'}</p>
    <button class="btn primary big cta" data-a="npGo">Elegir movimientos</button></div>`;
}
// nombre → movimientos → listo: crea el plan con un bloque por defecto (circuito de 3 rondas, 45 s) y abre el selector
function createPlan(mode, name) {
  const p = { id: uid(), name, subtitle: '', frequency: '', mode, starred: true, sections: [{ id: uid(), name: 'Bloque 1', kind: 'circuit', rounds: 3, rest: 45, items: [] }] };
  if (mode === 'duo') p.people = defaultPeople();
  S().plans.push(p); S().starOrder.push(p.id); store.save(); ui.editing[p.id] = true;
  closeSheet();
  nav.tab = 'train'; push('plan', { id: p.id });
  setTimeout(() => A.addMoves({ dataset: { p: p.id, s: '0' } }), 320);
}
function refreshItem(el) { refreshSheet(itemSheetHTML(el.dataset.p, +el.dataset.s, +el.dataset.i, el.dataset.side || 'a')); }
// tras cambiar un ajuste: guarda, aplica y refresca la vista visible (o los ajustes rápidos del reproductor)
function afterSetting() {
  store.save(); configureAudio(set()); applyTheme();
  if (P.steps && sheetOpen('qs')) { P.settingsDirty = true; refreshSheet(P.settingsHTML()); }
  else render();
}

// inputs
const INPUT = {
  search: el => { ui.q = el.value; $('#catList').innerHTML = catalogList(); },
  rbsearch: el => { ui.rbq[el.dataset.id] = el.value; const p = packNow(), b = p && p.books.find(x => x.id === el.dataset.id), l = $('#rbList'); if (b && l) l.innerHTML = bookList(b, el.value.trim()); },
  rsearch: el => { ui.rq = el.value; const l = $('#recList'); if (l) l.innerHTML = recipesList(); },
  pickerSearch: el => { picker.q = el.value; $('#pickList').innerHTML = pickerList(); },
  profName: el => { profOf(el.dataset.id).name = el.value.trim() || 'Perfil'; store.save(); },
  profNum: el => { const pr = profOf(el.dataset.id), v = parseFloat(el.value); if (v > 0) pr[el.dataset.k] = el.dataset.k === 'birthYear' ? Math.round(v) : v; else delete pr[el.dataset.k]; store.save(); },
  actDraft: el => { ui.act[el.dataset.k] = el.value; if (ui.act.err) { ui.act.err = ''; const e = $('#sheet-layer .gf.err'); if (e) e.remove(); } const t = $('#actKcal'); if (t) t.textContent = actKcalText(ui.act); },
  musicDraft: el => { if (!ui.music) return; ui.music[el.dataset.k] = el.value; if (ui.music.err) { ui.music.err = ''; const e = $('#sheet-layer .gf.err'); if (e) e.remove(); } },
  bodyDraft: el => { ui.bodyDraft[el.dataset.k] = el.value; if (ui.bodyDraft.err) { ui.bodyDraft.err = ''; const e = $('#sheet-layer .gf.err'); if (e) e.remove(); } },
  profWeight: el => { // agrega el peso con la fecha de hoy (reemplaza el de hoy si ya existía)
    const pr = profOf(el.dataset.id), v = Math.round(parseFloat(el.value) * 10) / 10, d = todayISO();
    pr.weights = pr.weights.filter(w => w.date !== d);
    if (v > 0) pr.weights.push({ date: d, kg: v }); pr.weights.sort((a, b) => a.date < b.date ? -1 : 1); store.save();
  },  remTime: el => { const pr = store.active, r = remOf(pr); if (/^\d{2}:\d{2}$/.test(el.value)) { r.time = el.value; pr.reminders = cleanReminder(r); store.save(); const f = $('.screen .gf'); if (f) f.textContent = r.on && r.days.length ? `«${remTitle()}» · ${daysText(r.days)} a las ${r.time}.` : f.textContent; } },
  planName: el => { const p = store.plan(el.dataset.p), v = el.value.trim(); if (p && v) { p.name = v; store.save(); } },
  planSub: el => { const p = store.plan(el.dataset.p); if (p) { p.subtitle = el.value.trim(); store.save(); } },
  secName: el => { store.plan(el.dataset.p).sections[+el.dataset.s].name = el.value; store.save(); },
};

// gestos que siguen al dedo (deslizar para volver, arrastrar hojas para cerrarlas)
edgeBack({
  root: $('#screens'),
  canBack: () => nav.stacks[nav.tab].length > 1 && !$('#sheet-layer.on') && !P.steps,
  under: () => (snaps[nav.tab] || [])[nav.stacks[nav.tab].length - 2] || null,
  commit: () => { stopAnim(); nav.stacks[nav.tab].pop(); render('swipe'); },
});
sheetDrag({ layer: $('#sheet-layer'), close: () => closeSheet() });
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  const f = A[el.dataset.a]; if (f) { e.preventDefault(); f(el, e); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#food-pop.show')) fpClose(); });
document.addEventListener('input', e => {
  const el = e.target; const k = el.dataset.in; if (!k) return;
  if (k.startsWith('set:') && el.type === 'range') { set()[k.slice(4)] = +el.value; store.save(); configureAudio(set()); return; }
  if (INPUT[k] && el.type !== 'checkbox') INPUT[k](el);
});
document.addEventListener('change', e => {
  const el = e.target; const k = el.dataset.in;
  if (k === 'recipeFile') { importRecipes(el.files && el.files[0]); el.value = ''; return; }
  if (!k || el.type !== 'checkbox') return;
  if (k === 'food:noGluten') { foodOf(store.profile(el.dataset.id)).noGluten = el.checked; store.save(); if ($('#sheet-layer.show .sheet.fd-layer')) refreshSheet(fsHTML()); return; }
  if (k.startsWith('set:')) { set()[k.slice(4)] = el.checked; if (k === 'set:voice' && el.checked) unlockAudio(); afterSetting(); return; }
  if (k === 'prof:active') { if (el.checked) S().activeProfile = el.dataset.id; store.save(); applyTheme(); refreshSheet(profileSheetHTML(el.dataset.id)); return; }
  if (k === 'rem:on') { const pr = store.active, r = remOf(pr); r.on = el.checked; pr.reminders = r; store.save(); render(); return; }
  if (k.startsWith('dose:')) { const h = holderOf(el); h.dose = clone(doseOf(h)); h.dose[k.slice(5)] = el.checked; store.save(); refreshItem(el); }
});

// Tema visual (rosa | estandar) y modo (light | dark). 'auto' de tema: rosa si el perfil activo es mujer, estándar si es hombre.
const THEME_BG = { rosa: { light: '#FAF5F6', dark: '#140E12' }, estandar: { light: '#F3F4F8', dark: '#0E0F14' } };
const resolveTheme = () => { const t = set().theme; return t === 'rosa' || t === 'estandar' ? t : (store.active.gender === 'm' ? 'estandar' : 'rosa'); };
const resolveMode = () => { const m = set().appearance; return m === 'dark' || m === 'light' ? m : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); };
function applyTheme() {
  const th = resolveTheme(), mode = resolveMode(), root = document.documentElement;
  if (root.dataset.theme !== th) root.dataset.theme = th;
  if (root.dataset.mode !== mode) root.dataset.mode = mode;
  const meta = $('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', document.body.classList.contains('playing') ? '#0E0A0D' : THEME_BG[th][mode]);
}

// ───────────────────────── REPRODUCTOR
const P = {
  steps: null, i: 0, endsAt: 0, remain: 0, paused: false, stepStart: 0, sessionStart: 0, active: 0, worked: 0, lastBeep: null, timer: null, stops: [], mood: null, plan: null, wake: null, doneSections: new Set(), onlySection: null, duoMarks: {}, log: {}, result: null, adj: {}, analysis: null, sugg: null, reps: {}, pend: null, effort: null, entryId: null, photo: false,

  start(plan, onlySection, nov = null) {
    this.plan = plan; this.nov = nov; this.novKept = null; this.xpPrev = null; this.screen = null; this.onlySection = onlySection; this.steps = buildSteps(plan, set(), onlySection);
    this.totalWork = this.steps.filter(s => s.type === 'work').length;
    this.i = 0; this.worked = 0; this.mood = null; this.paused = false; this.active = 0; this.doneSections = new Set();
    this.sessionStart = Date.now(); this.lastTick = Date.now(); this.log = {}; this.result = null; this.adj = {}; this.analysis = null; this.sugg = null; this.adjUndo = null;
    this.reps = {}; this.pend = null; clearTimeout(this._rt); this.effort = null; this.entryId = uid(); this.photo = false;
    $('#player').classList.add('on'); document.body.classList.add('playing'); applyTheme();
    this.enter(0);
    clearInterval(this.timer); this.timer = setInterval(() => this.update(), 100);
    this.requestWake();
  },
  get step() { return this.steps[this.i]; },
  isNov(s) { return !!(this.nov && s && s.type === 'work' && s.sectionIdx === this.nov.sec && s.itemIdx === this.nov.idx); },
  // ¿alcanzó a hacer al menos una serie de la novedad?
  novTried() { return !!(this.nov && this.steps && this.steps.some(s => this.isNov(s) && s._done)); },
  get duo() { return isDuo(this.plan); },
  enter(i, silent = false) {
    this.i = i; const s = this.step; this.stepStart = Date.now(); this.lastBeep = null; this.duoMarks = {};
    if (s.secs != null) { this.remain = s.secs; this.endsAt = Date.now() + s.secs * 1000; }
    if (s.type === 'done') { this.finish(); return; }
    if (!silent) {
      const pp = people(this.plan);
      if (s.type === 'work') {
        sfx.go();
        if (s.duo) say(s.a.move.id === s.b.move.id ? s.a.move.name : `${pp[0].name}: ${s.a.move.name}. ${pp[1].name}: ${s.b.move.name}`);
        else say(s.title + (unitText(s) ? '. ' + unitText(s) : '') + (s.reps && !unitText(s) ? '. ' + s.reps.replace('–', ' a ') : ''));
      } else if (s.type === 'rest') { sfx.rest(); say(s.betweenSections ? `Descanso. Luego, ${s.section.name}` : 'Descanso'); }
      else if (s.type === 'transition' || s.type === 'ready') { const n = s.type === 'ready' ? s.nextWork : s; if (n && n.move) say(`A continuación: ${n.move.name}`); }
      else if (s.type === 'switch') { sfx.side(); say(s.title); }
    }
    this.renderStep(true);
  },
  // tiempo REAL de cada paso (sin pausas), por `key`: base de las calorías (ver summarize)
  credit(s, secs) {
    if (!s || !(secs > 0) || s.type === 'done') return;
    const e = this.log[s.key] || (this.log[s.key] = { kind: s.type === 'work' ? 'work' : 'rest', secs: 0, who: s.type !== 'work' ? [] : s.duo ? [s.a.move.id, s.b.move.id] : [s.move.id] });
    e.secs += secs;
  },
  update() {
    const now = Date.now();
    // al llegar a «Listo» el tiempo se congela: abrir la cámara o volver a la app no suma minutos
    if (this.step && this.step.type === 'done') { this.lastTick = now; return; }
    const dt = this.paused ? 0 : (now - this.lastTick) / 1000;
    this.active += dt;
    this.lastTick = now;
    const s = this.step; if (!s || s.type === 'done' || this.paused) return;
    if (s.secs != null) {
      let rem = (this.endsAt - now) / 1000, guard = 0;
      this.credit(s, rem > 0 ? dt : Math.max(0, dt + rem)); // si ya venció, solo cuenta hasta el vencimiento
      // si la pantalla estuvo bloqueada, avanza en silencio los pasos vencidos
      while (rem <= 0 && guard++ < 50) {
        const over = -rem;
        this.adjMark(this.step, false);
        const quiet = over > 1.5;
        this.markWorked(this.step, !quiet);
        if (this.i + 1 >= this.steps.length) return;
        this.enter(this.i + 1, quiet);
        const n = this.step; if (n.type === 'done') return;
        this.credit(n, n.secs != null ? Math.min(n.secs, over) : over);
        if (n.secs == null) return;
        if (quiet) { this.endsAt = now - over * 1000 + n.secs * 1000; rem = (this.endsAt - now) / 1000; } else return;
      }
      this.remain = rem;
      const sec = Math.ceil(rem), bl = set().beepLast;
      if (bl > 0 && sec <= bl && sec >= 1 && this.lastBeep !== sec) { this.lastBeep = sec; sfx.tick(sec === 1); }
    } else this.credit(s, dt);
    this.paint();
  },
  markWorked(s, show = true) { if (s && s.type === 'work' && !s._done) { s._done = true; this.worked++; this.doneSections.add(s.section.name); this.repsEnd(s, show); } },
  next(done = false) {
    const s = this.step, finished = s.type === 'work' && (done || (s.secs != null && this.remain <= 1));
    this.adjMark(s, !finished);
    if (finished) this.markWorked(s);
    if (this.i + 1 < this.steps.length) { sfx.tap(); this.paused = false; this.enter(this.i + 1); }
  },
  // ── repeticiones reales (v1.18): al terminar una serie de repeticiones se anota el objetivo (máx. de la dosis) y, ~4 s, una tira discreta
  // permite corregirlo con −2 −1 +1 +2. La opción neutra (✓, grande) es la predeterminada: no hacer nada, o tocar ✓ o «siguiente», deja el objetivo.
  repsStep: s => !!s && s.type === 'work' && !s.duo && s.dose && s.dose.type === 'reps' && s.repsMax > 0,
  repsEnd(s, show) {
    if (!this.repsStep(s)) return;
    this.reps[s.key] = s.repsMax;
    if (show) { this.pend = { key: s.key, name: s.move.name, until: Date.now() + REPS_STRIP_MS }; this.armReps(); } else this.hideReps();
  },
  armReps() { clearTimeout(this._rt); this._rt = setTimeout(() => this.hideReps(), Math.max(200, this.pend ? this.pend.until - Date.now() : 0)); },
  hideReps() { clearTimeout(this._rt); this.pend = null; const e = $('#pReps'); if (e) e.remove(); },
  mountReps() {
    const old = $('#pReps'); if (old) old.remove();
    const g = this.pend; if (!g || Date.now() >= g.until || !this.steps || this.step.type === 'done') return;
    const n = this.reps[g.key], b = (d, cls = '') => `<button class="${cls}" data-a="pReps" data-d="${d}" aria-label="${d > 0 ? 'más' : 'menos'} ${Math.abs(d)}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`;
    $('#player').insertAdjacentHTML('beforeend', `<div class="p-rstrip" id="pReps" role="group" aria-label="Repeticiones que hiciste"><small>Hiciste · ${esc(g.name)}</small><div>${b(-2)}${b(-1)}<button class="ok" data-a="pRepsOk" aria-label="Hecho: ${n} repeticiones">${I.check}<b id="pRepsN">${n}</b></button>${b(1)}${b(2)}</div><i style="animation-duration:${Math.max(300, g.until - Date.now())}ms"></i></div>`);
  },
  repsAdj(d) {
    const g = this.pend; if (!g) return;
    this.reps[g.key] = clamp((this.reps[g.key] ?? 0) + d, 0, 99); g.until = Date.now() + REPS_STRIP_MS - 500; this.armReps(); sfx.tap();
    this.mountReps();
  },
  duoDone(w) { this.duoMarks[w] = !this.duoMarks[w]; sfx.tap(); if (this.duoMarks.a && this.duoMarks.b) this.next(true); else this.renderControls(); },
  prev() {
    const elapsed = (Date.now() - this.stepStart) / 1000;
    if (elapsed > 3 || this.i === 0) { this.enter(this.i); return; }
    let j = this.i - 1; while (j > 0 && this.steps[j].type !== 'work') j--;
    this.enter(Math.max(0, j));
  },
  toggle() {
    if (this.paused) { this.paused = false; if (this.step.secs != null) this.endsAt = Date.now() + this.remain * 1000; this.stepStart = Date.now() - 4000; }
    else this.paused = true;
    sfx.tap(); this.renderControls(); this.paint();
  },
  addTime(n) { if (this.step.secs != null) { this.endsAt += n * 1000; this.remain += n; this.paint(); } },
  async requestWake() { if (!set().wakeLock || !('wakeLock' in navigator)) return; try { this.wake = await navigator.wakeLock.request('screen'); } catch (e) { /* no soportado */ } },
  releaseWake() { try { this.wake && this.wake.release(); } catch (e) { } this.wake = null; },
  stopFrames() { this.stops.forEach(f => f()); this.stops = []; },

  // ── ajustes rápidos durante el entrenamiento: se aplican al resto de la sesión
  settingsHTML() {
    const st = set();
    return `<div class="sheet-head"><span></span><h2>Ajustes</h2><button class="navbtn strong" data-a="closeSheet">Listo</button></div><div class="sheet-body">
      ${timesGroup(st)}
      ${group([row({ title: 'Repeticiones', right: seg('setSeg', 'data-k="repsMode"', [['manual', 'Manual'], ['auto', 'Con tiempo']], st.repsMode) }), row({ title: 'Segundos por repetición', right: stepper('setStep', 'data-k="secsPerRep" data-min="1" data-max="8" data-st="1"', `${st.secsPerRep} s`) }), ...(this.duo ? [row({ title: 'Ritmo en pareja', right: seg('setSeg', 'data-k="duoGovern"', [['time', 'Tiempo'], ['reps', 'Reps']], st.duoGovern) })] : [])])}
      ${soundGroup(st)}</div>`;
  },
  openSettings() {
    this.wasRunning = !this.paused; if (this.wasRunning) this.toggle();
    this.settingsDirty = false;
    openSheet(this.settingsHTML(), { cls: 'qs', onClose: () => { if (this.settingsDirty) this.rebuild(); if (this.wasRunning && this.paused) this.toggle(); } });
  },
  rebuild() {
    if (!this.steps) return;
    const cur = this.step, done = new Set(this.steps.filter(s => s._done).map(s => s.key));
    const ns = buildSteps(this.plan, set(), this.onlySection);
    ns.forEach(s => { if (done.has(s.key)) s._done = true; });
    let j = ns.findIndex(s => s.key === cur.key);
    if (j < 0) { const ahead = this.steps.slice(this.i).map(s => s.key); j = ns.findIndex(s => ahead.includes(s.key)); if (j < 0) j = ns.length - 1; }
    this.steps = ns; this.totalWork = ns.filter(s => s.type === 'work').length;
    if (ns[j].key === cur.key && cur.secs != null && ns[j].secs != null) {
      this.i = j; this.remain = Math.min(this.remain, ns[j].secs); this.endsAt = Date.now() + this.remain * 1000; this.renderStep();
    } else this.enter(j, true);
    toast('Ajustes aplicados');
  },

  // ── pintado
  renderStep(enter = false) {
    const s = this.step, st = set(), el = $('#player'), pp = people(this.plan);
    this.stopFrames();
    const sec = s.section || (s.nextWork && s.nextWork.section), segs = this.segs();
    const duoProg = s.type === 'work' && s.duo ? ` · ${s.rounds > 1 ? `ronda ${s.round}/${s.rounds} · ` : ''}${s.itemIdx + 1}/${s.items}` : '';
    const roundTxt = s.type === 'rest' && !s.betweenSections && s.rounds > 1 ? `<small>Ronda ${s.nextRound}/${s.rounds}</small>` : '';
    const isWork = s.type === 'work';
    let center = '', layout = '';
    if (isWork && s.duo) {
      layout = 'duo-layout';
      const who = (u, k) => `<div class="duo-cap"><span class="who">${esc(pp[k].name)}</span><b>${esc(u.move.name)}</b><em>${esc(u.secs != null || u.reps == null ? unitText(u) : u.reps + (unitText(u) ? ' · ' + unitText(u) : ''))}</em></div>`;
      const meter = s.secs != null ? `<div class="p-ring sm">${bigRing()}<div class="p-time" id="pTime">${clock(Math.ceil(this.remain))}</div></div>` : `<div class="duo-reps"><em id="pTime">${clock(0)}</em></div>`;
      center = `<div class="duo-wrap"><div class="duo-p">${mediaHTML(s.a.move, s.a.pos ?? 0, { id: 'pmA' })}${who(s.a, 0)}</div>
        <div class="duo-mid">${meter}<div class="p-ctl" id="pCtl"></div></div>
        <div class="duo-p">${who(s.b, 1)}${mediaHTML(s.b.move, s.b.pos ?? 0, { id: 'pmB' })}</div></div>`;
    } else if (isWork) {
      const m = s.move;
      center = `${mediaHTML(m, s.pos ?? 0, { id: 'pm0', extra: s.pos == null && m.positions.length > 1 ? `<button class="p-animbtn" data-a="pAnimToggle" aria-label="Animación">${st.animate ? I.pause : I.play}</button>` : '' })}
        <div class="p-title"><h2>${esc(m.name)}${this.isNov(s) ? '<span class="nov-badge">Nuevo</span>' : ''}</h2><p>${s.sideName ? `<span class="side-chip ${s.side === 1 ? 'r' : 'l'}">${esc(s.sideName)}</span>` : ''}${esc([s.sub, ...(s.dose && s.dose.note && s.dose.note !== s.sub ? [s.dose.note] : [])].filter(Boolean).join(' · '))}</p></div>
        <div class="p-meter">${s.secs != null ? `<div class="p-ring has-prog">${bigRing()}<div class="p-time" id="pTime">${clock(Math.ceil(this.remain))}</div>${progHTML(s)}</div>` : `<div class="p-reps"><b>${esc(s.reps.split(' ')[0])}</b><span>${esc(s.reps.split(' ').slice(1).join(' '))}</span><em id="pTime">${clock(0)}</em>${progHTML(s)}</div>`}
          <p class="p-cue">${I.check}${esc(m.cue)}</p>${m.setup ? `<p class="p-setup">${esc(m.setup)}</p>` : ''}</div>`;
    } else {
      const n = s.nextWork;
      const nextCard = (mv, u, k, cap) => `<div class="p-next"><span class="p-next-img ${u.mirror ? 'flip' : ''}"><img src="${imgOf(mv, keyIdx(mv)[0], k == null ? undefined : pp[k].model)}" alt=""></span><span><small>${k == null ? cap : esc(pp[k].name)}</small><b>${esc(mv.name)}</b><em>${esc(u.secs != null && u.reps == null ? fmtSecs(u.secs) : (u.reps || ''))}${unitText(u) ? ' · ' + esc(unitText(u)) : ''}</em></span></div>`;
      const nexts = cap => !n ? '' : n.duo ? nextCard(n.a.move, n.a, 0, cap) + nextCard(n.b.move, n.b, 1, cap) : nextCard(n.move, n, null, cap);
      if (s.type === 'ready') {
        // cuenta regresiva: cifra grande que «salta» cada segundo
        center = `<div class="p-ready"><span class="kick">Prepárate</span><div class="p-ring ready">${bigRing()}<div class="p-time" id="pTime">${Math.max(1, Math.ceil(this.remain))}</div></div></div><div class="p-nexts">${nexts('Empiezas con')}</div>`;
      } else {
        const label = s.type === 'rest' ? 'Descanso' : s.type === 'switch' ? s.title : 'Siguiente';
        center = `<div class="p-restlabel">${s.type === 'switch' ? `<span class="p-switchicon">${I.sides}</span>` : ''}${label}${s.sub ? `<small>${esc(s.sub)}</small>` : ''}${roundTxt}</div>
          <div class="p-ring rest">${bigRing()}<div class="p-time" id="pTime">${clock(Math.ceil(this.remain))}</div></div>
          ${s.type === 'rest' ? `<div class="p-restbtns"><button class="btn tinted dark" data-a="pAdd">+15 s</button><button class="btn tinted dark" data-a="pNext">Saltar</button></div>` : ''}
          <div class="p-nexts">${nexts('A continuación')}</div>`;
      }
    }
    el.className = `on t-${s.type} ${layout}`;
    el.innerHTML = `<div class="p-top"><button class="p-x" data-a="pClose" aria-label="Terminar">${I.x}</button><div class="p-info"><b>${esc(this.plan.name)}</b></div><button class="p-x" data-a="pSettings" aria-label="Ajustes">${I.gear}</button></div>
      <div class="p-prog-top"><p class="p-blk">${esc(sec ? sec.name : '')}${duoProg}</p><div class="p-segs" role="progressbar" aria-label="Progreso por bloques" aria-valuemin="0" aria-valuemax="100">${segs.map(g => `<i style="flex-grow:${Math.max(g.total, 20)}"><b></b></i>`).join('')}</div></div>
      <div class="p-center ${enter ? 'enter' : ''}">${center}</div>
      ${layout ? '' : '<div class="p-ctl" id="pCtl"></div>'}<div class="p-paused" aria-hidden="true">${I.pause}<span>En pausa</span></div>`;
    this.segEls = [...el.querySelectorAll('.p-segs b')];
    this.renderControls(); this.paint();
    if (isWork) {
      const go = (m, pos, id, model, mirror) => this.stops.push(mountRig($('#' + id), m, { model, mirror, fixed: pos ?? (st.animate ? null : 0), isPaused: () => this.paused }));
      if (s.duo) { go(s.a.move, s.a.pos, 'pmA', pp[0].model, s.a.mirror); go(s.b.move, s.b.pos, 'pmB', pp[1].model, s.b.mirror); } else go(s.move, s.pos, 'pm0', undefined, s.mirror);
    }
    this.mountReps();
  },
  renderControls() {
    const s = this.step, c = $('#pCtl'); if (!c) return;
    const manual = s.type === 'work' && s.secs == null;
    const pp = people(this.plan);
    let main;
    if (manual && s.duo) main = `<span class="duo-done">${['a', 'b'].map((w, k) => `<button class="p-main done sm ${this.duoMarks[w] ? 'on' : ''}" data-a="pDuoDone" data-w="${w}">${I.check}<span>${esc(pp[k].name)}</span></button>`).join('')}</span>`;
    else if (manual) main = `<button class="p-main done" data-a="pDone">${I.check}<span>Hecho</span></button>`;
    else main = `<button class="p-main" data-a="pToggle" aria-label="${this.paused ? 'Continuar' : 'Pausar'}">${this.paused ? I.play : I.pause}</button>`;
    c.innerHTML = `<button class="p-sbtn" data-a="pPrev" aria-label="Anterior">${I.prev}</button>${main}<button class="p-sbtn" data-a="pNext" aria-label="Saltar">${I.next}</button>`;
    $('#player').classList.toggle('paused', this.paused);
  },
  paint() {
    const s = this.step; this.paintSegs(); const t = $('#pTime'); if (!t) return;
    if (s.secs != null) {
      const rem = Math.max(0, this.remain);
      if (s.type === 'ready') { // cifra entera; se reinicia la animación en cada número
        const n = Math.max(1, Math.ceil(rem));
        if (t._n !== n) { t._n = n; t.textContent = n; t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); }
      } else t.textContent = clock(Math.ceil(rem));
      const fg = $('#player .p-ring .ring-fg'); if (fg) { const c = +fg.dataset.c; fg.style.strokeDashoffset = (c * (1 - rem / s.secs)).toFixed(1); }
      t.classList.toggle('warn', s.type !== 'ready' && Math.ceil(rem) <= set().beepLast && rem > 0);
    } else t.textContent = clock((Date.now() - this.stepStart) / 1000);
  },
  // progreso por bloque: cada segmento se llena según el tiempo (estimado en repeticiones manuales) de sus pasos
  segs() {
    if (this._segs && this._segsFor === this.steps) return this._segs;
    const segs = [], by = new Map(), w = s => s.secs != null ? s.secs : (s.type === 'work' ? set().repSecondsEstimate : 0);
    this.steps.forEach((s, i) => {
      if (s.sectionIdx == null || s.betweenSections) return;
      let g = by.get(s.sectionIdx); if (!g) { g = { idx: s.sectionIdx, first: i, last: i, total: 0 }; by.set(s.sectionIdx, g); segs.push(g); }
      s._before = g.total; s._w = w(s); g.total += s._w; g.last = i;
    });
    this._segsFor = this.steps; return this._segs = segs;
  },
  paintSegs() {
    const segs = this.segs(), s = this.step, els = this.segEls || [];
    const frac = s && s.secs ? Math.min(1, Math.max(0, 1 - this.remain / s.secs)) : 0;
    let all = 0;
    segs.forEach((g, k) => {
      const f = this.i > g.last ? 1 : this.i < g.first ? 0 : g.total ? Math.min(1, ((s._before || 0) + (s._w || 0) * frac) / g.total) : 0;
      all += f;
      const w = (f * 100).toFixed(1) + '%', b = els[k]; if (b && b._w !== w) { b.style.width = w; b._w = w; }
      const i = b && b.parentElement; if (i) i.classList.toggle('cur', this.i >= g.first && this.i <= g.last);
    });
    const bar = $('#player .p-segs'); if (bar) bar.setAttribute('aria-valuenow', Math.round(all / (segs.length || 1) * 100));
  },


  // ── ajuste al terminar (v1.16): qué ejercicios se saltaron o costaron, y una sola sugerencia
  // por cada paso de trabajo: ¿se saltó antes de terminar?, tiempo real hasta «Hecho» (solo repeticiones manuales) frente al esperado (reps máx × segundos por repetición)
  adjMark(s, skipped) {
    if (!s || s.type !== 'work' || s.duo) return;
    const e = this.log[s.key];
    this.adj[s.key] = { sk: !!skipped, t: e ? e.secs : 0, exp: s.secs == null && s.repsMax ? s.repsMax * set().secsPerRep : 0 };
  },
  analyze() {
    if (this.duo) return { items: [], easy: {} };
    const by = new Map();
    this.steps.filter(s => s.type === 'work').forEach(s => {
      const k = `${s.sectionIdx}|${s.itemIdx}`, it = by.get(k) || { sec: s.sectionIdx, idx: s.itemIdx, move: s.move, rounds: new Map(), ratios: [], unknown: false, reps: [] };
      const a = this.adj[s.key], r = it.rounds.get(s.round) || { sk: false, slow: false, low: false };
      if (!a) it.unknown = true;
      else {
        if (a.sk) r.sk = true; if (a.exp) { it.ratios.push(a.t / a.exp); if (a.t > SLOW * a.exp) r.slow = true; }
        // repeticiones REALES (v1.18): menos que el mínimo de la dosis en alguna serie de la ronda → «costó»
        const n = this.reps[s.key]; if (!a.sk && n != null && s.dose && s.dose.type === 'reps') { it.reps.push(n); if (n < s.dose.min) r.low = true; }
      }
      it.rounds.set(s.round, r); by.set(k, it);
    });
    const items = [...by.values()].map(it => {
      const rs = [...it.rounds.values()];
      const d = doseOf(this.plan.sections[it.sec].items[it.idx]);
      return { ...it, skipped: rs.filter(r => r.sk).length, slow: rs.filter(r => r.slow).length, low: rs.filter(r => r.low).length, hitMax: d.type !== 'reps' || (it.reps.length > 0 && it.reps.every(n => n >= d.max)), mean: it.ratios.length ? it.ratios.reduce((a, b) => a + b, 0) / it.ratios.length : 1 };
    });
    const nv = this.nov, items2 = nv ? items.filter(it => !(it.sec === nv.sec && it.idx === nv.idx)) : items;
    items.length = 0; items.push(...items2);
    const easy = {};
    items.filter(it => !it.skipped && !it.slow && !it.unknown).forEach(it => { const d = doseOf(this.plan.sections[it.sec].items[it.idx]); easy[it.move.id] = d.type === 'reps' ? (it.hitMax ? d.max : Math.min(d.max, ...it.reps)) : 0; });
    return { items, easy };
  },
  suggest() {
    const plan = this.plan, A_ = this.analysis, dis = S().adjust.dismissed;
    if (this.duo || !A_) return null;
    const hard = A_.items.filter(it => it.skipped >= 1 || it.slow >= 2 || it.low >= 2).sort((a, b) => (b.skipped - a.skipped) || (b.slow - a.slow) || (b.low - a.low));
    if (hard.length) {   // un día difícil: nada de progresiones; solo se propone ajustar lo que costó (y no se repite si ya dijo «Dejar»)
      const it = hard.find(x => !dis[`hard|${plan.id}|${x.move.id}`]); if (!it) return null;
      const alt = easierAlt(plan, plan.sections[it.sec], it.move);
      return { kind: 'hard', sec: it.sec, idx: it.idx, move: it.move, alt, key: `hard|${plan.id}|${it.move.id}` };
    }
    if (this.effort >= 4) return null;   // si se sintió «duro» o «muy duro»: hoy no se propone subir nada
    const prev = profEntries(S().activeProfile).filter(h => h.type !== 'activity' && !h.partial && h.planId === plan.id && h.easy).sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    const kg = store.active.loads ? store.active.loads.dumbbellKg : 0;
    const ok = A_.items.filter(it => !it.unknown && !it.skipped && !it.slow && it.hitMax && !['movilidad', 'elongacion'].includes(groupOf(it.move)))
      .map(it => ({ it, item: plan.sections[it.sec].items[it.idx] })).map(x => ({ ...x, d: doseOf(x.item) })).filter(x => x.d.type === 'reps' || x.d.type === 'time');
    for (const x of ok) {   // mancuernas con repeticiones al máximo dos veces seguidas → una mancuerna más pesada
      const key = `heavy|${plan.id}|${x.it.move.id}|${kg}`;
      if (x.d.type === 'reps' && (x.it.move.equipment || []).includes('mancuernas') && x.d.max >= DB_CAP && prev && (prev.easy[x.it.move.id] || 0) >= DB_CAP && !dis[key]) return { kind: 'heavy', sec: x.it.sec, idx: x.it.idx, move: x.it.move, key };
    }
    const cand = [...ok.filter(x => x.d.type === 'reps' && x.d.max < REPS_TOP).sort((a, b) => a.it.mean - b.it.mean), ...ok.filter(x => x.d.type === 'time' && x.d.secs < TIME_TOP)];
    for (const x of cand) {
      const nd = clone(x.d);
      if (nd.type === 'reps') { nd.min += 2; nd.max += 2; } else nd.secs += 5;
      const key = `prog|${plan.id}|${x.it.move.id}|${doseText(nd)}`;
      if (dis[key]) continue;
      return { kind: 'prog', sec: x.it.sec, idx: x.it.idx, move: x.it.move, from: x.d, to: nd, key };
    }
    return null;
  },
  cardInfo() {
    const R = this.result || this.summarize(), pid = this.wpid, ms = this.msNow ? MILESTONE_BY_ID[this.msNow] : null;
    return posterData(pid, { planName: this.plan.name, date: new Date(this.sessionStart).toISOString(), secs: Math.round(this.active), kcal: R.kcal[pid], effect: this.effectNow(), streak: baselineStreak([...profEntries(pid), { date: new Date(this.sessionStart).toISOString() }], new Date(this.sessionStart)).n,
      effort: this.effort, moveSecs: R.moveSecs && R.moveSecs[pid], reps: R.reps && R.reps[pid], milestone: (x => x && x.L.n > x.L0.n ? `Nivel ${x.L.n} · ${x.L.name}` : ms ? ms.name : null)(this.duo ? null : this.xpInfo()) });
  },
  paintPhoto() { const b = $('#pPhotoBtn span'); if (b) b.textContent = this.photo ? 'Ver foto' : 'Foto'; },
  // barras del efecto del entrenamiento (Fuerza / Cardio, 0–5) para la pantalla final
  effectHTML() {
    const e = this.effectNow(), bar = (name, v) => `<div><span>${name}</span><i><b style="width:${(v / 5 * 100).toFixed(0)}%"></b></i><em><b>${fmt1(v)}</b> ${esc(effectLabel(v))}</em></div>`;
    return `<div class="p-te" role="group" aria-label="Efecto del entrenamiento, estimado">${bar('Fuerza', e.str)}${bar('Cardio', e.aer)}</div>`;
  },
  effortHTML() {
    const e = this.effort;
    if (e) return `<button class="p-eff ok" data-a="pEffortOpen" aria-label="Esfuerzo anotado: ${EFFORT_LABELS[e - 1]}. Toca para cambiarlo">${I.check}<span>${EFFORT_LABELS[e - 1]}</span></button>`;
    return `<div class="p-eff" role="group" aria-label="¿Cómo se sintió?"><span>¿Cómo se sintió?</span><div>${EFFORT_FACES.map((f, k) => `<button data-a="pEffort" data-v="${k + 1}" aria-label="${EFFORT_LABELS[k]}" title="${EFFORT_LABELS[k]}">${f}</button>`).join('')}</div></div>`;
  },
  // v: 1..5 (o null para volver a elegir). Actualiza en su sitio el efecto, la fila y la sugerencia, sin redibujar la pantalla.
  setEffort(v) {
    this.effort = v; if (v) sfx.tap();
    const q = $('#pEffort'); if (q) q.innerHTML = this.effortHTML();
    const t = $('#pEff'); if (t) t.innerHTML = this.effectHTML();
    this.paintXP();
    // «duro» o «muy duro»: hoy no se propone subir nada (si aún no se aplicó); al bajar vuelve a evaluarse
    if (!(this.sugg && this.sugg.done)) { this.sugg = this.suggest(); const b = $('#pAdjBox'); if (b) b.innerHTML = this.adjHTML(); const c = $('#player .p-center.done'); if (c) c.classList.toggle('has-adj', !!this.sugg); }
  },
  adjHTML() {
    const g = this.sugg; if (!g) return '';
    const n = esc(g.move.name), b = (k, l, cls = '') => `<button class="btn tinted dark ${cls}" data-a="pAdj" data-k="${k}">${esc(l)}</button>`;
    if (g.done) return `<div class="p-adj ok" id="pAdj" role="status"><p>${I.check}<span>${esc(g.done)}</span></p>${g.undo ? `<button class="btn plain dark small" data-a="pAdjUndo">Deshacer</button>` : ''}</div>`;
    let tx, btns;
    if (g.kind === 'hard') {
      tx = `«${n}» costó hoy. ¿Para la próxima?`;
      btns = (g.alt ? b('swap', `Cambiar por ${g.alt.name}`) : '') + b('drop', 'Quitar') + b('keep', 'Dejar', 'ghost');
    } else if (g.kind === 'prog') {
      tx = `Todo fluyó. Próxima vez: «${n}» ${doseNum(g.from)} → ${doseNum(g.to)}`;
      btns = b('apply', 'Aplicar') + b('later', 'Ahora no', 'ghost');
    } else {
      tx = `Prueba una mancuerna más pesada para «${n}».`;
      btns = b('ok', 'Entendido');
    }
    return `<div class="p-adj rise d3" id="pAdj"><small>Ajuste para la próxima</small><p>${tx}</p><div class="p-adj-btns">${btns}</div></div>`;
  },
  adjPick(k) {
    const g = this.sugg; if (!g || g.done) return;
    const base = store.plan(this.plan.id) || this.plan, sec = base.sections[g.sec], it = sec && sec.items[g.idx];
    const dis = () => { S().adjust.dismissed[g.key] = new Date().toISOString(); };
    let msg = null, undo = null;
    if (!it || it.move !== g.move.id) { g.done = 'Ese ejercicio ya cambió en el plan'; }
    else if (k === 'swap' && g.alt) {
      const before = clone(it); it.move = g.alt.id; it.dose = clone(MOVE_BY_ID[g.alt.id].dose);
      msg = `Listo: «${g.alt.name}» en lugar de «${g.move.name}»`; undo = () => { sec.items[g.idx] = before; };
    } else if (k === 'drop') {
      const before = sec.items.splice(g.idx, 1)[0]; msg = `Listo: quitamos «${g.move.name}» del plan`; undo = () => { sec.items.splice(g.idx, 0, before); };
    } else if (k === 'apply') {
      const before = clone(it.dose || null); it.dose = clone(g.to); msg = `Listo: «${g.move.name}» ${doseNum(g.to)}`; undo = () => { if (before) it.dose = before; else delete it.dose; };
    } else { dis(); msg = k === 'ok' ? 'Anotado' : 'Sin cambios en el plan'; }
    if (msg) { g.done = msg; g.undo = undo; }
    store.save(); warmFrames();
    const c = $('#pAdj'); if (c) c.outerHTML = this.adjHTML();
    toast(msg ? (k === 'swap' || k === 'drop' || k === 'apply' ? 'Plan actualizado' : msg) : g.done, 1600);
  },
  adjUndoDo() {
    const g = this.sugg; if (!g || !g.undo) return;
    g.undo(); g.undo = null; g.done = 'Cambio deshecho'; store.save();
    const c = $('#pAdj'); if (c) c.outerHTML = this.adjHTML();
  },

  // ── final
  finish() {
    clearInterval(this.timer); this.stopFrames(); this.releaseWake();
    this.endAt = Date.now(); this.healthSent = false; this.hideReps();
    this.result = this.summarize(); this.msNow = undefined; this.wpid = null;
    this.analysis = this.analyze(); this.sugg = this.suggest();
    { const R = this.result, pid = R.pids.includes(S().activeProfile) ? S().activeProfile : R.pids[0]; this.wpid = pid; this.xpPrev = ledgerOf(pid).total; }
    sfx.done(); say('¡Entrenamiento completado! Muy bien.');
    this.renderDone();
  },
  // calorías y tiempos por movimiento de cada participante, a partir del tiempo real de cada paso (this.log)
  summarize() {
    const pids = this.duo ? people(this.plan).map(x => x.profile) : [S().activeProfile];
    const kcal = {}, moveSecs = {}, approx = [];
    pids.forEach((pid, k) => {
      const items = [], ms = {};
      Object.values(this.log).forEach(e => {
        const id = e.who[this.duo ? k : 0] || null;
        items.push({ secs: e.secs, kind: e.kind, moveId: id });
        if (e.kind === 'work' && id) ms[id] = (ms[id] || 0) + e.secs;
      });
      const r = sessionKcal(store.profile(pid), items, moveLookup, kcalOpts());
      kcal[pid] = r.kcal; if (r.estimated && !approx.includes(pid)) approx.push(pid);
      moveSecs[pid] = Object.fromEntries(Object.entries(ms).map(([id, v]) => [id, Math.round(v)]));
    });
    return { pids, kcal, approx, moveSecs, reps: this.repsLog() };
  },
  // repeticiones reales por movimiento, en orden de ejecución (una por ronda y lado): { perfil: { movimiento: [n, …] } } — solo planes individuales
  repsLog() {
    if (this.duo || !this.steps) return {};
    const out = {};
    this.steps.forEach(s => { const n = this.reps[s.key]; if (this.repsStep(s) && n != null) (out[s.move.id] || (out[s.move.id] = [])).push(n); });
    return Object.keys(out).length ? { [S().activeProfile]: out } : {};
  },
  // efecto del entrenamiento (estimación, effect.js) con lo registrado hasta ahora: repeticiones reales y esfuerzo
  effectNow() {
    const R = this.result || (this.result = this.summarize()), pid = R.pids.includes(S().activeProfile) ? S().activeProfile : R.pids[0];
    const by = new Map(this.steps.map(s => [s.key, s])), sets = Object.entries(this.reps).map(([k, n]) => { const s = by.get(k); return s && s.dose && s.dose.type === 'reps' ? { n, min: s.dose.min, max: s.dose.max } : null; }).filter(Boolean);
    const e = sessionEffect({ moveSecs: (R.moveSecs || {})[pid], secs: Math.round(this.active), sets, effort: this.effort }, moveLookup);
    return { str: e.str, aer: e.aer };
  },
  // la sesión como entrada de historial (sin guardar): para calcular el XP que suma antes de «Terminar»
  pendingEntry() {
    const R = this.result || this.summarize();
    return { id: this.entryId, date: new Date(this.sessionStart).toISOString(), planId: this.plan.id, secs: Math.round(this.active), profiles: R.pids, kcal: R.kcal, moveSecs: R.moveSecs, ...(this.effort ? { effort: this.effort } : {}), ...(this.novTried() ? { novelty: { from: this.nov.from, to: this.nov.to } } : {}), ...(this.photo ? { photo: true } : {}) };
  },
  xpInfo() {
    const pid = this.wpid, before = this.xpPrev != null ? this.xpPrev : (this.xpPrev = ledgerOf(pid).total), after = ledgerOf(pid, this.pendingEntry()).total;
    return { gain: after - before, L0: levelOf(before), L: levelOf(after) };
  },
  xpHTML() {
    const x = this.xpInfo(), up = x.L.n > x.L0.n;
    return `<div class="p-lvl ${up ? 'up' : ''}">${lvlBadge(x.L.n)}<div class="p-lvl-tx"><small>${up ? '¡Subiste de nivel!' : `Nivel ${x.L.n}`}</small><b>${esc(x.L.name)}</b><span class="lvl-bar"><i style="width:${Math.round(x.L.frac * 100)}%"></i></span><em>${up ? esc(x.L.tag) : x.L.next ? `${x.L.toNext} XP para «${esc(x.L.next.name)}»` : 'Nivel máximo'}</em></div></div>`;
  },
  paintXP() { const a = $('#pXP'); if (a) a.innerHTML = this.xpHTML(); const g = $('#pXPgain'); if (g) g.textContent = `+${this.xpInfo().gain}`; },
  // novedad: ¿se queda en el plan?
  novHTML() {
    const n = this.nov; if (!n) return '';
    const to = MOVE_BY_ID[n.to], from = MOVE_BY_ID[n.from], b = (k, l, cls = '') => `<button class="btn tinted dark ${cls}" data-a="pNov" data-k="${k}">${esc(l)}</button>`;
    if (!this.novTried()) return `<div class="p-adj p-nov"><small>Novedad de hoy</small><p>No alcanzaste a probar «${esc(to.name)}»: te la proponemos la próxima vez.</p></div>`;
    if (this.novKept === true) return `<div class="p-adj p-nov ok" role="status"><p>${I.check}<span>«${esc(to.name)}» se queda en ${esc(this.plan.name)}</span></p><button class="btn plain dark small" data-a="pNov" data-k="undo">Cambiar</button></div>`;
    if (this.novKept === false) return `<div class="p-adj p-nov ok" role="status"><p>${I.check}<span>Vuelve «${esc(from.name)}»</span></p><button class="btn plain dark small" data-a="pNov" data-k="undo">Cambiar</button></div>`;
    return `<div class="p-adj p-nov rise d3"><small>${I.sparkle}Novedad de hoy</small><p>¿Te quedas con «${esc(to.name)}» en vez de «${esc(from.name)}»?</p><div class="p-adj-btns">${b('keep', 'Me la quedo')}${b('back', `Vuelve ${from.name}`, 'ghost')}</div></div>`;
  },
  novPick(k) {
    this.novKept = k === 'keep' ? true : k === 'back' ? false : null; sfx.tap();
    const c = $('#pNovBox'); if (c) c.innerHTML = this.novHTML();
  },
  // al guardar: aplica la decisión sobre la novedad al plan guardado y deja lista la rotación para la próxima vez
  settleNovelty(partial) {
    const n = this.nov, R = rot(); if (!n) return null;
    if (partial && !this.novTried()) return null;   // no la probó: se vuelve a proponer
    const base = store.plan(this.plan.id), now = new Date().toISOString();
    const tried = this.novTried(), kept = tried && this.novKept === true;
    if (kept && base) {
      const sec = base.sections[n.sec], k = sec ? sec.items.findIndex(it => it.move === n.from) : -1;
      if (k >= 0 && !base.sections.some(x => x.items.some(it => it.move === n.to))) sec.items[k] = { ...sec.items[k], move: n.to, dose: clone(n.dose) };
    }
    if (tried) { R.tried[n.to] = now; if (!kept) R.rejected[`${n.from}>${n.to}`] = (R.rejected[`${n.from}>${n.to}`] || 0) + (this.novKept === false ? 1 : 0); }
    (R.last[this.plan.id] || (R.last[this.plan.id] = {}))[kept ? n.to : n.from] = now;
    delete R.cur[this.plan.id];
    return tried ? { from: n.from, to: n.to, kept } : null;
  },
  // ── pantalla 1: cómo te fue (novedad, ajuste, esfuerzo, XP y nivel)
  renderDone() {
    const el = $('#player'); el.className = 'on t-done'; this.screen = 'feedback';
    const pp = this.duo ? people(this.plan) : [{ profile: S().activeProfile, name: store.active.name }];
    const R = this.result || (this.result = this.summarize());
    const who = pp.map(x => x.name).filter(Boolean).join(' y ');
    const sum = { secs: Math.round(this.active), worked: this.worked, blocks: this.doneSections.size, planId: this.plan.id, profiles: R.pids, kcal: R.kcal, result: R };
    const wpid = R.pids.includes(S().activeProfile) ? S().activeProfile : R.pids[0], goal = goalOf(wpid), week = weekSessions(wpid).length + 1;
    if (this.msNow === undefined || this.wpid !== wpid) this.msNow = newMilestoneFor(wpid, R, this.sessionStart, Math.round(this.active));
    const ms = this.msNow; sum.milestone = ms; this.wpid = wpid;
    const streakNow = streakWeeksOf([...profEntries(wpid), { date: new Date(this.sessionStart).toISOString() }], goal); this.streakNow = streakNow;
    const kcalCell = (x, label) => `<div><b>${kcalText(R.kcal[x.profile]) ? `≈ ${R.kcal[x.profile]}` : '—'}</b><span>${label}</span></div>`;
    const kcals = this.duo ? pp.map(x => kcalCell(x, esc(x.name) + ' · kcal')).join('') : kcalCell(pp[0], `kcal${R.approx.length ? ' estimadas' : ''} <button class="p-info-btn" data-a="kcalInfo" aria-label="Cómo se estiman las calorías">${I.info}</button>`);
    const xpCell = `<div><b id="pXPgain">+${this.xpInfo().gain}</b><span>XP</span></div>`;
    const busy = !!(this.nov || this.sugg);
    el.innerHTML = `<div class="p-top"><span></span><div class="p-info"><b>${esc(this.plan.name)}</b></div><span></span></div>
      <div class="p-center done ${busy ? 'has-adj' : ''}"><div class="p-done-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="halo" cx="60" cy="60" r="56"/><circle class="disc" cx="60" cy="60" r="44"/><path class="tick" d="M41 62l14 14 25-29"/></svg></div>
        <h2 class="rise d1">Listo${who ? ', ' + esc(who) : ''}</h2><p class="sub rise d1">${week >= goal ? '¡Meta semanal cumplida!' : `Esta semana: ${week} de ${goal}`}${week >= goal && streakNow >= 2 ? ` · Semana ${streakNow} seguida` : ''}</p>
        <div class="p-stats rise d2"><div><b>${clock(this.active)}</b><span>Duración</span></div>${kcals}${this.duo ? '' : xpCell}</div>
        <div id="pEffort" class="rise d2">${this.effortHTML()}</div>
        <div id="pNovBox">${this.novHTML()}</div><div id="pAdjBox">${this.adjHTML()}</div>
        ${this.duo ? '' : `<div id="pXP" class="rise d3">${this.xpHTML()}</div>`}<div id="pDoneExtra" class="rise d3">${doneExtras(sum)}</div></div>
      <div class="p-ctl col rise d3"><button class="btn primary big cta" data-a="pToPoster">Continuar${I.chevR}</button></div>`;
    const c = el.querySelector('.p-center.done'), over = () => c.scrollHeight > c.clientHeight + 1;
    if (c && over()) c.classList.add('tight');
  },
  // ── pantalla 2: el póster, con la selfie como gran final
  async renderPoster() {
    const el = $('#player'); el.className = 'on t-done t-poster'; this.screen = 'poster';
    const big = !this.photo
      ? `<button class="btn primary big cta selfie" data-a="pSelfie">Finaliza con una selfie 📸</button>`
      : `<div class="pst-btns"><button class="btn primary big" data-a="cardShare">${I.share}Compartir</button><button class="btn tinted dark big" data-a="cardSave">${I.download}Guardar</button></div><button class="btn plain dark small" data-a="pSelfie">${I.camera}Otra foto</button>`;
    el.innerHTML = `<div class="p-top"><button class="p-x" data-a="pToFeedback" aria-label="Volver">${I.chevL}</button><div class="p-info"><b>Tu póster</b></div><span></span></div>
      <div class="p-center poster"><div class="pst ${this.photo ? 'has' : ''}"><img id="pstImg" alt="Póster del entrenamiento${this.photo ? ' con tu foto' : ''}">${this.photo ? '' : `<span class="pst-hint">${I.camera}<b>Tu selfie va aquí</b></span>`}</div></div>
      <div class="p-ctl col">${big}<div class="p-minibtns">${set().healthShortcut && set().healthLog ? `<button class="btn tinted dark small p-health" data-a="pHealth">${this.healthSent ? I.check + 'Enviado al Atajo' : I.heart + 'Guardar en Salud'}</button>` : ''}</div><button class="btn tinted dark finish" data-a="pSave">Terminar</button></div>`;
    let rec = null; if (this.photo) { try { rec = await getPhoto(this.entryId); } catch (e) { rec = null; } }
    try {
      const blob = await composeCard(rec ? rec.full : null, this.cardInfo());
      if (this.screen !== 'poster') return;
      if (ui.card && ui.card.url) URL.revokeObjectURL(ui.card.url);
      const url = URL.createObjectURL(blob); ui.card = { id: this.entryId, blob, url, onGone: () => { this.photo = false; } };
      const im = $('#pstImg'); if (im) im.src = url;
    } catch (e) { console.warn(e); }
  },
  selfie() {
    photosAvailable().then(ok => {
      if (!ok) { toast('Este navegador no puede guardar fotos'); return; }
      pickPhoto(this.entryId, () => { this.photo = true; sfx.tap(); this.renderPoster(); });
    });
  },
  // «Guardar en Salud»: el Atajo registra el entrenamiento (inicio, fin, kcal de quien entrenó)
  saveHealth() {
    const R = this.result || this.summarize(), pid = R.pids.includes(S().activeProfile) ? S().activeProfile : R.pids[0];
    runShortcut(logPayload({ profileId: pid, start: this.sessionStart, end: this.endAt || Date.now(), kcal: R.kcal[pid], title: this.plan.name }));
    this.healthSent = true; const b = $('.p-health'); if (b) b.innerHTML = `${I.check}Enviado al Atajo`;
  },
  record(partial) {
    const R = this.result || this.summarize(), nov = this.settleNovelty(partial);
    if (ui.card && ui.card.url) { URL.revokeObjectURL(ui.card.url); ui.card = null; }
    S().history.push({ ...(nov ? { novelty: nov } : {}), id: this.entryId || uid(), date: new Date(this.sessionStart).toISOString(), planId: this.plan.id, planName: this.plan.name, secs: Math.round(this.active), worked: this.worked, total: this.totalWork, sections: [...this.doneSections], blocks: this.doneSections.size, mood: this.mood, note: ($('#pNote') || {}).value || '', partial: !!partial, profiles: R.pids, kcal: R.kcal, ...(R.approx.length ? { kcalApprox: R.approx } : {}), moveSecs: R.moveSecs, effect: this.effectNow(), ...(this.effort ? { effort: this.effort } : {}), ...(R.reps && Object.keys(R.reps).length ? { reps: R.reps } : {}), ...(this.photo ? { photo: true } : {}), ...(!partial && this.analysis && Object.keys(this.analysis.easy).length ? { easy: this.analysis.easy } : {}), ...(this.duo ? { people: people(this.plan).map(x => x.name) } : {}) });
    commitMilestones(R.pids, this.sessionStart, Math.round(this.active), R);
    store.save();
  },
  save() { this.record(false); this.close(); toast('Sesión guardada'); },
  askClose() {
    if (!this.paused) this.toggle();
    actionSheet('¿Terminar el entrenamiento?', [
      { label: 'Terminar y guardar', fn: () => { this.record(true); this.close(); toast('Sesión guardada'); } },
      { label: 'Salir sin guardar', destructive: true, fn: () => this.close() },
    ]);
  },
  close() {
    clearInterval(this.timer); this.stopFrames(); this.releaseWake();
    try { speechSynthesis.cancel(); } catch (e) { }
    $('#player').className = ''; $('#player').innerHTML = ''; document.body.classList.remove('playing'); applyTheme();
    this.steps = null; render();
    if (updatePending) setTimeout(() => window.__applyUpdate && window.__applyUpdate(), 1200);
  },
};

// Gancho para fases 4-5: devuelve HTML (kcal estimadas, hitos, progreso por grupo muscular) que se muestra bajo la meta semanal.
const doneExtras = sum => {
  const m = sum.milestone && MILESTONE_BY_ID[sum.milestone]; if (!m) return '';
  return `<div class="p-ms" role="status"><span class="ic">${I[m.icon] || I.sparkle}</span><span class="tx"><small>Logro desbloqueado</small><b>${esc(m.name)}</b><em>${esc(m.desc)}</em></span></div>`;
};
// hitos que esta sesión desbloquea (aún sin guardar): se muestra solo el más importante
function sessionEntry(R, start, secs) { return { date: new Date(start).toISOString(), secs, profiles: R.pids, kcal: R.kcal, moveSecs: R.moveSecs }; }
function newMilestoneFor(pid, R, start, secs) {
  const ids = newMilestones([...profEntries(pid), sessionEntry(R, start, secs)], pid, goalOf(pid), store.profile(pid).milestones || {}, foodStats(store.profile(pid)));
  return ids.length ? ids[ids.length - 1] : null;
}
// al guardar la sesión: registra en silencio todos los hitos nuevos de cada participante
function commitMilestones(pids, start, secs, R) {
  pids.forEach(pid => {
    const pr = store.profile(pid), have = pr.milestones || (pr.milestones = {});
    // la sesión ya está en el historial: se evalúa el historial completo
    newMilestones(profEntries(pid), pid, goalOf(pid), have, foodStats(pr)).forEach(id => { have[id] = localISO(start); });
  });
}

// "Ronda 1/3" (solo si el bloque tiene más de una ronda) + puntos del ejercicio dentro de la ronda
const progHTML = s => {
  if (s.type !== 'work' || s.duo) return '';
  const n = s.items, dots = n <= 8 ? Array.from({ length: n }, (_, k) => `<i class="${k < s.itemIdx ? 'd' : k === s.itemIdx ? 'c' : ''}"></i>`).join('') : `<span>${s.itemIdx + 1}/${n}</span>`;
  return `<div class="p-prog">${s.rounds > 1 ? `<span>Ronda ${s.round}/${s.rounds}</span>` : ''}<span class="dots" role="img" aria-label="Ejercicio ${s.itemIdx + 1} de ${n}">${dots}</span></div>`;
};
function bigRing() {
  const size = 240, w = 14, r = (size - w) / 2, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 ${size} ${size}"><circle cx="120" cy="120" r="${r}" class="ring-bg" stroke-width="${w}" fill="none"/><circle cx="120" cy="120" r="${r}" class="ring-fg" data-c="${c.toFixed(1)}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="0" transform="rotate(-90 120 120)"/></svg>`;
}

function startSession(pid, onlySection = null) {
  const p = store.plan(pid);
  if (!p || !p.sections.some(s => s.items.length)) { toast('Este plan no tiene movimientos'); return; }
  unlockAudio(); stopAnim();
  if (onlySection == null && S().activePlanId !== p.id) { S().activePlanId = p.id; store.save(); } // Entrenar sugiere el último plan usado
  store.persist().then(v => { ui.persisted = v; });
  // novedad de hoy: la sesión usa una copia del plan con el cambio; el plan guardado no cambia hasta que diga «Mantener»
  const nov = novelty(p, { fresh: false }), run = nov && (onlySection == null || onlySection === nov.sec) ? applyTo(p, nov) : p;
  P.start(run, onlySection, run === p ? null : nov);
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && P.steps) { P.requestWake(); P.update(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// Pide al service worker que guarde (sin internet) los fotogramas que esta usuaria va a necesitar:
// todos los de los movimientos de sus planes y las dos posiciones de cada movimiento, para su(s) figura(s). El resto se guarda al verlo.
let warmT = 0, updatePending = false;
function warmFrames() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  clearTimeout(warmT);
  warmT = setTimeout(() => {
    const models = new Set([store.active.gender]), urls = new Set();
    S().plans.forEach(p => { if (isDuo(p)) people(p).forEach(x => models.add(x.model)); });
    models.forEach(model => {
      S().plans.forEach(p => p.sections.forEach(sec => sec.items.forEach(it => [it.move, it.b && it.b.move].forEach(id => { if (id && hasFrames(id)) frameURLs(id, model).forEach(u => urls.add(u)); }))));
      MOVES.forEach(m => { if (hasFrames(m.id)) keyIdx(m).forEach(i => urls.add(frameURL(m.id, model, posFrame(m.id, i, m.positions.length)))); });
    });
    navigator.serviceWorker.ready.then(r => { if (r.active) r.active.postMessage({ type: 'warm', urls: [...urls] }); }).catch(() => {});
  }, 1500);
}

applyTheme();
render();
// fotos de sesiones que ya no existen (p. ej. tras importar un respaldo): se limpian con calma, solo las de más de 30 días
photosAvailable().then(ok => ok && prunePhotos(S().history.map(h => h.id))).catch(() => { });
warmFrames();
setTimeout(maybeRecap, 900);
// Vuelta del Atajo de Salud: …/?health=<JSON>. Se importa, se avisa y se limpia la URL.
{
  const h = healthFromSearch(location.search);
  if (new URLSearchParams(location.search).has('health')) {
    const m = applyHealth(h, S().activeProfile);
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { }
    render();
    setTimeout(() => toast(m ? `Importado de Salud: ${m}` : 'No pude leer los datos de Salud'), 300);
  }
}
store.persist().then(v => { ui.persisted = v; if (top().v === 'settingsStorage') render(); });
// Actualizaciones fiables: el SW se registra sin caché HTTP, se busca versión nueva al abrir y al volver a la app,
// y cuando un SW nuevo toma el control se recarga (si hay un entrenamiento en curso, al terminarlo).
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let hadController = !!navigator.serviceWorker.controller; // la primera toma de control (instalación inicial) no recarga
  let reloading = false;
  const reloadNow = () => { if (reloading) return; reloading = true; location.reload(); };
  window.__applyUpdate = () => { if (P.steps) { updatePending = true; toast('Nueva versión lista · se aplicará al terminar', 5000); } else reloadNow(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) window.__applyUpdate(); else hadController = true; });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const check = () => reg.update().catch(() => {});
    check();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('pageshow', e => { if (e.persisted) check(); });
  }).catch(() => {});
}
