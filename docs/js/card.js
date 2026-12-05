// Póster para compartir (v1.19, 2:3 desde v1.21): la foto de la sesión como héroe (recorte «cover» con sesgo hacia arriba) arriba (cuadrada, sin nada encima salvo la cabecera) que se funde en diagonal con el panel de datos abajo con
// el plan, ¡Lista!, cifras con íconos (duración real del entrenamiento, kcal, ejercicios, repeticiones), efecto (Fuerza/Cardio),
// miniatura del mapa muscular con los 3 músculos principales, racha con la llama, hito y esfuerzo. 1080×1620 PNG (2:3) en un <canvas>.
// Se regenera siempre desde los datos de la sesión (en IndexedDB solo está la foto). Nada sale del dispositivo.
import { effectLabel, EFFORT_LABELS } from './effect.js';
import { loadImage } from './photos.js';
import { muscleMapSVG, MM_CSS, mmDarkVars, topMuscles } from './musclemap.js';

export const CARD_W = 1080, CARD_H = 1620, PHOTO_H = 1080;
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
  const PH = PHOTO_H;
  const EXT = PH + 240;   // la foto se dibuja un poco bajo el borde para que el fundido diagonal no deje un corte
  g.save(); g.beginPath(); g.rect(0, 0, W, EXT); g.clip();
  if (photoBlob) {
    const url = URL.createObjectURL(photoBlob);
    try {
      const img = await loadImage(url), s = Math.max(W / img.naturalWidth, EXT / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
      g.drawImage(img, (W - w) / 2, (EXT - h) * 0.12, w, h);   // sesgo hacia arriba: la cara suele quedar en el tercio superior
    } finally { URL.revokeObjectURL(url); }
  } else { const bg = g.createLinearGradient(0, 0, W, PH); bg.addColorStop(0, rgba(accent, 0.55)); bg.addColorStop(1, '#17121D'); g.fillStyle = bg; g.fillRect(0, 0, W, EXT); }
  const top = g.createLinearGradient(0, 0, 0, 300); top.addColorStop(0, 'rgba(12,8,18,.55)'); top.addColorStop(1, 'rgba(12,8,18,0)'); g.fillStyle = top; g.fillRect(0, 0, W, 300);
  g.restore();
  // panel con borde DIAGONAL: la foto se funde en el panel a lo largo de una diagonal suave (sin línea de acento).
  // Borde: de (0, PH+150) a (W, PH+210) — el titular queda casi sobre la foto; la banda de fundido mide FADE px por encima del borde, perpendicular a él.
  const yL = PH + 150, yR = PH + 210, FADE = 360, PANEL = '#1E1727';
  const len = Math.hypot(W, yR - yL), nx = (yR - yL) / len, ny = -W / len;   // normal hacia arriba
  const cx = W / 2, cy = (yL + yR) / 2;
  const fg = g.createLinearGradient(cx + nx * FADE, cy + ny * FADE, cx, cy);
  fg.addColorStop(0, 'rgba(30,23,39,0)'); fg.addColorStop(0.35, 'rgba(30,23,39,.35)'); fg.addColorStop(0.7, 'rgba(30,23,39,.8)'); fg.addColorStop(0.92, PANEL); fg.addColorStop(1, PANEL);
  g.save(); g.beginPath(); g.moveTo(0, yL - FADE - 60); g.lineTo(W, yR - FADE - 60); g.lineTo(W, yR + 8); g.lineTo(0, yL + 8); g.closePath(); g.fillStyle = fg; g.fill(); g.restore();   // +8 px bajo el borde: sin costura
  const pg = g.createLinearGradient(0, yL, 0, H); pg.addColorStop(0, PANEL); pg.addColorStop(1, '#130E1A');
  g.beginPath(); g.moveTo(0, yL); g.lineTo(W, yR); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fillStyle = pg; g.fill();
  g.textBaseline = 'alphabetic';
  const X = 64, CW = W - X * 2, white = '#fff', soft = 'rgba(255,255,255,.7)';

  // ── contenido del panel (1080×540): titular, cifras, efecto + músculos, pie. Si faltan datos, el bloque inferior se omite y el resto se centra.
  const tops = d.load ? topMuscles(d.load, 3) : [];
  const hasMap = tops.length > 0, hasEff = !!d.effect, hasLower = hasMap || hasEff;
  const tiles = [['clock', durText(d.secs), d.secs >= 3600 ? 'h' : 'min']];
  if (d.kcal != null && d.kcal >= 3) tiles.push(['flame', `≈${num(d.kcal)}`, 'kcal']);
  if (d.exercises > 0) tiles.push(['dumbbell', num(d.exercises), 'ejerc.']);
  if (d.reps > 0) tiles.push(['repeat', num(d.reps), 'reps']);
  const off = hasLower ? 0 : 70, footerY = 1580;
  const pillY = PH + 38 + off, nameY = pillY + 58 + 74 + 0, tilesY = nameY + 26 + off * 0, rowH = 84, lowerTop = tilesY + rowH + 14;
  g.font = fontOf(900, 10); const ns = fit(g, d.planName || 'Entrenamiento', CW, 76, 900, 44);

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
    g.save(); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 2; g.textAlign = 'center'; g.font = fontOf(900, String(n).length >= 2 ? 66 : 84); g.fillText(String(n), fx + fw / 2, fy + fh * 0.8); g.restore(); g.textAlign = 'left';
  }

  // ── titular
  const word = d.partial ? '¡Buen avance!' : (d.gender === 'm' ? '¡Listo!' : '¡Lista!');
  g.font = fontOf(900, 30); const ww = g.measureText(word.toUpperCase()).width + 44;
  g.fillStyle = accent; roundRect(g, X, pillY, ww, 52, 26); g.fill(); g.fillStyle = '#1B0A14'; g.font = fontOf(900, 30); g.fillText(word.toUpperCase(), X + 22, pillY + 37);
  const name = d.planName || 'Entrenamiento'; g.font = fontOf(900, ns); g.fillStyle = white;
  g.fillText(ellipsize(g, name, CW), X, nameY);
  
  // ── cifras: ícono grande a la izquierda, número grande y unidad pequeña a su derecha
  // anchos naturales con tamaño común (baja hasta que quepan) y huecos iguales entre cifras
  let fs = 60, isz = 52, meas;
  do {
    meas = tiles.map(([, v, u]) => { g.font = fontOf(900, fs); const vw = g.measureText(v).width; g.font = fontOf(600, 24); return { vw, uw: g.measureText(u).width, w: isz + 12 + vw + 8 + g.measureText(u).width }; });
    if (meas.reduce((a, m) => a + m.w, 0) + 20 * (tiles.length - 1) <= CW) break; fs -= 2; isz = Math.max(36, isz - 2);
  } while (fs > 30);
  const gap = tiles.length > 1 ? (CW - meas.reduce((a, m) => a + m.w, 0)) / (tiles.length - 1) : 0;
  let tx0 = X;
  tiles.forEach(([ic, v, u], i) => {
    const m = meas[i], y = tilesY, by = y + rowH / 2 + fs * 0.34;
    icon(g, ic, tx0 + isz / 2, y + rowH / 2, isz, accent);
    g.font = fontOf(900, fs); g.fillStyle = white; g.fillText(v, tx0 + isz + 12, by);
    g.font = fontOf(600, 24); g.fillStyle = soft; g.fillText(u, tx0 + isz + 12 + m.vw + 8, by);
    tx0 += m.w + gap;
  });

  // ── efecto del entrenamiento + músculos (izquierda) y miniatura (derecha)
  const lowerH = footerY - 52 - lowerTop, mapH = Math.min(176, lowerH - 8), colW = hasMap ? CW - mapH * 0.95 - 40 : CW;
  if (hasEff) {
    const y0 = lowerTop + 26;
    [['Fuerza', d.effect.str], ['Cardio', d.effect.aer]].forEach(([nm, v], k) => {
      const y = y0 + k * 46, bx = X + 128, bw = Math.min(300, colW - 128 - 200), bh = 16;
      g.fillStyle = 'rgba(255,255,255,.86)'; g.font = fontOf(700, 28); g.fillText(nm, X, y + 9);
      g.fillStyle = 'rgba(255,255,255,.16)'; roundRect(g, bx, y - 7, bw, bh, 8); g.fill();
      if (v > 0) { const fg = g.createLinearGradient(bx, 0, bx + bw, 0); fg.addColorStop(0, rgba(accent, 0.65)); fg.addColorStop(1, accent); g.fillStyle = fg; roundRect(g, bx, y - 7, Math.max(bh, bw * Math.min(5, v) / 5), bh, 8); g.fill(); }
      const t = v.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); g.font = fontOf(800, 28); const tw2 = g.measureText(t).width; g.fillStyle = white; g.fillText(t, bx + bw + 18, y + 9);
      g.fillStyle = soft; g.font = fontOf(500, 22); g.fillText(effectLabel(v), bx + bw + 18 + tw2 + 10, y + 9);
    });
  }
  if (hasMap) {
    let cx = X, cy = hasEff ? lowerTop + 26 + 46 + 28 : lowerTop + 40; const maxX = X + colW;
    if (!hasEff) { g.fillStyle = soft; g.font = fontOf(600, 24); g.fillText('Hoy trabajaste', X, lowerTop + 26); }
    tops.forEach(t => {
      g.font = fontOf(700, 24); const w = g.measureText(t.name).width + 32;
      if (cx + w > maxX) { if (cx === X) return; cx = X; cy += 50; }
      if (cy + 42 > footerY - 52) return;
      g.fillStyle = rgba(accent, 0.22); roundRect(g, cx, cy, w, 40, 20); g.fill(); g.strokeStyle = rgba(accent, 0.7); g.lineWidth = 2; g.stroke();
      g.fillStyle = white; g.fillText(t.name, cx + 16, cy + 28); cx += w + 10;
    });
    try {
      const m = await mapImage(d.load, d.gender === 'm' ? 'm' : 'f', mapH);
      const mx = W - X - m.w, my = lowerTop + (lowerH - m.h) / 2;
      g.fillStyle = 'rgba(255,255,255,.1)'; roundRect(g, mx - 12, my - 8, m.w + 24, m.h + 16, 24); g.fill();
      g.drawImage(m.img, mx, my, m.w, m.h);
    } catch (e) { console.warn('mapa', e); }
  }

  // ── pie
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(X, footerY - 44, CW, 2);
  g.fillStyle = accent; g.font = fontOf(900, 30); if ('letterSpacing' in g) g.letterSpacing = '6px'; g.fillText((d.appName || 'Entrena').toUpperCase(), X, footerY); if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.textAlign = 'right'; g.fillStyle = soft; g.font = fontOf(600, 30); g.fillText(dateText(d.date), W - X, footerY); g.textAlign = 'left';
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('No se pudo crear la imagen'))), 'image/png'));
}
