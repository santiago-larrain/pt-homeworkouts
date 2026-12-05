// Tarjeta de logro del mes: se dibuja EXPLÍCITAMENTE en un <canvas> (1080×1350) para mostrarla y compartirla como PNG.
// Sin librerías de captura de HTML. Depende solo de los datos de `monthRecap` (progress.js).
import { heatColor } from './musclemap.js';

export const W = 1080, H = 1350;
const FONT = '"SF Pro Rounded", ui-rounded, -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const FLAME = 'M12 1C13.2 4.4 16.4 6.2 17.8 9.6C18.4 8.4 18.4 7 18 5.6C20.4 8 21 11.6 21 14.4C21 19 17 22.8 12 22.8C7 22.8 3 19 3 14.4C3 11.4 4.6 9 6.6 7.2C6.6 9 7.2 10.2 8.2 11C8 7.4 9.6 3.8 12 1Z';

const hex = c => { c = c.trim(); if (c[0] !== '#') return [224, 69, 123]; if (c.length === 4) c = '#' + [...c.slice(1)].map(x => x + x).join(''); return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); };
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
export const monthName = (y, m) => cap(new Date(y, m, 15).toLocaleDateString('es', { month: 'long' }));

// Frase de ánimo según los datos (la primera que aplica).
export function recapMessage(r, name = '') {
  const n = name ? `${name}, ` : '';
  const next = monthName(r.month === 11 ? r.year + 1 : r.year, (r.month + 1) % 12).toLowerCase();
  if (r.currentStreak >= 4) return `${n}ya es un hábito, ¡y se nota! Qué constancia.`;
  if (r.activeDays >= 12) return `${n}¡qué constancia! Te moviste ${r.activeDays} días distintos.`;
  if (r.entries >= 8) return `${n}${r.entries} entrenamientos en un mes. ¡Eso es compromiso!`;
  if (r.bikeKm >= 20) return `${n}${String(r.bikeKm).replace('.', ',')} km en bici. ¡Qué ruta!`;
  if (r.entries >= 4) return `${n}una semana tras otra, sumando. Sigue así en ${next}.`;
  if (r.entries >= 2) return `${n}empezar es lo más difícil, y ya lo hiciste. Vamos por más en ${next}.`;
  return `${n}cada sesión cuenta. ${cap(next)} puede ser aún mejor.`;
}

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function fit(ctx, text, weight, max, start) { let s = start; do { ctx.font = `${weight} ${s}px ${FONT}`; s -= 4; } while (ctx.measureText(text).width > max && s > 40); }
function wrap(ctx, text, max) {
  const out = []; let line = '';
  text.split(' ').forEach(w => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; });
  if (line) out.push(line); return out;
}
function flame(ctx, cx, cy, h, fill, stroke, lw = 0) {
  const k = h / 22.6;
  ctx.save(); ctx.translate(cx - 12 * k, cy - h / 2 - 1.4 * k + 1.4 * k); ctx.scale(k, k);
  const p = new Path2D(FLAME);
  if (fill) { ctx.fillStyle = fill; ctx.fill(p); }
  if (stroke) { ctx.lineWidth = lw / k; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke(p); }
  ctx.restore();
}

// opts: { name, accent (hex), accent2 (hex claro) } → HTMLCanvasElement
export function drawRecap(r, { name = '', accent = '#E0457B' } = {}) {
  accent = hex(accent).length ? '#' + hex(accent).map(v => v.toString(16).padStart(2, '0')).join('') : accent;
  const light = mix(accent, '#ffffff', 0.5);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  // fondo: degradado profundo teñido por el acento + brillos
  const g = ctx.createLinearGradient(0, 0, W * 0.7, H);
  g.addColorStop(0, mix(accent, '#000000', 0.5)); g.addColorStop(0.55, mix(accent, '#000000', 0.78)); g.addColorStop(1, mix(accent, '#000000', 0.9));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  let rg = ctx.createRadialGradient(W * 0.95, 60, 0, W * 0.95, 60, 760); rg.addColorStop(0, rgba(accent, 0.6)); rg.addColorStop(1, rgba(accent, 0)); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  rg = ctx.createRadialGradient(40, H * 0.9, 0, 40, H * 0.9, 620); rg.addColorStop(0, rgba(light, 0.2)); rg.addColorStop(1, rgba(light, 0)); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  // llama enorme de fondo
  ctx.save(); ctx.globalAlpha = 0.07; flame(ctx, 880, 980, 760, '#fff'); ctx.restore();
  // estrellitas determinísticas
  for (let i = 0; i < 38; i++) { const x = (i * 197 + 61) % W, y = (i * 131 + 23) % 470, s = 1.6 + (i % 4) * 0.9; ctx.fillStyle = `rgba(255,255,255,${0.12 + (i % 5) * 0.07})`; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill(); }
  ctx.textBaseline = 'alphabetic';
  // cabecera
  ctx.fillStyle = rgba(light, 0.95); ctx.font = `700 34px ${FONT}`; if ('letterSpacing' in ctx) ctx.letterSpacing = '7px';
  ctx.textAlign = 'center'; ctx.fillText('TU MES EN MOVIMIENTO', W / 2, 128); if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  const mname = monthName(r.year, r.month);
  fit(ctx, mname, 800, W - 140, 214); ctx.fillStyle = '#fff'; ctx.shadowColor = rgba(accent, 0.55); ctx.shadowBlur = 40; ctx.fillText(mname, W / 2, 304); ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.font = `600 44px ${FONT}`; ctx.fillText(`${r.year}${name ? '  ·  ' + name : ''}`, W / 2, 366);
  // 4 cifras
  const bigKm = r.kcal < 1 && r.bikeKm > 0;
  const cells = [[r.entries, r.entries === 1 ? 'entrenamiento' : 'entrenamientos'], [r.minutes, 'minutos de actividad'], [r.activeDays, r.activeDays === 1 ? 'día en movimiento' : 'días en movimiento'],
    bigKm ? [String(r.bikeKm).replace('.', ','), 'km en bici'] : [r.kcal.toLocaleString('es'), 'kcal estimadas']];
  const gx = 70, gw = (W - gx * 2 - 28) / 2, gh = 182, gy = 410;
  cells.forEach(([v, label], i) => {
    const x = gx + (i % 2) * (gw + 28), y = gy + Math.floor(i / 2) * (gh + 28);
    ctx.save(); rr(ctx, x, y, gw, gh, 44); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.stroke(); ctx.restore();
    ctx.textAlign = 'left'; fit(ctx, String(v), 800, gw - 70, 108); ctx.fillStyle = '#fff'; ctx.fillText(String(v), x + 36, y + 108);
    ctx.fillStyle = rgba(light, 0.95); ctx.font = `600 31px ${FONT}`; ctx.fillText(label, x + 36, y + 154);
  });
  // músculos más trabajados
  let y = gy + gh * 2 + 28 + 70;
  ctx.textAlign = 'center';
  if (r.topMuscles.length) {
    ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.font = `700 28px ${FONT}`; if ('letterSpacing' in ctx) ctx.letterSpacing = '5px'; ctx.fillText('LO QUE MÁS TRABAJASTE', W / 2, y); if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.font = `700 36px ${FONT}`;
    const ws = r.topMuscles.map(t => ctx.measureText(t.name).width + 86), tot = ws.reduce((a, b) => a + b, 0) + 18 * (ws.length - 1);
    let sc = Math.min(1, (W - 100) / tot), x = (W - tot * sc) / 2; y += 34;
    ctx.save(); ctx.translate(0, 0);
    r.topMuscles.forEach((t, i) => {
      const w = ws[i] * sc; ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(ctx, x, y, w, 76, 38); ctx.fill();
      ctx.fillStyle = heatColor(Math.max(0.55, t.value), true); ctx.beginPath(); ctx.arc(x + 38 * sc, y + 38, 13, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = `700 ${Math.round(36 * sc)}px ${FONT}`; ctx.fillText(t.name, x + 64 * sc, y + 50); x += w + 18 * sc;
    });
    ctx.restore(); ctx.textAlign = 'center'; y += 76 + 62;
  } else if (r.favouritePlan) {
    ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.font = `700 28px ${FONT}`; if ('letterSpacing' in ctx) ctx.letterSpacing = '5px'; ctx.fillText('TU PLAN FAVORITO', W / 2, y); if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    fit(ctx, r.favouritePlan.name, 800, W - 200, 70); ctx.fillStyle = '#fff'; ctx.fillText(r.favouritePlan.name, W / 2, y + 78); y += 78 + 50;
  }
  // racha
  if (r.currentStreak >= 1) {
    const label = `${r.currentStreak} ${r.currentStreak === 1 ? 'semana' : 'semanas'} de racha`;
    ctx.font = `700 40px ${FONT}`; const tw = ctx.measureText(label).width, fw = 66, total = fw + 20 + tw, x0 = (W - total) / 2;
    flame(ctx, x0 + fw / 2, y + 6, 86, light, null);
    const n = String(r.currentStreak); ctx.fillStyle = mix(accent, '#000', 0.55); ctx.textAlign = 'center'; ctx.font = `800 ${n.length > 1 ? 30 : 40}px ${FONT}`; ctx.fillText(n, x0 + fw / 2 + 2, y + 24);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = `700 40px ${FONT}`; ctx.fillText(label, x0 + fw + 20, y + 22); ctx.textAlign = 'center'; y += 104;
  }
  // frase
  ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.font = `600 42px ${FONT}`;
  const lines = wrap(ctx, recapMessage(r, name), W - 170).slice(0, 3);
  const msgY = Math.min(y + 20, 1210 - (lines.length - 1) * 56);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, msgY + i * 56));
  // pie
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = `700 28px ${FONT}`; if ('letterSpacing' in ctx) ctx.letterSpacing = '4px'; ctx.fillText('ENTRENA · ANITA', W / 2, H - 46); if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  return cv;
}

// Compartir como PNG: hoja de compartir con archivo si el navegador lo permite; si no, descarga.
export async function shareRecap(cv, filename, title) {
  const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
  if (!blob) throw new Error('No se pudo crear la imagen');
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'download';
}
