// Póster para compartir (v1.19): la foto de la sesión como héroe (recorte «cover» con sesgo hacia arriba) y un panel inclinado abajo con
// el plan, ¡Lista!, cifras con íconos (duración real del entrenamiento, kcal, ejercicios, repeticiones), efecto (Fuerza/Cardio),
// miniatura del mapa muscular con los 3 músculos principales, racha con la llama, hito y esfuerzo. 1080×1350 PNG en un <canvas>.
// Se regenera siempre desde los datos de la sesión (en IndexedDB solo está la foto). Nada sale del dispositivo.
import { effectLabel, EFFORT_LABELS } from './effect.js';
import { loadImage } from './photos.js';
import { muscleMapSVG, MM_CSS, mmDarkVars, topMuscles } from './musclemap.js';

export const CARD_W = 1080, CARD_H = 1350;
const FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
const FLAME = 'M12 1C13.2 4.4 16.4 6.2 17.8 9.6C18.4 8.4 18.4 7 18 5.6C20.4 8 21 11.6 21 14.4C21 19 17 22.8 12 22.8C7 22.8 3 19 3 14.4C3 11.4 4.6 9 6.6 7.2C6.6 9 7.2 10.2 8.2 11C8 7.4 9.6 3.8 12 1Z';

const fontOf = (w, s) => `${w} ${s}px ${FONT}`;
function fit(g, text, maxW, size, weight, min = 40) {
  let s = size; g.font = fontOf(weight, s);
  while (g.measureText(text).width > maxW && s > min) { s -= 2; g.font = fontOf(weight, s); }
  return s;
}
// recorta con «…» si aun a tamaño mínimo no cabe
function ellipsize(g, text, maxW) {
  if (g.measureText(text).width <= maxW) return text;
  let t = text; while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}
function roundRect(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// duración tal como en la pantalla final: m:ss, o h:mm:ss desde la hora
export const durText = s => {
  s = Math.max(0, Math.round(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60, p = n => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(ss)}` : `${m}:${p(ss)}`;
};
const dateText = iso => new Date(iso).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[,.]/g, '');
const rgba = (hex, a) => { const h = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#FF6E9C'; return `rgba(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',')},${a})`; };
const num = n => n.toLocaleString('es');

// íconos simples (caja de 40 px, trazo/relleno del color dado), centrados en (x, y)
function icon(g, kind, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s / 40, s / 40); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'clock') { g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(0, -8); g.lineTo(0, 0); g.lineTo(7, 5); g.stroke(); }
  else if (kind === 'flame') { g.translate(-12 * 1.5, -12 * 1.5); g.scale(1.5, 1.5); g.fill(new Path2D(FLAME)); }
  else if (kind === 'dumbbell') { g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.stroke(); [[-17, 5], [-11, 8], [11, 8], [17, 5]].forEach(([cx, h]) => { roundRect(g, cx - 3, -h * 1.5, 6, h * 3, 2.5); g.fill(); }); }
  else if (kind === 'repeat') { const a0 = 0.25 * Math.PI, a1 = 1.85 * Math.PI, r = 15; g.beginPath(); g.arc(0, 0, r, a0, a1); g.stroke(); const px = Math.cos(a1) * r, py = Math.sin(a1) * r, tx = -Math.sin(a1), ty = Math.cos(a1), nx = Math.cos(a1), ny = Math.sin(a1); g.beginPath(); g.moveTo(px + tx * 12, py + ty * 12); g.lineTo(px + nx * 9, py + ny * 9); g.lineTo(px - nx * 9, py - ny * 9); g.closePath(); g.fill(); }
  else if (kind === 'star') { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 7 : 17, a = -Math.PI / 2 + i * Math.PI / 5; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }
  g.restore();
}
// carita del esfuerzo (1 muy fácil … 5 muy duro)
function face(g, x, y, r, level, col, ink) {
  g.save(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = r * 0.14; g.lineCap = 'round';
  [-1, 1].forEach(sx => { g.beginPath(); g.arc(x + sx * r * 0.36, y - r * 0.2, r * 0.1, 0, Math.PI * 2); g.fill(); });
  const k = (level - 3) / 2;   // -1 sonríe … +1 agotada
  g.beginPath();
  if (level <= 2) { g.arc(x, y + r * 0.05, r * 0.5, 0.2 * Math.PI, 0.8 * Math.PI); }
  else if (level === 3) { g.moveTo(x - r * 0.35, y + r * 0.42); g.lineTo(x + r * 0.35, y + r * 0.42); }
  else { g.moveTo(x - r * 0.34, y + r * (0.5 + 0.05 * k)); g.quadraticCurveTo(x, y + r * (0.28 - 0.1 * k), x + r * 0.34, y + r * (0.5 + 0.05 * k)); }
  g.stroke(); g.restore();
}
// SVG del mapa → imagen (colores del modo oscuro resueltos: dentro de un <img> no hay variables CSS de la página)
async function mapImage(load, gender, h) {
  const css = MM_CSS.split('\n').filter(l => !/^(:root|@supports|@media)/.test(l)).join('\n');
  const w = Math.round(h * 400 / 420);
  let svg = muscleMapSVG(load, { gender, size: w, titles: false, style: false });
  svg = svg.replace('<defs>', `<style>.mm-root{${mmDarkVars}}${css}</style><defs>`);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try { return { img: await loadImage(url), w, h: Math.round(w * 420 / 400) }; } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

// d: { planName, date (ISO), secs, partial, kcal (n|null), effect {str, aer}|null, streak (semanas), accent (#hex), gender 'f'|'m',
//      exercises (n), reps (total|0), load (carga muscular 0..1)|null, milestone (nombre)|null, effort (1-5)|null, appName }
export async function composeCard(photoBlob, d) {
  const c = document.createElement('canvas'); c.width = CARD_W; c.height = CARD_H;
  const g = c.getContext('2d'), accent = /^#[0-9a-f]{6}$/i.test(d.accent || '') ? d.accent : '#FF6E9C', W = CARD_W, H = CARD_H;
  g.fillStyle = '#17121D'; g.fillRect(0, 0, W, H);
  if (photoBlob) {
    const url = URL.createObjectURL(photoBlob);
    try {
      const img = await loadImage(url), s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
      g.drawImage(img, (W - w) / 2, (H - h) * 0.12, w, h);   // sesgo hacia arriba: la cara suele quedar en el tercio superior
    } finally { URL.revokeObjectURL(url); }
  } else { const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, rgba(accent, 0.55)); bg.addColorStop(1, '#17121D'); g.fillStyle = bg; g.fillRect(0, 0, W, H); }
  g.textBaseline = 'alphabetic';
  const X = 72, CW = W - X * 2, white = '#fff', soft = 'rgba(255,255,255,.7)';

  // ── contenido (se apila desde abajo: nada queda flotando si faltan datos)
  const tops = d.load ? topMuscles(d.load, 3) : [];
  const hasMap = tops.length > 0, hasEff = !!d.effect, lowerH = hasMap ? 250 : hasEff ? 150 : 0;
  const footerY = 1306, lowerTop = footerY - 44 - lowerH;
  const tiles = [['clock', durText(d.secs), d.secs >= 3600 ? 'h' : 'min', 'clock']];
  if (d.kcal != null && d.kcal >= 3) tiles.push(['flame', `≈${num(d.kcal)}`, 'kcal']);
  if (d.exercises > 0) tiles.push(['dumbbell', num(d.exercises), d.exercises === 1 ? 'ejerc.' : 'ejerc.']);
  if (d.reps > 0) tiles.push(['repeat', num(d.reps), 'reps']);
  const cols = tiles.length <= 3 ? tiles.length : 2, rows = Math.ceil(tiles.length / cols), rowH = 100, tileH = rows * rowH, tilesY = lowerTop - 30 - tileH;
  g.font = fontOf(900, 10); const ns = fit(g, d.planName || 'Entrenamiento', CW, 104, 900, 56);
  const nameY = tilesY - 44, pillY = nameY - Math.round(ns * 0.74) - 78, edgeBase = pillY - 64;   // borde inclinado del panel

  // ── escrutinios: arriba (cabecera) y panel inclinado abajo
  const top = g.createLinearGradient(0, 0, 0, 330); top.addColorStop(0, 'rgba(12,8,18,.62)'); top.addColorStop(1, 'rgba(12,8,18,0)'); g.fillStyle = top; g.fillRect(0, 0, W, 330);
  const soften = g.createLinearGradient(0, edgeBase - 260, 0, edgeBase + 40); soften.addColorStop(0, 'rgba(12,8,18,0)'); soften.addColorStop(1, 'rgba(12,8,18,.55)'); g.fillStyle = soften; g.fillRect(0, edgeBase - 260, W, 300);
  const rise = 64;
  g.beginPath(); g.moveTo(0, edgeBase + rise); g.lineTo(W, edgeBase); g.lineTo(W, H); g.lineTo(0, H); g.closePath();
  const pg = g.createLinearGradient(0, edgeBase, 0, H); pg.addColorStop(0, 'rgba(18,12,26,.86)'); pg.addColorStop(0.35, 'rgba(15,10,22,.94)'); pg.addColorStop(1, 'rgba(11,7,17,.98)'); g.fillStyle = pg; g.fill();
  // franja de acento a lo largo del borde
  g.save(); g.lineCap = 'butt'; g.strokeStyle = accent; g.lineWidth = 10; g.beginPath(); g.moveTo(0, edgeBase + rise); g.lineTo(W, edgeBase); g.stroke();
  g.strokeStyle = rgba(accent, 0.4); g.lineWidth = 4; g.beginPath(); g.moveTo(0, edgeBase + rise + 22); g.lineTo(W, edgeBase + 22); g.stroke(); g.restore();
  // marco fino
  g.strokeStyle = 'rgba(255,255,255,.38)'; g.lineWidth = 3; roundRect(g, 18, 18, W - 36, H - 36, 40); g.stroke();

  // ── cabecera: hito y esfuerzo (izquierda), racha (derecha)
  const chip = (x, y, text, lead) => {   // pastilla de vidrio con texto; devuelve su ancho
    g.font = fontOf(700, 30); const tw = g.measureText(text).width, w = tw + 36 + (lead ? 52 : 0), h = 62;
    g.fillStyle = 'rgba(12,8,18,.62)'; roundRect(g, x, y, w, h, 31); g.fill(); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2; g.stroke();
    if (lead) lead(x + 38, y + h / 2);
    g.fillStyle = white; g.fillText(text, x + 24 + (lead ? 52 : 0), y + 41); return w;
  };
  let hy = 56;
  if (d.milestone) {
    g.font = fontOf(700, 30); const maxT = 560, t = ellipsize(g, d.milestone, maxT);
    chip(X - 12, hy, t, (x, y) => icon(g, 'star', x, y, 36, accent)); hy += 78;
  }
  if (d.effort >= 1 && d.effort <= 5) chip(X - 12, hy, `Esfuerzo: ${EFFORT_LABELS[d.effort - 1]}`, (x, y) => face(g, x, y, 19, d.effort, accent, '#1B1020'));
  if (d.streak >= 1) {   // solo la llama con el número, arriba a la derecha (sin texto)
    const n = d.streak, fh = 170, fw = fh * 18.8 / 23.2, k = fh / 23.2, fx = W - X + 4 - fw, fy = 50;
    g.save(); g.shadowColor = rgba(accent, 0.75); g.shadowBlur = 34; g.translate(fx - 2.6 * k, fy - 0.4 * k); g.scale(k, k);
    const fg = g.createLinearGradient(0, 1, 0, 23); fg.addColorStop(0, '#FFD25E'); fg.addColorStop(0.55, '#FF9A4A'); fg.addColorStop(1, accent); g.fillStyle = fg; g.fill(new Path2D(FLAME));
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24; g.shadowOffsetY = 6; g.fill(new Path2D(FLAME)); g.restore();
    g.fillStyle = '#2A0E1A'; g.textAlign = 'center'; g.font = fontOf(900, String(n).length >= 2 ? 66 : 84); g.fillText(String(n), fx + fw / 2, fy + fh * 0.7); g.textAlign = 'left';
  }

  // ── titular
  const word = d.partial ? '¡Buen avance!' : (d.gender === 'm' ? '¡Listo!' : '¡Lista!');
  g.font = fontOf(900, 34); const ww = g.measureText(word.toUpperCase()).width + 44;
  g.save(); g.translate(X, pillY); g.rotate(-0.03); g.fillStyle = accent; roundRect(g, 0, 0, ww, 58, 29); g.fill(); g.fillStyle = '#1B0A14'; g.fillText(word.toUpperCase(), 22, 41); g.restore();
  const name = d.planName || 'Entrenamiento'; g.font = fontOf(900, ns); g.fillStyle = white;
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 18; g.fillText(ellipsize(g, name, CW), X, nameY); g.shadowBlur = 0;
  
  // ── cifras: ícono grande a la izquierda, número grande y unidad pequeña a su derecha
  const cw = CW / cols;
  tiles.forEach(([ic, v, u], i) => {
    const x = X + (i % cols) * cw, y = tilesY + Math.floor(i / cols) * rowH, isz = cols === 3 ? 56 : 66;
    icon(g, ic, x + isz / 2, y + rowH / 2 - 8, isz, accent);
    const tx = x + isz + 16, avail = cw - isz - 16 - 12; g.font = fontOf(600, 28); const uw = g.measureText(u).width + 8;
    const fs = fit(g, v, avail - uw, cols === 3 ? 64 : 80, 900, 34); g.fillStyle = white; g.fillText(v, tx, y + rowH / 2 + fs * 0.34 - 8);
    const vw = g.measureText(v).width; g.font = fontOf(600, 28); g.fillStyle = soft; g.fillText(u, tx + vw + 8, y + rowH / 2 + fs * 0.34 - 8);
  });

  // ── efecto del entrenamiento + músculos
  const mapH = 236, colW = hasMap ? CW - 250 : CW;
  if (hasEff) {
    const y0 = lowerTop + 22;
    [['Fuerza', d.effect.str], ['Cardio', d.effect.aer]].forEach(([nm, v], k) => {
      const y = y0 + k * 54, bx = X + 138, bw = Math.min(310, colW - 138 - 190), bh = 18;
      g.fillStyle = 'rgba(255,255,255,.86)'; g.font = fontOf(700, 30); g.fillText(nm, X, y + 9);
      g.fillStyle = 'rgba(255,255,255,.16)'; roundRect(g, bx, y - 9, bw, bh, 9); g.fill();
      if (v > 0) { const fg = g.createLinearGradient(bx, 0, bx + bw, 0); fg.addColorStop(0, rgba(accent, 0.65)); fg.addColorStop(1, accent); g.fillStyle = fg; roundRect(g, bx, y - 9, Math.max(bh, bw * Math.min(5, v) / 5), bh, 9); g.fill(); }
      const t = v.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); g.font = fontOf(800, 30); const tw2 = g.measureText(t).width; g.fillStyle = white; g.fillText(t, bx + bw + 20, y + 9);
      g.fillStyle = soft; g.font = fontOf(500, 24); g.fillText(effectLabel(v), bx + bw + 20 + tw2 + 12, y + 9);
    });
  }
  if (hasMap) {
    // chips de los 3 músculos principales
    let cx = X, cy = lowerTop + (hasEff ? 136 : 40); const maxX = X + colW;
    if (!hasEff) { g.fillStyle = soft; g.font = fontOf(600, 26); g.fillText('Hoy trabajaste', X, lowerTop + 30); cy = lowerTop + 56; }
    tops.forEach(t => {
      g.font = fontOf(700, 26); const w = g.measureText(t.name).width + 36;
      if (cx + w > maxX) { if (cx === X) return; cx = X; cy += 54; }
      if (cy + 46 > footerY - 40) return;
      g.fillStyle = rgba(accent, 0.22); roundRect(g, cx, cy, w, 44, 22); g.fill(); g.strokeStyle = rgba(accent, 0.7); g.lineWidth = 2; g.stroke();
      g.fillStyle = white; g.fillText(t.name, cx + 18, cy + 31); cx += w + 10;
    });
    try {
      const m = await mapImage(d.load, d.gender === 'm' ? 'm' : 'f', mapH);
      const mx = W - X - m.w + 6, my = lowerTop + (lowerH - m.h) / 2;
      g.fillStyle = 'rgba(255,255,255,.14)'; roundRect(g, mx - 14, my - 10, m.w + 28, m.h + 20, 28); g.fill();
      g.drawImage(m.img, mx, my, m.w, m.h);
    } catch (e) { console.warn('mapa', e); }
  }

  // ── pie
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(X, footerY - 40, CW, 2);
  g.fillStyle = accent; g.font = fontOf(900, 30); if ('letterSpacing' in g) g.letterSpacing = '6px'; g.fillText((d.appName || 'Entrena').toUpperCase(), X, footerY); if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.textAlign = 'right'; g.fillStyle = soft; g.font = fontOf(600, 30); g.fillText(dateText(d.date), W - X, footerY); g.textAlign = 'left';
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('No se pudo crear la imagen'))), 'image/png'));
}
