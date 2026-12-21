// Gestos que siguen al dedo, al estilo de iOS (v1.33):
//  · deslizar desde el borde izquierdo para volver atrás (la vista anterior asoma debajo);
//  · arrastrar una hoja hacia abajo para cerrarla;
//  · dentro de una hoja con «Atrás», deslizar desde el borde izquierdo para volver.
// Solo eventos táctiles: el primer touchmove decide la dirección y, si el gesto es nuestro,
// se cancela el desplazamiento nativo desde ese mismo evento (en iOS, más tarde ya no se puede).

const EDGE = 28;          // px desde el borde izquierdo donde empieza «volver»
const COMMIT = 0.5;       // fracción del ancho / alto que basta para completar
const FLICK = 0.4;        // px/ms: un movimiento rápido completa aunque sea corto
const DUR = 260;          // ms de la animación final
const EASE = 'cubic-bezier(.2,.85,.25,1)';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const dur = () => (reduced() ? 120 : DUR);

// velocidad con las últimas muestras (≈ 80 ms)
function tracker() {
  const pts = [];
  return {
    add(v) { const t = performance.now(); pts.push([v, t]); while (pts.length > 2 && t - pts[0][1] > 80) pts.shift(); },
    vel() { if (pts.length < 2) return 0; const [a, ta] = pts[0], [b, tb] = pts[pts.length - 1]; return tb > ta ? (b - a) / (tb - ta) : 0; },
  };
}

function after(el, ms, fn) {
  let done = false;
  const end = () => { if (done) return; done = true; el.removeEventListener('transitionend', end); fn(); };
  el.addEventListener('transitionend', end); setTimeout(end, ms + 60);
}

// ── volver atrás en la pila de la pestaña
export function edgeBack({ root, canBack, under, commit }) {
  let g = null;
  root.addEventListener('touchstart', e => {
    g = null;
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    if (t.clientX > EDGE || !canBack()) return;
    g = { x: t.clientX, y: t.clientY, on: false, v: tracker() };
  }, { passive: true });

  root.addEventListener('touchmove', e => {
    if (!g) return;
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.on) {
      if (!dx && !dy) return;
      if (dx <= 0 || Math.abs(dy) > dx) { g = null; return; }
      const cur = root.firstElementChild; if (!cur) { g = null; return; }
      cur.classList.remove('anim-push', 'anim-pop');
      const und = under() || Object.assign(document.createElement('section'), { className: 'screen' });
      und.classList.remove('anim-push', 'anim-pop');
      und.classList.add('swipe-under'); und.setAttribute('aria-hidden', 'true');
      root.insertBefore(und, cur);
      if (und._sc != null) und.scrollTop = und._sc;
      const shade = Object.assign(document.createElement('div'), { className: 'swipe-shade' });
      root.insertBefore(shade, cur);
      cur.classList.add('swipe-top');
      Object.assign(g, { on: true, cur, und, shade, w: root.clientWidth });
    }
    if (e.cancelable) e.preventDefault();
    const x = Math.max(0, dx); g.dx = x; g.v.add(x);
    const p = Math.min(1, x / g.w);
    g.cur.style.transform = `translateX(${x}px)`;
    g.und.style.transform = `translateX(${-30 * (1 - p)}%)`;
    g.shade.style.opacity = String(1 - p);
  }, { passive: false });

  const end = () => {
    if (!g || !g.on) { g = null; return; }
    g.v.add(g.dx);   // si el dedo se detuvo antes de soltar, no cuenta como impulso
    const { cur, und, shade, w } = g, go = g.dx / w > COMMIT || (g.v.vel() > FLICK && g.dx > 24);
    g = null;
    const tr = `transform ${dur()}ms ${EASE}`;
    cur.style.transition = tr; und.style.transition = tr; shade.style.transition = `opacity ${dur()}ms ${EASE}`;
    requestAnimationFrame(() => {
      cur.style.transform = go ? `translateX(${w}px)` : 'translateX(0)';
      und.style.transform = go ? 'translateX(0)' : 'translateX(-30%)';
      shade.style.opacity = go ? '0' : '1';
    });
    after(cur, dur(), () => {
      if (go) { commit(); return; }   // commit vuelve a pintar #screens entero
      und.remove(); shade.remove();
      und.classList.remove('swipe-under'); und.removeAttribute('aria-hidden'); und.style.transform = und.style.transition = '';
      cur.classList.remove('swipe-top'); cur.style.transform = cur.style.transition = '';
    });
  };
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', end);
}

// ── hojas: arrastrar hacia abajo para cerrar; borde izquierdo para su «Atrás»
export function sheetDrag({ layer, close }) {
  let g = null;
  layer.addEventListener('touchstart', e => {
    g = null;
    if (e.touches.length !== 1 || !layer.classList.contains('show')) return;
    const sheet = e.target.closest('.sheet'); if (!sheet) return;
    const t = e.touches[0];
    if (e.target.closest('input[type="range"], .no-drag')) return;
    g = { sheet, x: t.clientX, y: t.clientY, top: sheet.scrollTop <= 0, edge: t.clientX - sheet.getBoundingClientRect().left <= EDGE, mode: null, v: tracker() };
  }, { passive: true });

  layer.addEventListener('touchmove', e => {
    if (!g) return;
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, { sheet } = g;
    if (!g.mode) {
      if (!dx && !dy) return;
      const backBtn = sheet.querySelector('.sheet-head .navbtn.back');
      if (g.top && dy > 0 && dy >= Math.abs(dx)) {
        g.mode = 'down'; g.h = sheet.offsetHeight; g.scrim = layer.querySelector('.scrim');
        sheet.style.transition = 'none'; if (g.scrim) g.scrim.style.transition = 'none';
      } else if (g.edge && backBtn && dx > 0 && dx > Math.abs(dy)) {
        g.mode = 'back'; g.btn = backBtn; g.w = sheet.clientWidth; sheet.classList.add('hdrag');
      } else { g = null; return; }
    }
    if (e.cancelable) e.preventDefault();
    if (g.mode === 'down') {
      const y = Math.max(0, dy); g.d = y; g.v.add(y);
      sheet.style.transform = `translateY(${y}px)`;
      if (g.scrim) g.scrim.style.opacity = String(Math.max(0, 1 - y / g.h));
    } else {
      const x = Math.max(0, dx); g.d = x; g.v.add(x);
      sheet.style.setProperty('--hx', `${x}px`);
      sheet.style.setProperty('--ho', String(Math.max(0.25, 1 - x / g.w)));
    }
  }, { passive: false });

  const end = () => {
    if (!g || !g.mode) { g = null; return; }
    const { sheet, mode } = g;
    g.v.add(g.d);
    if (mode === 'down') {
      const go = g.d / g.h > 0.25 || (g.v.vel() > FLICK && g.d > 24), scrim = g.scrim;
      g = null;
      // quitar el estilo en línea en el mismo cuadro: la transición parte desde donde quedó el dedo
      sheet.style.transition = ''; if (scrim) scrim.style.transition = '';
      if (go) close();
      sheet.style.transform = ''; if (scrim) scrim.style.opacity = '';
      return;
    }
    const go = g.d / g.w > COMMIT || (g.v.vel() > FLICK && g.d > 24), btn = g.btn;
    g = null;
    sheet.classList.add('hdrag-end');
    if (go) { sheet.style.setProperty('--hx', `${sheet.clientWidth}px`); sheet.style.setProperty('--ho', '0'); }
    else { sheet.style.setProperty('--hx', '0px'); sheet.style.setProperty('--ho', '1'); }
    setTimeout(() => {
      sheet.classList.remove('hdrag', 'hdrag-end'); sheet.style.removeProperty('--hx'); sheet.style.removeProperty('--ho');
      if (go) btn.click();
    }, go ? Math.round(dur() * 0.7) : dur());
  };
  layer.addEventListener('touchend', end);
  layer.addEventListener('touchcancel', end);
}
