// Fotos de las sesiones (selfie opcional). Se guardan SOLO en este dispositivo, en IndexedDB (no en localStorage ni en el respaldo JSON).
// Por sesión (id de la entrada del historial) se guarda: un JPEG de ~1080 px (calidad 0,8) y una miniatura de 200 px.
// Si IndexedDB no existe o falla (modo privado), `available()` da false y la app esconde el botón.
const DB = 'ptw.photos', STORE = 'photos', FULL_PX = 1080, THUMB_PX = 200, QUALITY = 0.8;

let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    try {
      if (!window.indexedDB) return rej(new Error('sin IndexedDB'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error || new Error('IndexedDB falló'));
      r.onblocked = () => rej(new Error('IndexedDB bloqueada'));
    } catch (e) { rej(e); }
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
const tx = (mode, fn) => open().then(db => new Promise((res, rej) => {
  const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE));
  t.oncomplete = () => res(q ? q.result : undefined);
  t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
}));

let okCache = null;
// ¿Se pueden guardar fotos aquí? (probado una vez: abre la base de datos)
export function available() {
  if (!okCache) okCache = open().then(() => true, () => false);
  return okCache;
}

// Escala `img` (cover) a un lienzo w×h y devuelve un JPEG
function toJPEG(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.drawImage(img, (w - img.naturalWidth * s) / 2, (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('No se pudo comprimir la foto'))), 'image/jpeg', QUALITY));
}
export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Imagen no válida')); i.src = src; });
}

// Guarda la foto de una sesión: `file` (File/Blob de <input capture>). Sin recorte: solo se reduce a ~1080 px en el lado largo.
export async function putPhoto(id, file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url), k = Math.min(1, FULL_PX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const full = await toJPEG(img, w, h);
    const ts = THUMB_PX / Math.min(w, h) , tw = Math.round(Math.max(THUMB_PX, w * ts)), th = Math.round(Math.max(THUMB_PX, h * ts));
    const thumb = await toJPEG(img, tw, th);
    await tx('readwrite', s => s.put({ id, full, thumb, w, h, ts: Date.now() }));
    return true;
  } finally { URL.revokeObjectURL(url); }
}
export const getPhoto = id => tx('readonly', s => s.get(id)).then(r => r || null);
export const deletePhoto = id => tx('readwrite', s => s.delete(id));
export const photoIds = () => tx('readonly', s => s.getAllKeys());
// Borra fotos de sesiones que ya no existen en el historial (solo las de más de 30 días: por si se importó un respaldo antiguo)
export async function prune(keepIds) {
  const keep = new Set(keepIds), all = await tx('readonly', s => s.getAll());
  const old = (all || []).filter(r => !keep.has(r.id) && Date.now() - (r.ts || 0) > 30 * 864e5);
  for (const r of old) await deletePhoto(r.id);
  return old.length;
}
