// Recetario privado (v1.29): un archivo JSON (`format: 'ptw-recetario'`) que se importa una vez en el teléfono.
// Vive SOLO en IndexedDB de este dispositivo (son libros con derechos de autor: nunca van al repositorio público).
// localStorage no alcanza (≈ 6–7 MB con las fotos); IndexedDB sí. En el estado solo queda un resumen: settings.recipePack.
const DB = 'ptw-recipes', STORE = 'pack', KEY = 'pack';
let mem = null; // copia en memoria del pack ya leído

function open() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in self)) return rej(new Error('Este navegador no permite guardar el recetario.'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error || new Error('No se pudo abrir el almacenamiento.'));
  });
}
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), st = t.objectStore(STORE), q = fn(st);
    t.oncomplete = () => { db.close(); res(q && 'result' in q ? q.result : undefined); };
    t.onerror = t.onabort = () => { db.close(); rej(t.error || new Error('No se pudo guardar.')); };
  });
};

// valida la forma mínima y devuelve el pack limpio (o lanza un Error con un mensaje para la usuaria)
export function validatePack(d) {
  if (!d || d.format !== 'ptw-recetario' || !Array.isArray(d.recipes) || !Array.isArray(d.books)) throw new Error('Ese archivo no es un recetario de Entrena.');
  const recipes = d.recipes.filter(r => r && typeof r.id === 'string' && typeof r.name === 'string' && Array.isArray(r.ingredients));
  if (!recipes.length) throw new Error('El recetario no tiene recetas.');
  return { format: d.format, version: d.version || 1, books: d.books, recipes };
}

export async function loadPack() {
  if (mem) return mem;
  try { mem = (await tx('readonly', st => st.get(KEY))) || null; } catch (e) { mem = null; }
  return mem;
}
export async function savePack(d) { const p = validatePack(d); await tx('readwrite', st => st.put(p, KEY)); mem = p; return p; }
export async function deletePack() { await tx('readwrite', st => st.delete(KEY)); mem = null; }
export const packNow = () => mem; // lo que ya está en memoria (para pintar sin esperar)

// resumen para el estado (sin fotos ni textos)
export const packSummary = p => ({ n: p.recipes.length, books: p.books.map(b => ({ id: b.id, title: b.title, n: p.recipes.filter(r => r.book === b.id).length })), at: new Date().toISOString() });
