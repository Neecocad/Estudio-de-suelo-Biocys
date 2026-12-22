// Sincronización con la planilla de Google Sheets a través del Web App de
// Apps Script (apps-script/Codigo.gs de este repo).
//
// Igual que en la ficha de colecta de semillas, se envía POR PARTES: mandar
// todo junto falla con muchas fotos (el paquete crece a decenas de MB y Apps
// Script corta por tiempo). Aquí una "parte" es:
//   - el registro principal (calicata, muestra, humedad o raíces) con sus fotos;
//   - cada horizonte o medición de humedad, con su foto, por separado.
// Si una parte falla, el registro queda Pendiente y en el próximo intento se
// envía solo lo que faltó (`partes_ok`). El script es idempotente: reenviar
// nunca duplica filas ni fotos.
import * as DB from './db.js';
import { FICHA } from './fichas.js';

// URL .../exec de la implementación del Apps Script publicada sobre la planilla
// del estudio de suelo (ver apps-script/COMO-INSTALAR.md). Al actualizar el
// script se edita esa misma implementación, así que esta URL no cambia.
const DEFAULT_URL = 'https://script.google.com/macros/s/AKfycbwA9PwJJfr9qNbM1bIjm2pTkbox0JulrGMhG1zvPj1tVFjMkarp-ioTW6R-auRz0xMsew/exec';

// Una URL escrita a mano en el celular tiene prioridad sobre DEFAULT_URL. La
// clave lleva versión: si algún día cambia la implementación, se sube el
// sufijo y todos los celulares vuelven a usar DEFAULT_URL sin tocar nada.
const URL_KEY = 'suelo-santiago-solar:sync-url-v1';

// Tiempo máximo de espera por parte (con mala señal es mejor cortar y seguir).
const TIEMPO_MAX_MS = 120000;

// Planilla «estudio de suelo» (lo que va entre /d/ y /edit en su URL), para el botón
// de descarga. Vacío = se oculta el botón hasta configurarla.
export const PLANILLA_ID = '1k1chXxp4f7sYph6sOtWFeCA55BSxOzntSQcPvPu8rDU';
export const URL_DESCARGA_PLANILLA = PLANILLA_ID ? `https://docs.google.com/spreadsheets/d/${PLANILLA_ID}/export?format=xlsx` : '';

export function getUrl() {
  try { return localStorage.getItem(URL_KEY) || DEFAULT_URL; } catch { return DEFAULT_URL; }
}

export function setUrl(url) {
  try {
    if (url.trim()) localStorage.setItem(URL_KEY, url.trim());
    else localStorage.removeItem(URL_KEY);
  } catch { /* sin almacenamiento: se usa DEFAULT_URL */ }
}

export function resetUrl() {
  try { localStorage.removeItem(URL_KEY); } catch { /* nada que borrar */ }
  return DEFAULT_URL;
}

// Valores planos para la planilla: listas de "varias" separadas por coma y el
// nombre de cada foto en su columna (el script lo convierte en enlace).
function plano(obj, fotos) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'fotos' || k === 'miniatura' || (v && typeof v === 'object' && !Array.isArray(v))) continue;
    if (Array.isArray(v) && v.length && typeof v[0] === 'object') continue; // ítems
    out[k] = Array.isArray(v) ? v.join(', ') : v;
  }
  for (const [f, foto] of Object.entries(fotos || {})) out[f] = foto.nombre;
  return out;
}

function soloImagenes(fotos) {
  return Object.fromEntries(Object.entries(fotos || {}).map(([f, foto]) => [f, { nombre: foto.nombre, dataUrl: foto.dataUrl }]));
}

// Partes de un registro, en orden: primero el principal y después sus ítems.
export function partes(reg) {
  const ficha = FICHA[reg.ficha];
  const carpeta = ficha.carpeta(reg);
  const control = { record_id: reg.record_id, fecha_creacion: reg.fecha_creacion };
  const lista = [{
    id: reg.record_id,
    tipo: reg.ficha,
    carpeta,
    datos: { ...plano(reg, reg.fotos), ...control },
    fotos: soloImagenes(reg.fotos),
    // Para que el script quite de la planilla los ítems borrados al corregir.
    hijos: ficha.repetible ? { tipo: ficha.repetible.tipo, ids: (reg[ficha.repetible.f] || []).map((it) => it.item_id) } : null,
  }];
  if (ficha.repetible) {
    for (const it of reg[ficha.repetible.f] || []) {
      lista.push({
        id: it.item_id,
        tipo: ficha.repetible.tipo,
        carpeta,
        datos: { calicata: reg.calicata, uh: reg.uh, fecha: reg.fecha, evaluador: reg.evaluador, ...plano(it, it.fotos), ...control },
        fotos: soloImagenes(it.fotos),
      });
    }
  }
  return lista;
}

// Cuerpo del envío. Las fotos (base64) son casi todo el tamaño: en base64 solo
// «+», «/» y «=» necesitan codificarse, así que se reemplazan directamente en
// vez de pasar varios MB por encodeURIComponent (menos copias en memoria).
function cuerpo(parte, versionApp) {
  const fotos = parte.fotos || {};
  const sinFotos = { ...parte, fotos: Object.fromEntries(Object.keys(fotos).map((f) => [f, { nombre: fotos[f].nombre, dataUrl: `@@FOTO_${f}@@` }])) };
  let texto = encodeURIComponent(JSON.stringify({ tipo: 'suelo_santiago_solar', version_app: versionApp, parte: sinFotos }));
  for (const f of Object.keys(fotos)) {
    const marca = encodeURIComponent(`@@FOTO_${f}@@`);
    const b64 = (fotos[f].dataUrl || '').replace(/[+/=:;,]/g, (c) => ({ '+': '%2B', '/': '%2F', '=': '%3D', ':': '%3A', ';': '%3B', ',': '%2C' }[c]));
    texto = texto.replace(marca, () => b64);
  }
  return 'data=' + texto;
}

async function enviarParte(url, parte, versionApp) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), TIEMPO_MAX_MS);
  let resp;
  try {
    // Formulario simple (x-www-form-urlencoded): el navegador lo envía sin la
    // consulta previa (CORS "preflight") que Apps Script no sabe responder.
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: cuerpo(parte, versionApp),
      signal: control.signal,
    });
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? 'Tiempo de espera agotado (señal débil)' : 'Sin conexión con el servidor');
  } finally {
    clearTimeout(reloj);
  }
  let data;
  try {
    data = await resp.json();
  } catch {
    throw new Error('Respuesta no válida (¿la implementación tiene acceso "Cualquier persona"?)');
  }
  // Apps Script responde 200 aun con error: hay que mirar `status`.
  if (data.status !== 'ok') throw new Error(data.mensaje || 'Error del servidor');
  return data;
}

// Envía todos los registros pendientes, uno por uno y parte por parte.
// onProgreso(n, total, texto) se llama antes de cada registro.
export async function sincronizar(versionApp, onProgreso) {
  const url = getUrl();
  if (!url) throw new Error('Falta configurar la dirección de sincronización (Configuración, más abajo).');

  // Solo los IDs: cada registro (con sus fotos) se carga recién cuando le toca
  // y se suelta después. Cargar todos juntos dejaba sin memoria al iPhone, que
  // cerraba y recargaba la página en medio de la sincronización.
  const pendientes = await DB.idsPendientes();
  const fallidos = [];
  let enviados = 0;

  for (let i = 0; i < pendientes.length; i++) {
    const reg = await DB.getRegistro(pendientes[i]);
    if (!reg || reg.sincronizado) continue;
    let ps = partes(reg);
    const ok = new Set(reg.partes_ok || []);
    try {
      for (let j = 0; j < ps.length; j++) {
        if (ok.has(ps[j].id)) continue;
        if (onProgreso) onProgreso(i + 1, pendientes.length, ps.length > 1 ? ` (parte ${j + 1} de ${ps.length})` : '');
        if (!navigator.onLine) throw new Error('El equipo quedó sin conexión');
        await enviarParte(url, ps[j], versionApp);
        ps[j].fotos = null; // ya enviada: se suelta la memoria de sus fotos
        ok.add(ps[j].id);
        reg.partes_ok = [...ok];
        await DB.updateRegistro(reg);
      }
      reg.sincronizado = 1;
      reg.estado_sincronizacion = 'Sincronizado';
      reg.fecha_sincronizacion = new Date().toISOString();
      reg.error_sincronizacion = '';
      reg.partes_ok = [];
      enviados++;
    } catch (err) {
      reg.error_sincronizacion = err.message;
      fallidos.push({ reg: { fecha: reg.fecha, ficha: reg.ficha, calicata: reg.calicata, uh: reg.uh,
        codigo_individuo: reg.codigo_individuo }, motivo: err.message });
    }
    await DB.updateRegistro(reg);
    ps = null;
  }
  return { enviados, total: pendientes.length, fallidos };
}
