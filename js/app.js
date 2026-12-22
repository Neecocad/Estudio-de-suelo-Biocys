// Lógica principal — Estudio de suelo · Santiago Solar.
// Offline primero: todo se guarda en el celular (IndexedDB) y se envía a la
// planilla de Google con el botón Sincronizar (js/sync.js).
import * as DB from './db.js';
import * as XP from './export.js';
import * as SYNC from './sync.js';
import * as FOTOS from './fotos.js';
import { FICHAS, FICHA, PROYECTO } from './fichas.js';
import { Formulario, hoyLocal, uuid } from './formulario.js';

const VERSION = 'v16';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

let toastTimer = null;
function toast(msg, ms = 2800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- Fichas ----------
const forms = {};
let activa = FICHAS[0].id;
const form = () => forms[activa];

function elegirFicha(id) {
  if (form() && form().editando && id !== activa) {
    toast('Termina o cancela la corrección antes de cambiar de ficha', 3500);
    return;
  }
  activa = id;
  // Fecha y evaluador del día también pasan a las otras fichas (si están vacías).
  const dia = datosDelDia();
  if (dia && !form().editando) {
    if (!form().valor('evaluador')) form().fijar('evaluador', dia.evaluador);
    if (!form().conDatos()) form().fijar('fecha', dia.fecha);
  }
  document.querySelectorAll('.selector-ficha button').forEach((b) => b.classList.toggle('active', b.dataset.ficha === id));
  document.querySelectorAll('.ficha').forEach((d) => d.classList.toggle('hidden', d.dataset.ficha !== id));
  $('titulo-ficha').textContent = FICHA[id].titulo;
  actualizarModoEdicion();
  mostrarErrores([]);
  try { localStorage.setItem(CLAVE_FICHA, id); } catch { /* sin almacenamiento */ }
}

// ---------- Datos del día (se repiten entre registros del mismo día) ----------
// Fecha y evaluador se recuerdan al guardar y se reponen SOLO el mismo día
// (también si se cierra y se vuelve a abrir la app ese día).
const CLAVE_DIA = 'suelo-santiago-solar:dia';
const CLAVE_FICHA = 'suelo-santiago-solar:ficha';

function recordarDia(reg) {
  try { localStorage.setItem(CLAVE_DIA, JSON.stringify({ dia: hoyLocal(), datos: { fecha: reg.fecha, evaluador: reg.evaluador } })); } catch { /* nada */ }
}

function olvidarDia() {
  try { localStorage.removeItem(CLAVE_DIA); } catch { /* nada */ }
}

function datosDelDia() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE_DIA));
    return s && s.dia === hoyLocal() ? s.datos : null;
  } catch {
    return null;
  }
}

// ---------- Nombres de las fotos ----------
// Nombre útil para buscar en Drive, único dentro de su carpeta. Las fotos de
// una calicata (descripción, horizontes, muestras y humedad) quedan juntas en
// «Fotografías/Calicata NN»; las de raíces en «Fotografías/Raíces/AAAAMMDD_UH».
const slug = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function nombresDeFotos(reg) {
  const ficha = FICHA[reg.ficha];
  const fecha = (reg.fecha || '').replace(/-/g, '');
  const cal = `C${String(reg.calicata || '').padStart(2, '0')}`;
  const etiqueta = (campos, f) => slug(campos.find((k) => k.f === f).etiqueta);
  const base = {
    calicata: () => `${cal}_${fecha}_Calicata`,
    horizontes: () => `${cal}_${fecha}_Horizontes-${reg.record_id.slice(0, 4)}`,
    muestra: () => `${cal}_${fecha}_Muestras_${(reg.hora || '').replace(':', '')}`,
    humedad: () => `${cal}_${fecha}_Humedad-${reg.record_id.slice(0, 4)}`,
    raices: () => `${slug(reg.codigo_evaluacion)}`,
  }[reg.ficha]();
  const campos = ficha.secciones.flatMap((s) => s.campos).concat(ficha.finales || []);
  for (const [f, foto] of Object.entries(reg.fotos)) foto.nombre = `${base}_${etiqueta(campos, f)}.jpg`;
  if (ficha.repetible) {
    const r = ficha.repetible;
    for (const it of reg[r.f]) {
      const quien = reg.ficha === 'horizontes' ? `H${it.orden}-${slug(it.designacion)}` : `M${it.orden}-${slug(it.profundidad)}cm`;
      for (const [f, foto] of Object.entries(it.fotos)) foto.nombre = `${base}_${quien}_${etiqueta(r.campos, f)}.jpg`;
    }
  }
}

// ---------- Guardar ----------
function mostrarErrores(errores) {
  const box = $('errores');
  if (!errores.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  box.innerHTML = `<strong>No se guardó: revisa ${errores.length === 1 ? 'este campo' : `estos ${errores.length} campos`}</strong>
    <ul>${errores.map((e) => `<li>${esc(e.texto)}</li>`).join('')}</ul>`;
  box.classList.remove('hidden');
}

async function guardar(e) {
  e.preventDefault();
  const f = form();
  // Lo que quedó en blanco NO impide guardar (se completa después con ✏️):
  // solo bloquean los datos con error y lo que identifica el registro.
  const todos = f.validar();
  const errores = todos.filter((x) => !x.falta);
  const enBlanco = todos.filter((x) => x.falta);
  mostrarErrores(errores);
  if (errores.length) {
    const el = errores[0].el;
    const det = el.closest('details');
    if (det) det.open = true;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    toast('No se guardó: revisa lo marcado en rojo');
    return;
  }
  const notaBlanco = enBlanco.length ? ` con ${enBlanco.length} ${enBlanco.length === 1 ? 'campo' : 'campos'} en blanco (complétalos con ✏️)` : '';
  const btn = $('btn-guardar');
  btn.disabled = true;
  try {
    const reg = await f.leer();
    const editando = f.editando;
    reg.record_id = editando ? editando.record_id : uuid();
    reg.en_blanco = enBlanco.map((x) => x.campo).join('; ');
    try { reg.miniatura = await FOTOS.miniatura(fotoPrincipal(reg)); } catch { reg.miniatura = ''; }
    nombresDeFotos(reg);
    if (editando) {
      // Mismo registro (mismo id local y record_id): se reemplaza y queda
      // pendiente, para que la próxima sincronización actualice su fila.
      Object.assign(reg, {
        id: editando.id,
        fecha_creacion: editando.fecha_creacion,
        sincronizado: 0,
        estado_sincronizacion: 'Pendiente',
        partes_ok: [],
        editado: (editando.editado || 0) + 1,
      });
      await DB.updateRegistro(reg);
      toast(`✅ Corrección guardada${notaBlanco}: sincroniza para actualizar la planilla`, 5000);
      f.limpiar(true, datosDelDia());
      elegirFicha(activa);
      await refrescarLista();
      irA('list');
    } else {
      await DB.addRegistro(reg);
      recordarDia(reg);
      toast(`✅ ${FICHA[reg.ficha].corto} guardada${notaBlanco}`, notaBlanco ? 5000 : undefined);
      f.limpiar(true, datosDelDia());
      await refrescarLista();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  } catch (err) {
    toast('Error al guardar: ' + err.message, 5000);
  } finally {
    btn.disabled = false;
  }
}

// ---------- Editar un registro guardado ----------
// Se carga en su ficha con las mismas validaciones. El punto GPS y las fotos ya
// tomadas quedan BLOQUEADOS: las correcciones suelen hacerse lejos del lugar,
// donde no se puede volver a fotografiar ni tomar el punto.
async function editar(reg) {
  const f = forms[reg.ficha];
  if (f.conDatos() && !f.editando &&
      !confirm('La ficha tiene datos de un registro nuevo sin guardar. ¿Descartarlos para editar este registro?')) return;
  if (form().editando && form() !== f) form().limpiar(true, datosDelDia());
  f.cargar(reg);
  activa = reg.ficha;
  elegirFicha(reg.ficha);
  f.validar(); // marca en amarillo lo que quedó en blanco
  $('aviso-edicion-texto').textContent = `${FICHA[reg.ficha].resumen(reg)} · ${reg.fecha}`;
  irA('form');
}

function actualizarModoEdicion() {
  const ed = !!form().editando;
  $('aviso-edicion').classList.toggle('hidden', !ed);
  $('btn-limpiar').textContent = ed ? 'Cancelar' : 'Limpiar';
  $('btn-guardar').textContent = ed ? '💾 Guardar corrección' : `💾 Guardar ${FICHA[activa].corto.toLowerCase()}`;
  document.querySelector('.selector-ficha').classList.toggle('bloqueado', ed);
}

function cancelarEdicion() {
  form().limpiar(true, datosDelDia());
  irA('list');
}

// Humedad: la fecha de la calicata se completa sola si está en este celular.
let calicataHumedad = '';
async function alCambiarHumedad() {
  const f = forms.humedad;
  const cal = f.valor('calicata');
  if (cal === calicataHumedad) return;
  calicataHumedad = cal;
  if (!cal || f.valor('fecha_calicata')) return;
  const fechas = await DB.recorrer((r) => (r.ficha === 'calicata' && r.calicata === cal ? r.fecha : undefined));
  if (fechas.length) {
    const fecha = fechas.sort()[0];
    f.fijar('fecha_calicata', fecha);
    toast(`Fecha de la calicata ${cal}: ${fecha.split('-').reverse().join('-')}`);
  }
}

// ---------- Lista de registros ----------
let filtro = 'todas';

// Foto que representa al registro en la lista: la primera del registro o, si
// no tiene, la de su primer horizonte/medición.
function fotoPrincipal(r) {
  const f = Object.values(r.fotos || {})[0];
  if (f) return f.dataUrl;
  const rep = FICHA[r.ficha].repetible;
  for (const it of (rep && r[rep.f]) || []) {
    const g = Object.values(it.fotos || {})[0];
    if (g) return g.dataUrl;
  }
  return '';
}

// Copia del registro SIN fotos, para la lista (las fotos completas quedan en
// la base de datos y no se cargan en memoria).
function liviano(r) {
  const out = { ...r, fotos: undefined, tieneFoto: !!fotoPrincipal(r) };
  const rep = FICHA[r.ficha] && FICHA[r.ficha].repetible;
  if (rep && Array.isArray(r[rep.f])) out[rep.f] = r[rep.f].map(({ fotos, ...x }) => x);
  return out;
}

// Registros antiguos sin miniatura: se hacen de a una, en segundo plano.
let haciendoMiniaturas = false;
async function completarMiniaturas(ids) {
  if (haciendoMiniaturas || sincronizando || !ids.length) return;
  haciendoMiniaturas = true;
  try {
    for (const id of ids) {
      if (sincronizando) break;
      const reg = await DB.getRegistro(id);
      if (!reg) continue;
      const mini = await FOTOS.miniatura(fotoPrincipal(reg)).catch(() => '');
      if (!mini) continue;
      await DB.guardarMiniatura(id, mini);
      const img = document.querySelector(`.card[data-id="${id}"] .card-foto`);
      if (img) img.outerHTML = `<img class="card-foto" src="${mini}" alt="" />`;
    }
  } finally {
    haciendoMiniaturas = false;
  }
}

async function refrescarLista() {
  const regs = (await DB.recorrer(liviano)).sort((a, b) => (b.fecha_creacion || '').localeCompare(a.fecha_creacion || ''));
  const pendientes = regs.filter((r) => !r.sincronizado).length;
  $('count').textContent = regs.length;
  $('n-pendientes').textContent = pendientes;
  $('n-sincronizadas').textContent = regs.length - pendientes;
  $('badge-pend').textContent = pendientes;
  $('badge-pend').classList.toggle('hidden', !pendientes);
  document.querySelectorAll('.filtro button').forEach((b) => {
    const n = b.dataset.filtro === 'todas' ? regs.length : regs.filter((r) => r.ficha === b.dataset.filtro).length;
    b.querySelector('span').textContent = n;
    b.classList.toggle('active', b.dataset.filtro === filtro);
  });
  const visibles = filtro === 'todas' ? regs : regs.filter((r) => r.ficha === filtro);
  const lista = $('lista');
  if (!visibles.length) {
    lista.innerHTML = '<p class="empty">Aún no hay registros guardados.</p>';
    return;
  }
  lista.innerHTML = visibles.map((r) => {
    const ficha = FICHA[r.ficha];
    const foto = r.miniatura || '';
    return `
    <div class="card" data-id="${r.id}">
      ${foto ? `<img class="card-foto" src="${foto}" alt="" loading="lazy" />` : '<div class="card-foto"></div>'}
      <div class="card-main">
        <div>${ficha.icono} <strong>${esc(ficha.resumen(r))}</strong>
          ${r.sincronizado ? '<span class="tag ok">✓ Sincronizado</span>' : '<span class="tag">Pendiente</span>'}</div>
        <div class="card-sub">${esc(r.fecha)} · ${esc(r.evaluador)}</div>
        <div class="card-sub">${esc(ficha.detalle(r))}</div>
        ${r.en_blanco ? `<div class="card-sub blanco" title="${esc(r.en_blanco)}">⚠ ${r.en_blanco.split('; ').length} en blanco · completar con ✏️</div>` : ''}
        ${!r.sincronizado && r.error_sincronizacion ? `<div class="card-sub error">Último intento: ${esc(r.error_sincronizacion)}</div>` : ''}
      </div>
      <div class="card-actions">
        <button class="btn-mini" data-accion="editar" title="Editar">✏️</button>
        ${r.sincronizado ? '<button class="btn-mini" data-accion="reenviar" title="Volver a enviar">↻</button>' : ''}
        <button class="btn-mini danger" data-accion="borrar" title="Eliminar">🗑️</button>
      </div>
    </div>`;
  }).join('');
  completarMiniaturas(visibles.filter((r) => r.tieneFoto && !r.miniatura).map((r) => r.id));
}

async function accionLista(e) {
  const btn = e.target.closest('button[data-accion]');
  if (!btn) return;
  const id = Number(btn.closest('.card').dataset.id);
  const reg = await DB.getRegistro(id);
  if (!reg) return;
  const nombre = FICHA[reg.ficha].resumen(reg);
  if (btn.dataset.accion === 'editar') {
    await editar(reg);
  } else if (btn.dataset.accion === 'reenviar') {
    // Por si la fila se borró por error en la planilla (no se duplica).
    if (!confirm('¿Marcar este registro para enviarlo de nuevo en la próxima sincronización?')) return;
    reg.sincronizado = 0;
    reg.estado_sincronizacion = 'Pendiente';
    reg.partes_ok = [];
    await DB.updateRegistro(reg);
    await refrescarLista();
  } else if (btn.dataset.accion === 'borrar') {
    const aviso = reg.sincronizado
      ? 'Se borra solo de este celular: en la planilla y en Drive queda igual.'
      : 'Todavía NO está sincronizado: se perderá por completo.';
    if (!confirm(`¿Eliminar ${nombre} del ${reg.fecha}?\n${aviso}`)) return;
    const f = forms[reg.ficha];
    if (f.editando && f.editando.id === id) f.limpiar(true, datosDelDia());
    await DB.deleteRegistro(id);
    toast('Registro eliminado');
    await refrescarLista();
  }
}

// ---------- Navegación ----------
function irA(vista) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === vista));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + vista));
  if (vista === 'list') refrescarLista();
  window.scrollTo({ top: 0 });
}

function setupNetwork() {
  const el = $('net-status');
  const upd = () => {
    el.classList.toggle('online', navigator.onLine);
    el.title = navigator.onLine ? 'Con conexión' : 'Sin conexión (los datos se guardan igual)';
  };
  window.addEventListener('online', upd);
  window.addEventListener('offline', upd);
  upd();
}

// ---------- Sincronización ----------
let sincronizando = false;
async function sincronizar() {
  if (sincronizando) return;
  const btn = $('btn-sync');
  const info = $('sync-info');
  const barra = $('sync-progreso');
  const listaFallidos = $('sync-fallidos');
  if (!navigator.onLine) { toast('Sin conexión: sincroniza cuando tengas señal', 4000); return; }
  btn.disabled = true;
  sincronizando = true;
  listaFallidos.classList.add('hidden');
  barra.classList.remove('hidden');
  try {
    const r = await SYNC.sincronizar(VERSION, (n, total, parte) => {
      info.textContent = `Enviando registro ${n} de ${total}${parte}…`;
      barra.firstElementChild.style.width = `${Math.round(((n - 1) / total) * 100)}%`;
    });
    barra.firstElementChild.style.width = '100%';
    if (!r.total) {
      info.textContent = 'No hay registros pendientes. Todo está sincronizado.';
    } else {
      info.textContent = `Sincronizados ${r.enviados} de ${r.total}.` +
        (r.fallidos.length ? ` Quedaron ${r.fallidos.length} pendientes: vuelve a sincronizar más tarde.` : ' ✅');
    }
    if (r.fallidos.length) {
      listaFallidos.innerHTML = r.fallidos.map((x) =>
        `<li>${esc(x.reg.fecha)} · ${esc(FICHA[x.reg.ficha].resumen(x.reg))}: ${esc(x.motivo)}</li>`).join('');
      listaFallidos.classList.remove('hidden');
    }
    toast(r.fallidos.length ? 'Sincronización incompleta' : 'Sincronización terminada');
  } catch (err) {
    info.textContent = err.message;
    toast(err.message, 4500);
  } finally {
    btn.disabled = false;
    sincronizando = false;
    setTimeout(() => barra.classList.add('hidden'), 1500);
    await refrescarLista();
  }
}

function setupSync() {
  if (SYNC.URL_DESCARGA_PLANILLA) $('lnk-planilla').href = SYNC.URL_DESCARGA_PLANILLA;
  else $('bloque-planilla').classList.add('hidden');
  $('btn-sync').addEventListener('click', sincronizar);
  $('sync-url').value = SYNC.getUrl();
  $('sync-url').addEventListener('change', (e) => { SYNC.setUrl(e.target.value); toast('Dirección guardada'); });
  $('sync-url-reset').addEventListener('click', () => { $('sync-url').value = SYNC.resetUrl(); toast('Dirección por defecto'); });
}

async function exportar(fn) {
  const regs = await DB.getRegistros();
  if (!regs.length) { toast('No hay registros para exportar'); return; }
  fn(regs);
}

// ---------- Arranque ----------
function init() {
  document.title = `${PROYECTO.nombre} — ${PROYECTO.faena}`;
  const selector = document.querySelector('.selector-ficha');
  const cont = $('fichas');
  const filtros = document.querySelector('.filtro');
  for (const ficha of FICHAS) {
    selector.insertAdjacentHTML('beforeend',
      `<button type="button" data-ficha="${ficha.id}"><span>${ficha.icono}</span>${esc(ficha.corto)}</button>`);
    filtros.insertAdjacentHTML('beforeend',
      `<button type="button" data-filtro="${ficha.id}">${ficha.icono} ${esc(ficha.corto)} <span>0</span></button>`);
    const div = document.createElement('div');
    div.className = 'ficha hidden';
    div.dataset.ficha = ficha.id;
    cont.appendChild(div);
    forms[ficha.id] = new Formulario(ficha, div, {
      toast,
      onCambio: () => {
        if (ficha.id === activa) actualizarModoEdicion();
        if (ficha.id === 'humedad') alCambiarHumedad();
      },
    });
    forms[ficha.id].limpiar(true, datosDelDia());
  }
  selector.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ficha]');
    if (b) elegirFicha(b.dataset.ficha);
  });
  filtros.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-filtro]');
    if (b) { filtro = b.dataset.filtro; refrescarLista(); }
  });
  $('form-registro').addEventListener('submit', guardar);
  $('btn-cancelar-edicion').addEventListener('click', cancelarEdicion);
  $('btn-limpiar').addEventListener('click', () => {
    if (form().editando) { cancelarEdicion(); return; }
    if (confirm('¿Borrar todo lo escrito en esta ficha?')) { olvidarDia(); form().limpiar(true, null); mostrarErrores([]); }
  });
  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => irA(tab.dataset.view)));
  $('lista').addEventListener('click', accionLista);
  $('btn-excel').addEventListener('click', () => exportar(XP.descargarExcel));
  $('btn-fotos').addEventListener('click', () => exportar(XP.descargarFotosZip));
  $('version').textContent = VERSION;

  let inicial = FICHAS[0].id;
  try { inicial = FICHA[localStorage.getItem(CLAVE_FICHA)] ? localStorage.getItem(CLAVE_FICHA) : inicial; } catch { /* nada */ }
  elegirFicha(inicial);
  actualizarModoEdicion();
  setupNetwork();
  setupSync();
  refrescarLista();
}

init();
