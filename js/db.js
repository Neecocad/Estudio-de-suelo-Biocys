// Almacenamiento offline con IndexedDB (la "base de datos" interna del navegador).
// Un solo almacén, `registros`: una fila por registro de cualquiera de las
// cinco fichas (campo `ficha`: calicata, horizontes, muestra, humedad o raices). Los
// horizontes y las mediciones de humedad viajan DENTRO de su registro.
// Las fotos se guardan en base64 hasta que se sincronizan (y después también,
// para poder descargarlas o corregir el registro).

const DB_NAME = 'suelo-santiago-solar';
const DB_VERSION = 1;
const STORE = 'registros';

let _db = null;

function open() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        s.createIndex('sincronizado', 'sincronizado', { unique: false });
        s.createIndex('record_id', 'record_id', { unique: true });
      }
    };
    req.onsuccess = (e) => { _db = e.target.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}

function tx(mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(req ? req.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      })
  );
}

export function addRegistro(reg) {
  const now = new Date().toISOString();
  reg.fecha_creacion = now;
  reg.fecha_ultima_modificacion = now;
  reg.sincronizado = 0;
  return tx('readwrite', (s) => s.add(reg));
}

export function updateRegistro(reg) {
  reg.fecha_ultima_modificacion = new Date().toISOString();
  return tx('readwrite', (s) => s.put(reg));
}

export function deleteRegistro(id) {
  return tx('readwrite', (s) => s.delete(id));
}

export function getRegistro(id) {
  return tx('readonly', (s) => s.get(id));
}

export function getRegistros() {
  return tx('readonly', (s) => s.getAll()).then((r) => r || []);
}

// ---------- Lectura liviana (para que el iPhone no se quede sin memoria) ----------
// Cada registro guarda sus fotos en alta resolución DOS veces (con y sin
// etiqueta). Cargar todos a la vez (getAll) puede ocupar cientos de MB y en
// iPhone Safari cierra la página y la vuelve a abrir. Estas funciones recorren
// los registros de a uno y se quedan solo con lo que se necesita.

// Recorre los registros con un cursor: `fn(reg)` devuelve lo que se guarda
// (o undefined para omitirlo). El registro completo se libera enseguida.
export function recorrer(fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const out = [];
    const t = db.transaction(STORE, 'readonly');
    const req = t.objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return;
      const x = fn(c.value);
      if (x !== undefined) out.push(x);
      c.continue();
    };
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
  }));
}

// IDs de los registros pendientes de sincronizar, en orden de creación.
export function idsPendientes() {
  return tx('readonly', (s) => s.index('sincronizado').getAllKeys(IDBKeyRange.only(0)))
    .then((ids) => (ids || []).sort((a, b) => a - b));
}

// Guarda la miniatura sin pisar otros cambios (lee y escribe en la misma
// transacción: no puede deshacer, p. ej., la marca de «sincronizado»).
export function guardarMiniatura(id, miniatura) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(STORE, 'readwrite');
    const st = t.objectStore(STORE);
    const req = st.get(id);
    req.onsuccess = () => { if (req.result) { req.result.miniatura = miniatura; st.put(req.result); } };
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  }));
}
