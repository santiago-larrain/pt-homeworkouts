// Tarjeta para compartir: la foto de la sesión (recorte tipo «cover») con un panel degradado abajo con el plan, fecha, duración,
// calorías, efecto del entrenamiento (barras), racha y el nombre de la app. 1080×1350 PNG, dibujada en un <canvas>. Nada sale del dispositivo.
import { effectLabel } from './effect.js';
import { loadImage } from './photos.js';

export const CARD_W = 1080, CARD_H = 1350;
const FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';

function fit(g, text, maxW, size, weight) {
  let s = size; g.font = `${weight} ${s}px ${FONT}`;
  while (g.measureText(text).width > maxW && s > 34) { s -= 2; g.font = `${weight} ${s}px ${FONT}`; }
  return s;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const clock = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;

// d: { planName, date (ISO), secs, kcal (número o null), effect {str, aer} | null, streak (semanas), accent (#hex), appName }
export async function composeCard(photoBlob, d) {
  const c = document.createElement('canvas'); c.width = CARD_W; c.height = CARD_H;
  const g = c.getContext('2d'), accent = d.accent || '#FF6E9C';
  g.fillStyle = '#14101A'; g.fillRect(0, 0, CARD_W, CARD_H);
  if (photoBlob) {
    const url = URL.createObjectURL(photoBlob);
    try {
      const img = await loadImage(url), s = Math.max(CARD_W / img.naturalWidth, CARD_H / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      g.drawImage(img, (CARD_W - w) / 2, (CARD_H - h) * 0.4, w, h);   // recorte un poco hacia arriba: la cara suele quedar en el tercio superior
    } finally { URL.revokeObjectURL(url); }
  }
  // panel inferior
  const top = 760, grad = g.createLinearGradient(0, top, 0, CARD_H);
  grad.addColorStop(0, 'rgba(12,8,16,0)'); grad.addColorStop(0.42, 'rgba(12,8,16,.82)'); grad.addColorStop(1, 'rgba(12,8,16,.96)');
  g.fillStyle = grad; g.fillRect(0, top, CARD_W, CARD_H - top);
  const X = 72, W = CARD_W - X * 2;
  g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  const size = fit(g, d.planName || 'Entrenamiento', W, 78, 800);
  g.fillText(d.planName || 'Entrenamiento', X, 905);
  const when = new Date(d.date).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  g.font = `500 36px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.72)';
  g.fillText(when.charAt(0).toUpperCase() + when.slice(1), X, 905 + 14 + Math.round(size * 0.55));
  // cifras
  const stats = [[clock(d.secs || 0), 'Duración']];
  if (d.kcal != null && d.kcal >= 3) stats.push([`≈ ${d.kcal}`, 'kcal']);
  if (d.streak >= 2) stats.push([`${d.streak}`, 'semanas seguidas']);
  let x = X; const y0 = 1055;
  stats.forEach(([v, l], i) => {
    g.fillStyle = '#fff'; g.font = `800 62px ${FONT}`; g.fillText(v, x, y0);
    const vw = g.measureText(v).width;
    g.fillStyle = 'rgba(255,255,255,.62)'; g.font = `500 28px ${FONT}`; g.fillText(l, x, y0 + 40);
    const lw = g.measureText(l).width;
    x += Math.max(vw, lw) + 64;
    if (i < stats.length - 1) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x - 32, y0 - 50, 2, 86); }
  });
  // efecto del entrenamiento
  if (d.effect) {
    [['Fuerza', d.effect.str], ['Cardio', d.effect.aer]].forEach(([name, v], k) => {
      const y = 1170 + k * 54, bx = X + 150, bw = 400, bh = 16;
      g.fillStyle = 'rgba(255,255,255,.78)'; g.font = `600 30px ${FONT}`; g.fillText(name, X, y + 8);
      g.fillStyle = 'rgba(255,255,255,.18)'; roundRect(g, bx, y - 12, bw, bh, 8); g.fill();
      if (v > 0) { g.fillStyle = accent; roundRect(g, bx, y - 12, Math.max(bh, bw * v / 5), bh, 8); g.fill(); }
      g.fillStyle = '#fff'; g.font = `700 30px ${FONT}`; const t = v.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); g.fillText(t, bx + bw + 24, y + 8);
      g.fillStyle = 'rgba(255,255,255,.66)'; g.font = `500 28px ${FONT}`; g.fillText(effectLabel(v), bx + bw + 24 + g.measureText(t).width + 14, y + 8);
    });
  }
  // marca
  g.fillStyle = accent; g.font = `800 30px ${FONT}`; g.textAlign = 'right';
  g.fillText(d.appName || 'Entrena', CARD_W - X, 1296); g.textAlign = 'left';
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('No se pudo crear la imagen'))), 'image/png'));
}
