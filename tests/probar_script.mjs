// Prueba del Apps Script (apps-script/Codigo.gs) en Node, con Sheets y Drive
// simulados. Apps Script no corre fuera de Google: esto comprueba la lógica
// (upsert por ID, fotos sin duplicar, correcciones, ítems quitados, avance),
// no las fórmulas de Sheets, que hay que revisar en la planilla real.
//
// Uso: node tests/probar_script.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { partes } from '../js/sync.js';
import { COLUMNAS, FICHAS, camposDe } from '../js/fichas.js';
import { bloqueTipos } from '../tools/generar_columnas.mjs';

const gs = readFileSync(new URL('../apps-script/Codigo.gs', import.meta.url), 'utf8');

// ---------- Columnas: app y script deben coincidir ----------
assert.ok(gs.includes(bloqueTipos()), 'Codigo.gs desactualizado: corre node tools/generar_columnas.mjs');
for (const ficha of FICHAS) {
  const campos = camposDe(ficha).map((k) => k.f);
  assert.equal(new Set(campos).size, campos.length, `campos repetidos en ${ficha.id}`);
}

// ---------- Simulación mínima de Sheets ----------
const colNum = (L) => [...L].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const cadena = (obj) => new Proxy(obj, { get: (t, k) => (k in t ? t[k] : () => cadena(obj)) });

class Hoja {
  constructor(nombre) { this.nombre = nombre; this.celdas = []; }
  getName() { return this.nombre; }
  setName(n) { this.nombre = n; return this; }
  celda(r, c) { this.celdas[r] ??= []; return (this.celdas[r][c] ??= { v: '' }); }
  getLastColumn() { return Math.max(0, ...Array.from(this.celdas, (f) => (f || []).reduce((m, x, i) => (x && x.v !== '' ? i : m), 0))); }
  getLastRow() {
    for (let r = this.celdas.length - 1; r >= 1; r--) if ((this.celdas[r] || []).some((x) => x && (x.v !== '' || x.f))) return r;
    return 0;
  }
  getRange(a, b, nr = 1, nc = 1) {
    if (typeof a === 'string') {
      const [ini, fin] = a.split(':');
      const p = (s) => { const m = s.match(/([A-Z]+)(\d+)/); return [Number(m[2]), colNum(m[1])]; };
      const [r1, c1] = p(ini); const [r2, c2] = fin ? p(fin) : [r1, c1];
      return this.rango(r1, c1, r2 - r1 + 1, c2 - c1 + 1);
    }
    return this.rango(a, b, nr, nc);
  }
  rango(r, c, nr, nc) {
    const h = this;
    const todas = (fn) => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) fn(h.celda(r + i, c + j), i, j); };
    return cadena({
      setValues(vals) { todas((x, i, j) => { x.v = vals[i][j]; x.rt = null; x.f = null; }); return this; },
      setValue(v) { todas((x) => { x.v = v; }); return this; },
      clearContent() { todas((x) => { x.v = ''; x.rt = null; }); return this; },
      setFormula(f) { todas((x) => { x.f = f; }); return this; },
      setFormulas(fs) { todas((x, i, j) => { x.f = fs[i][j]; }); return this; },
      getValues() { const out = []; for (let i = 0; i < nr; i++) { out.push([]); for (let j = 0; j < nc; j++) out[i].push(h.celda(r + i, c + j).v); } return out; },
      setNumberFormat(fmt) { todas((x) => { x.fmt = fmt; }); return this; },
      setRichTextValue(rt) { todas((x) => { x.v = rt.text; x.rt = rt; }); return this; },
      getRichTextValue() { const x = h.celda(r, c); return x.rt ? { getLinkUrl: () => x.rt.url } : null; },
      createTextFinder(t) {
        return cadena({ findNext() {
          for (let i = 0; i < nr; i++) if (String(h.celda(r + i, c).v) === t) return { getRow: () => r + i };
          return null;
        } });
      },
    });
  }
  deleteRow(r) { this.celdas.splice(r, 1); }
  clear() { this.celdas = []; }
  setFrozenRows() {}
  setConditionalFormatRules() {}
  setColumnWidths() {}
  setColumnWidth() {}
  fila(r, cols) { return Object.fromEntries(cols.map(([, campo], i) => [campo, this.celda(r, i + 1).v])); }
}

const hojas = [new Hoja('Hoja 1')];
const ss = cadena({
  getSheetByName: (n) => hojas.find((h) => h.nombre === n) || null,
  getSheets: () => hojas,
  insertSheet: (n, i) => { const h = new Hoja(n); if (i === 0) hojas.unshift(h); else hojas.push(h); return h; },
  getName: () => 'BD prueba', getUrl: () => 'https://planilla', getId: () => 'PLANILLA',
});

// ---------- Simulación mínima de Drive ----------
let nid = 0;
const archivos = {};
const it = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
function carpeta(nombre, padre = null) {
  const c = {
    id: 'carpeta' + ++nid, nombre, hijos: [], padre,
    getId: () => c.id, getName: () => c.nombre,
    getFoldersByName: (n) => it(c.hijos.filter((h) => h.nombre === n)),
    createFolder: (n) => { const h = carpeta(n, c); c.hijos.push(h); return h; },
    getFilesByName: (n) => it(Object.values(archivos).filter((f) => f.padre === c && f.nombre === n && !f.papelera)),
    createFile: (blob) => archivo(blob.nombre, blob.bytes.length, c),
  };
  return c;
}
function archivo(nombre, tam, padre) {
  const id = 'archivo-' + String(++nid).padStart(30, '0');
  const f = archivos[id] = {
    id, nombre, tam, padre, papelera: false,
    getId: () => id, getName: () => f.nombre, setName: (n) => { f.nombre = n; }, getSize: () => f.tam,
    getUrl: () => `https://drive.google.com/file/d/${id}/view`, getParents: () => it([f.padre]),
    moveTo: (c) => { f.padre = c; }, setTrashed: (v) => { f.papelera = v; }, isTrashed: () => f.papelera,
  };
  return f;
}
const raiz = carpeta('BD Estudio de suelo');
const contexto = {
  SpreadsheetApp: {
    getActiveSpreadsheet: () => ss, openById: () => ss,
    newRichTextValue: () => { const rt = {}; const b = { setText: (t) => { rt.text = t; return b; }, setLinkUrl: (u) => { rt.url = u; return b; }, build: () => rt }; return b; },
    newConditionalFormatRule: () => cadena({ build: () => ({}) }),
  },
  DriveApp: {
    getFileById: (id) => (id === 'PLANILLA' ? { getParents: () => it([raiz]) } : archivos[id]),
    getFolderById: () => raiz,
  },
  Utilities: {
    base64Decode: (s) => [...Buffer.from(s, 'base64')],
    newBlob: (bytes, tipo, nombre) => ({ bytes, nombre }),
    formatDate: (d) => d.toISOString().replace('T', ' ').slice(0, 19),
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  PropertiesService: { getDocumentProperties: () => { const p = (contexto.__props ??= {}); return { getProperty: (k) => p[k] ?? null, setProperty: (k, v) => { p[k] = v; } }; } },
  ContentService: { createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }), MimeType: { JSON: 'json' } },
};
vm.createContext(contexto);
vm.runInContext(gs, contexto);

// La hoja Calicatas ya existía con títulos de una versión anterior (con las
// columnas de pendiente) y sin datos: al sincronizar se reescriben los títulos.
{
  const vieja = new Hoja('Calicatas');
  hojas.push(vieja);
  const titulos = COLUMNAS.calicata.map(([t]) => t);
  titulos.splice(8, 0, 'Pendiente (%)', 'Clase de pendiente');
  titulos.forEach((t, i) => { vieja.celda(1, i + 1).v = t; });
}
const enviar = (reg) => partes(reg).map((p) => {
  const r = contexto.doPost({ parameter: { data: JSON.stringify({ tipo: 'suelo_santiago_solar', version_app: 'test', parte: p }) } });
  assert.equal(r.status, 'ok', r.mensaje);
  return r;
});
const img = (txt) => ({ dataUrl: 'data:image/jpeg;base64,' + Buffer.from(txt).toString('base64'), tomada: '2026-12-14T10:00:00Z' });
const hoja = (n) => hojas.find((h) => h.nombre === n);
const filas = (n, tipo) => { const h = hoja(n); const out = []; for (let r = 2; r <= h.getLastRow(); r++) out.push(h.fila(r, COLUMNAS[tipo])); return out; };
const vivas = () => Object.values(archivos).filter((f) => !f.papelera);

// ---------- Calicata (sin horizontes: van en su propia ficha) ----------
const calicata = {
  ficha: 'calicata', record_id: 'rec-1', fecha_creacion: '2026-12-14T13:00:00Z', calicata: '12', uh: 'UH-07', fecha: '2026-12-14',
  evaluador: 'NICOLÁS CALDERÓN', utm_este: 336000, utm_norte: 6286000, huso: '19S', latitud: -33.5, longitud: -70.7, precision_m: 5,
  altitud: 520, tipo_erosion: ['Laminar', 'Regueros'], limitante: 'Roca',
  fotos: { foto_entorno: { ...img('entorno'), nombre: 'C12_20261214_Calicata_Entorno.jpg' },
    foto_limitante: { ...img('limitante'), nombre: 'C12_20261214_Calicata_Limitante.jpg' } },
};
enviar(calicata);
enviar(calicata); // reenvío: no debe duplicar nada
let cal = filas('Calicatas', 'calicata');
assert.deepEqual(hoja('Calicatas').getRange(1, 1, 1, COLUMNAS.calicata.length + 2).getValues()[0],
  [...COLUMNAS.calicata.map(([t]) => t), '', ''], 'títulos reescritos sin las columnas de pendiente');
assert.equal(cal.length, 1);
assert.equal(cal[0].tipo_erosion, 'Laminar, Regueros');
assert.equal(cal[0].foto_entorno, 'C12_20261214_Calicata_Entorno.jpg');
const carpetaCal = raiz.hijos[0].hijos.find((c) => c.nombre === 'Calicata 12 - NICOLÁS CALDERÓN');
assert.ok(carpetaCal, 'carpeta Fotografías/Calicata 12 - Evaluador');
assert.ok(carpetaCal.hijos.find((c) => c.nombre === 'Descripción'), 'subcarpeta Descripción');

// Corrección: ya no hay limitante → la foto va a la papelera.
const corregida = structuredClone(calicata);
corregida.limitante = 'Sin limitante';
delete corregida.fotos.foto_limitante;
enviar(corregida);
cal = filas('Calicatas', 'calicata');
assert.equal(cal.length, 1);
assert.equal(cal[0].limitante, 'Sin limitante');
assert.equal(cal[0].foto_limitante, '', 'la columna de la foto de limitante queda vacía');
assert.equal(vivas().length, 1);

// Corrección que solo renombra (misma imagen): se reutiliza el archivo.
const renombrada = structuredClone(corregida);
renombrada.fotos.foto_entorno.nombre = 'C12_20261215_Calicata_Entorno.jpg';
const antes = vivas().map((f) => f.id).sort();
enviar(renombrada);
assert.deepEqual(vivas().map((f) => f.id).sort(), antes, 'misma imagen: no se sube otra');
assert.ok(vivas().some((f) => f.nombre === 'C12_20261215_Calicata_Entorno.jpg'));

// ---------- Horizontes: dos personas registran horizontes de la misma calicata ----------
const hzReg = (id, quien, lista) => ({
  ficha: 'horizontes', record_id: id, calicata: '12', uh: 'UH-07', fecha: '2026-12-14', evaluador: quien,
  utm_este: 336000, utm_norte: 6286000, n_horizontes: 4,
  fotos: { foto_perfil: { ...img('perfil ' + id), nombre: `C12_20261214_Horizontes-${id}_Perfil.jpg` } },
  horizontes: lista.map((d, i) => ({
    item_id: id + '-h' + i, orden: i + 1, designacion: d, prof_inicio: i * 10, prof_fin: i * 10 + 10, raices_diametro: ['Finas (1–2 mm)'],
    fotos: { foto_detalle: { ...img('detalle ' + id + d), nombre: `C12_20261214_Horizontes_${d}_Detalle.jpg` } },
  })),
});
const hz1 = hzReg('rh-1', 'NICOLÁS CALDERÓN', ['O', 'A1']);
enviar(hz1);
enviar(hzReg('rh-2', 'SABINA MADARIAGA', ['A2', 'B']));
assert.equal(filas('Registro horizontes', 'horizontes').length, 2);
assert.equal(filas('Registro horizontes', 'horizontes')[1].evaluador, 'SABINA MADARIAGA');
let hz = filas('Horizontes', 'horizonte');
assert.deepEqual(hz.map((h) => h.designacion), ['O', 'A1', 'A2', 'B']);
assert.ok(hz.every((h) => h.calicata === '12'), 'todos los horizontes quedan asociados a la calicata 12');
assert.equal(vivas().length, 1 + 2 + 4, 'entorno + 2 perfiles + 4 detalles');

// Corrección del primer registro: se quita A1 → su fila se borra y su foto va a la papelera.
const hz1b = structuredClone(hz1);
hz1b.horizontes = hz1b.horizontes.slice(0, 1);
enviar(hz1b);
hz = filas('Horizontes', 'horizonte');
assert.deepEqual(hz.map((h) => h.designacion), ['O', 'A2', 'B'], 'solo se borra A1, los de la otra persona quedan');
assert.equal(vivas().length, 6);

// ---------- Muestras (MA y MI en un registro, extracción común) ----------
enviar({ ficha: 'muestra', record_id: 'rec-2', calicata: '12', uh: 'UH-07', fecha: '2026-12-14', hora: '10:30',
  muestras: ['Análisis químico (MA)', 'Inalterada / densidad con cilindro (MI)'], codigo_ma: 'UH-07-12-MA', codigo_mi: 'UH-07-12-MI',
  profundidad_real: 40,
  fotos: { foto_ma: { ...img('ma'), nombre: 'ma.jpg' }, foto_mi: { ...img('mi'), nombre: 'mi.jpg' } } });
const mu = filas('Muestras', 'muestra');
assert.equal(mu.length, 1);
assert.match(mu[0].muestras, /Análisis químico \(MA\), Inalterada/);
assert.equal(mu[0].codigo_mi, 'UH-07-12-MI');
assert.equal(mu[0].foto_mi, 'mi.jpg');

// ---------- Humedad y raíces ----------
enviar({ ficha: 'humedad', record_id: 'rec-3', calicata: '12', uh: 'UH-07', sector: 'Q', fecha: '2026-12-20', fecha_calicata: '2026-12-14',
  dias_desde_calicata: 6, fotos: {},
  mediciones: [{ item_id: 'm1', orden: 1, profundidad: 20, realizada: 'Sí (MR-S)', rep1: 10, rep2: 12, promedio: 11, motivo: [],
    fotos: { foto_medicion: { ...img('hum'), nombre: 'h.jpg' } } }] });
enviar({ ficha: 'raices', record_id: 'rec-4', codigo_individuo: 'IND-5', codigo_evaluacion: 'RZ-20261214-IND-5', uh: 'UH-07', fecha: '2026-12-14',
  fotos: { foto_individuo: { ...img('ind'), nombre: 'i.jpg' }, foto_raices: { ...img('rai'), nombre: 'r.jpg' } } });
assert.equal(filas('Mediciones humedad', 'medicion_humedad')[0].promedio, 11);
assert.equal(filas('Raíces', 'raices')[0].codigo_individuo, 'IND-5');
assert.ok(raiz.hijos[0].hijos.find((c) => c.nombre === 'Raíces').hijos[0].nombre === '20261214_UH-07');

// ---------- Hoja con datos y títulos viejos: no se mueve nada, lo nuevo va al final ----------
{
  const h = hoja('Raíces');
  const n = h.getLastColumn();
  // Simula una columna obsoleta en medio: se renombra el título de la 3.ª columna.
  const viejo = h.celda(1, 3).v;
  h.celda(1, 3).v = 'Campo eliminado';
  h.celda(2, 3).v = 'dato antiguo';
  enviar({ ficha: 'raices', record_id: 'rec-4', codigo_individuo: 'IND-5', codigo_evaluacion: 'RZ-20261214-IND-5', uh: 'UH-07', fecha: '2026-12-15',
    fotos: { foto_individuo: { ...img('ind'), nombre: 'i.jpg' }, foto_raices: { ...img('rai'), nombre: 'r.jpg' } } });
  assert.equal(h.celda(2, 3).v, 'dato antiguo', 'la columna obsoleta conserva su dato');
  assert.equal(h.celda(1, n + 1).v, viejo, 'el título que faltaba se agrega al final');
  assert.equal(h.getLastRow(), 2, 'sigue siendo una sola fila (upsert)');
}

// ---------- Avance ----------
const av = hoja('Avance');
assert.ok(av, 'hoja Avance');
assert.equal(hojas[0].nombre, 'Avance', 'Avance va primero');
assert.equal(av.celda(9, 1).v, '1');
assert.equal(av.celda(9, 1).fmt, '@');
assert.equal(av.celda(8, 5).v, 'Número de horizontes', 'el n.º de horizontes lo cuenta la planilla');
const f12 = av.celda(8 + 12, 4).f;
assert.equal(f12, "=COUNTIF('Calicatas'!A2:A,$A20)");
assert.equal(av.celda(8 + 12, 5).f, "=COUNTUNIQUEIFS('Horizontes'!O2:O,'Horizontes'!A2:A,$A20)");
assert.match(av.celda(8 + 12, 11).f, /TEXTJOIN\(", ",TRUE,UNIQUE\(FILTER\('Registro horizontes'!D2:D,'Registro horizontes'!A2:A&""=\$A20&""\)\)\)/);
assert.match(av.celda(8 + 12, 12).f, /^=COUNTIFS\('Registro horizontes'!A2:A,\$A20,'Registro horizontes'!G2:G,"<>"\)$/);
assert.match(av.celda(8 + 12, 6).f, /COUNTIFS\('Muestras'!A2:A,\$A20,'Muestras'!C2:C,"\*Análisis químico\*"\)/);

// ---------- Errores claros ----------
const malo = contexto.doPost({ parameter: { data: JSON.stringify({ tipo: 'otro' }) } });
assert.equal(malo.status, 'error');
console.log('✅ Apps Script: todas las pruebas pasaron');
console.log('   Hojas:', hojas.map((h) => h.nombre).join(' · '));
