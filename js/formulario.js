// Formulario genérico: dibuja una ficha de js/fichas.js, calcula los campos
// automáticos, muestra u oculta los condicionales, maneja el punto GPS y las
// fotos con etiqueta, valida y lee/escribe los valores.
//
// Misma lógica de la ficha de colecta de semillas (validación, foto, GPS,
// edición con foto y punto bloqueados), pero escrita una sola vez para las
// cinco fichas y para los datos que se van agregando (horizontes, mediciones).
import { Combobox } from './combobox.js';
import { latLonToUTM, HUSO_TEXTO } from './utm.js';
import { CALICATAS, PROYECTO, camposDe } from './fichas.js';
import * as FOTOS from './fotos.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const vacio = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

export function hoyLocal() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function horaLocal() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export const OPCION_OTRO = 'Otro (especificar)';

// «12,5» o «12.5» → 12.5 ; texto que no es un número → NaN (se avisa al validar).
function aNumero(texto) {
  const t = String(texto).replace(/\s/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

// Mensaje si un número está fuera de su rango (o '' si está bien o vacío).
function fueraDeRango(k, x) {
  if (x === '' || x === undefined || x === null) return '';
  if (!Number.isFinite(x)) return 'debe ser un número';
  if (k.min !== undefined && k.max !== undefined && (x < k.min || x > k.max)) {
    return `debe estar entre ${k.min} y ${k.max}${k.unidad === '%' ? ' %' : ''}`;
  }
  if (k.min !== undefined && x < k.min) return `debe ser al menos ${k.min}`;
  if (k.max !== undefined && x > k.max) return `debe ser como máximo ${k.max}`;
  if (k.entero && !Number.isInteger(x)) return 'debe ser un número entero';
  return '';
}

// Etiqueta de la lista de calicatas: «Calicata 12 — UH-07 · sector Q».
const etiquetaCalicata = (k) => `Calicata ${k.codigo} — ${k.uh} · sector ${k.sector}`;
const OPCIONES_CALICATA = CALICATAS.map(etiquetaCalicata);

function obtenerPosicion() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Este dispositivo no tiene GPS disponible')); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      (err) => reject(new Error(err.code === 1 ? 'Permiso de ubicación denegado' : err.message || 'No se pudo obtener la ubicación')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  });
}

// ---------- Un grupo de campos (el registro o uno de sus ítems) ----------
// Cada grupo tiene sus propios controles (`ctl`, por campo) y sus fotos.
class Grupo {
  constructor(form, campos, cont, { item = null } = {}) {
    this.form = form;
    this.campos = campos;
    this.cont = cont;
    this.item = item; // { id, bloqueado } si es un horizonte/medición
    this.ctl = {};
    this.fotos = {};
    for (const k of campos) this.dibujar(k);
  }

  dibujar(k) {
    const id = `f-${this.form.ficha.id}-${k.f}-${Math.random().toString(36).slice(2, 7)}`;
    const wrap = document.createElement('div');
    wrap.className = 'campo';
    wrap.dataset.f = k.f;
    const unidad = k.unidad ? ` <span class="unidad">(${esc(k.unidad)})</span>` : '';
    const opc = k.opcional ? ' <span class="opcional">(opcional)</span>' : '';
    const auto = k.t === 'auto' ? ' <span class="opcional">· automático</span>' : '';
    const ayuda = k.ayuda ? `<p class="hint">${esc(k.ayuda)}</p>` : '';
    const ctl = { k, wrap };

    if (k.t === 'gps') {
      wrap.innerHTML = `
        <label>${esc(k.n)}</label>
        <button type="button" class="btn-gps">📍 Tomar punto</button>
        <p class="hint gps-info">Coordenadas UTM huso ${HUSO_TEXTO.replace('S', ' Sur')} (WGS84).</p>
        <p class="hint aviso-bloqueo hidden">🔒 En una corrección el punto se conserva tal como se tomó en terreno.</p>
        <div class="grid-2">
          <div><label>Coordenada Este</label><input type="text" readonly data-gps="este" /></div>
          <div><label>Coordenada Norte</label><input type="text" readonly data-gps="norte" /></div>
        </div>`;
      ctl.btn = wrap.querySelector('.btn-gps');
      ctl.btn.addEventListener('click', () => this.form.tomarPunto());
      ctl.el = wrap.querySelector('[data-gps="este"]');
      this.form.gps = ctl;
    } else if (k.t === 'foto') {
      wrap.innerHTML = `
        <label>${esc(k.n)}${opc}</label>
        <label class="btn-foto" for="${id}">📷 Tomar o adjuntar fotografía</label>
        <input type="file" id="${id}" accept="image/*" capture="environment" class="oculto" />
        ${ayuda}
        <p class="hint aviso-bloqueo hidden">🔒 En una corrección la foto se conserva tal como se tomó en terreno. Si corriges un dato de su etiqueta, solo se actualiza el texto.</p>
        <div class="foto-preview hidden"><img alt="Vista previa con etiqueta" />
          <button type="button" class="btn-mini danger">Quitar foto</button></div>`;
      ctl.el = wrap.querySelector('.btn-foto');
      ctl.input = wrap.querySelector('input[type=file]');
      ctl.input.addEventListener('change', (e) => this.alElegirFoto(k, e));
      wrap.querySelector('.foto-preview button').addEventListener('click', () => this.quitarFoto(k));
    } else if (k.t === 'una' || k.t === 'varias') {
      // Elegir UNA opción: lista desplegable (pedido del equipo). Elegir VARIAS
      // (p. ej. tipo de erosión): botones que se marcan y desmarcan.
      if (k.t === 'una') {
        // `op` puede ser una función de los demás valores (lista dependiente,
        // p. ej. los sufijos según el horizonte): se rellena en actualizar().
        ctl.ops = typeof k.op === 'function' ? [] : k.op;
        wrap.innerHTML = `<label for="${id}">${esc(k.n)}${opc}</label><select id="${id}">
          <option value="">— Selecciona —</option>${ctl.ops.map((o) => `<option>${esc(o)}</option>`).join('')}</select>${ayuda}`;
        ctl.el = wrap.querySelector('select');
      } else {
        const multi = k.t === 'varias' ? ' <span class="opcional">(una o más)</span>' : '';
        wrap.innerHTML = `<label>${esc(k.n)}${multi}${opc}</label>
          <div class="chips${k.op.every((o) => o.length <= 3) ? ' chips-cortos' : ''}" role="${k.t === 'varias' ? 'group' : 'radiogroup'}">
          ${k.op.map((o) => `<button type="button" class="chip" data-valor="${esc(o)}" aria-pressed="false">${esc(o)}</button>`).join('')}
          </div>${ayuda}`;
        ctl.el = wrap.querySelector('.chips');
        ctl.el.addEventListener('click', (e) => {
          const b = e.target.closest('.chip');
          if (!b || ctl.el.classList.contains('bloqueado')) return;
          if (k.t === 'una') {
            const ya = b.getAttribute('aria-pressed') === 'true';
            ctl.el.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', 'false'));
            if (!ya) b.setAttribute('aria-pressed', 'true');
          } else {
            b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
          }
          ctl.el.classList.remove('invalido', 'en-blanco');
          this.form.cambio();
        });
      }
    } else if (k.t === 'calicata' || k.t === 'combo') {
      wrap.innerHTML = `<label for="${id}">${esc(k.n)}${opc}</label>
        <input type="text" id="${id}" placeholder="Escribe para buscar…" />${ayuda}`;
      ctl.el = wrap.querySelector('input');
      const opciones = k.t === 'calicata' ? OPCIONES_CALICATA : [...k.op, ...(k.otro ? [OPCION_OTRO] : [])];
      ctl.cb = new Combobox(ctl.el, { opciones: () => opciones, onCambio: () => this.form.cambio() });
      if (k.otro) {
        // «Otro (especificar)»: aparece un texto libre, que se guarda en mayúsculas
        // en la misma columna (como el recolector en la colecta de semillas).
        ctl.otroWrap = document.createElement('div');
        ctl.otroWrap.className = 'otro hidden';
        ctl.otroWrap.innerHTML = `<label for="${id}-otro">${esc(k.otroNombre || 'Especificar')}</label>
          <input type="text" id="${id}-otro" class="mayusculas" />`;
        ctl.otroEl = ctl.otroWrap.querySelector('input');
        ctl.otroEl.addEventListener('input', () => { ctl.otroEl.value = ctl.otroEl.value.toUpperCase(); });
        wrap.appendChild(ctl.otroWrap);
      }
    } else {
      let control;
      if (k.t === 'area') control = `<textarea id="${id}" rows="3" placeholder="${esc(k.ph || '')}"></textarea>`;
      else if (k.t === 'fecha') control = `<input type="date" id="${id}" max="${hoyLocal()}" />`;
      else if (k.t === 'hora') control = `<input type="time" id="${id}" />`;
      else if (k.t === 'num') {
        // Texto con teclado numérico (no type=number): así se acepta la coma
        // decimal («12,5») en cualquier celular; valor() la convierte a número.
        control = `<input type="text" id="${id}" class="numero" inputmode="${k.entero ? 'numeric' : 'decimal'}"
          autocomplete="off" placeholder="${k.entero ? '' : 'Ej.: 12,5'}" />`;
      } else if (k.t === 'auto') control = `<input type="text" id="${id}" readonly tabindex="-1" placeholder="Se calcula solo" />`;
      else control = `<input type="text" id="${id}" placeholder="${esc(k.ph || '')}" class="${k.may ? 'mayusculas' : ''}" />`;
      wrap.innerHTML = `<label for="${id}">${esc(k.n)}${unidad}${opc}${auto}</label>${control}${ayuda}`;
      ctl.el = wrap.querySelector('input,textarea');
      if (k.may) {
        ctl.el.addEventListener('input', () => {
          const pos = ctl.el.selectionStart;
          ctl.el.value = ctl.el.value.toUpperCase();
          ctl.el.setSelectionRange(pos, pos);
        });
      }
    }
    if (k.t === 'num') {
      // Solo dígitos y una coma; el punto se cambia por coma. En los enteros
      // (porcentajes) la coma se deja para avisar «debe ser un número entero»
      // en vez de convertir 40,5 en 405 sin que se note.
      ctl.el.addEventListener('input', () => {
        const antes = ctl.el.value;
        const t = antes.replace(/\./g, ',').replace(/[^0-9,-]/g, '').replace(/,(?=.*,)/g, '');
        if (t !== antes) ctl.el.value = t;
      });
      // Fuera de rango se avisa al escribir, no recién al guardar.
      ctl.rangoEl = document.createElement('p');
      ctl.rangoEl.className = 'hint error hidden';
      wrap.appendChild(ctl.rangoEl);
    }
    if (k.aviso) {
      ctl.avisoEl = document.createElement('p');
      ctl.avisoEl.className = 'hint warn hidden';
      wrap.appendChild(ctl.avisoEl);
    }
    this.ctl[k.f] = ctl;
    this.cont.appendChild(wrap);
  }

  // ---------- Leer y escribir valores ----------
  valor(f) {
    const { k, el, cb } = this.ctl[f];
    if (k.t === 'gps' || k.t === 'foto') return undefined;
    if (k.t === 'calicata') {
      const i = OPCIONES_CALICATA.indexOf(cb.valor);
      return i >= 0 ? CALICATAS[i].codigo : '';
    }
    if (k.t === 'combo') {
      if (k.otro && cb.valor === OPCION_OTRO) return this.ctl[f].otroEl.value.trim().toUpperCase();
      return cb.valor;
    }
    if (k.t === 'varias') return [...el.querySelectorAll('.chip[aria-pressed="true"]')].map((b) => b.dataset.valor);
    const v = el.value.trim();
    if (k.t === 'num') return v === '' ? '' : aNumero(v);
    return v;
  }

  fijar(f, v) {
    const ctl = this.ctl[f];
    if (!ctl) return;
    const { k, el, cb } = ctl;
    if (k.t === 'calicata') {
      const kk = CALICATAS.find((x) => x.codigo === String(v));
      cb.fijar(kk ? etiquetaCalicata(kk) : '');
    } else if (k.t === 'combo') {
      const esOtro = k.otro && v && !k.op.includes(v);
      cb.fijar(esOtro ? OPCION_OTRO : (v || ''));
      if (k.otro) ctl.otroEl.value = esOtro ? v : '';
    } else if (k.t === 'una') {
      // En una lista dependiente las opciones pueden no existir aún: se guarda
      // el valor y se aplica cuando actualizar() arma la lista.
      if (typeof k.op === 'function') ctl.pendiente = v ?? '';
      el.value = ctl.ops.includes(v) ? v : '';
    } else if (k.t === 'varias') {
      const set = new Set(Array.isArray(v) ? v : []);
      el.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(set.has(b.dataset.valor))));
    } else if (k.t === 'num') {
      el.value = v === '' || v === null || v === undefined ? '' : String(v).replace('.', ',');
    } else if (k.t !== 'gps' && k.t !== 'foto') el.value = v ?? '';
  }

  // Valores visibles (los ocultos por una condición quedan vacíos).
  valores() {
    const out = {};
    for (const k of this.campos) {
      if (k.t === 'gps' || k.t === 'foto') continue;
      out[k.f] = this.ctl[k.f].wrap.classList.contains('hidden') ? (k.t === 'varias' ? [] : '') : this.valor(k.f);
    }
    return out;
  }

  // Recalcula automáticos, condicionales y avisos. `extra` = datos del resto
  // del registro (p. ej. la lista de horizontes para contar).
  actualizar(extra = {}) {
    let v = { ...this.valoresCrudos(), ...extra };
    for (const k of this.campos) {
      const ctl = this.ctl[k.f];
      if (k.si) ctl.wrap.classList.toggle('hidden', !k.si(v));
      if (k.t === 'una' && typeof k.op === 'function') {
        // Lista dependiente: se rearma si cambian sus opciones y se limpia la
        // elección que ya no es compatible (p. ej. al cambiar el horizonte).
        const nuevas = k.op(v) || [];
        const deseado = ctl.pendiente !== undefined ? ctl.pendiente : ctl.el.value;
        if (nuevas.join('\n') !== ctl.ops.join('\n')) {
          ctl.el.innerHTML = `<option value="">— Selecciona —</option>${nuevas.map((o) => `<option>${esc(o)}</option>`).join('')}`;
          ctl.ops = nuevas;
        }
        ctl.el.value = nuevas.includes(deseado) ? deseado : '';
        delete ctl.pendiente;
        v = { ...v, [k.f]: ctl.el.value };
      }
      if (k.t === 'auto') {
        const calc = k.calc(v);
        ctl.el.value = calc ?? '';
        v = { ...v, [k.f]: calc };
      }
      if (ctl.otroWrap) {
        const otro = ctl.cb.valor === OPCION_OTRO;
        ctl.otroWrap.classList.toggle('hidden', !otro);
        if (!otro) ctl.otroEl.value = '';
      }
      if (ctl.rangoEl) {
        const msg = fueraDeRango(k, v[k.f]);
        ctl.rangoEl.textContent = msg ? `⚠ ${msg}` : '';
        ctl.rangoEl.classList.toggle('hidden', !msg);
        ctl.el.classList.toggle('invalido', !!msg);
      }
      if (ctl.avisoEl) {
        const msg = ctl.wrap.classList.contains('hidden') ? '' : k.aviso(v);
        ctl.avisoEl.textContent = msg || '';
        ctl.avisoEl.classList.toggle('hidden', !msg);
      }
    }
  }

  valoresCrudos() {
    const out = {};
    for (const k of this.campos) if (k.t !== 'gps' && k.t !== 'foto') out[k.f] = this.valor(k.f);
    return out;
  }

  // ---------- Validación ----------
  validar(prefijo, extra = {}) {
    const errores = [];
    const v = { ...this.valores(), ...extra };
    for (const k of this.campos) {
      const ctl = this.ctl[k.f];
      if (ctl.wrap.classList.contains('hidden') || k.t === 'auto') continue;
      let msg = '';
      // «falta» = quedó en blanco: se puede guardar igual y completar después
      // con ✏️. Solo lo que identifica el registro (calicata, fecha, punto,
      // fotos y los campos `clave`) y los datos con error impiden guardar.
      const clave = k.clave || k.t === 'calicata' || k.f === 'fecha';
      let falta = false;
      if (k.t === 'gps') {
        if (!this.form.punto) msg = 'falta tomar el punto';
      } else if (k.t === 'foto') {
        if (!this.fotos[k.f] && !k.opcional) msg = 'falta la fotografía'; // obligatoria: identifica el registro
      } else if (vacio(v[k.f])) {
        if (!k.opcional) {
          msg = k.otro && ctl.cb && ctl.cb.valor === OPCION_OTRO ? 'falta escribir el nombre' : 'falta completar';
          falta = !clave;
        }
      } else if (k.t === 'num') {
        msg = fueraDeRango(k, v[k.f]);
      } else if (k.t === 'fecha' && v[k.f] > hoyLocal()) msg = 'no puede ser una fecha futura';
      if (!msg && k.valida) msg = k.valida(v) || '';
      if (msg) {
        (ctl.el || ctl.wrap).classList.add(falta ? 'en-blanco' : 'invalido');
        errores.push({ texto: `${prefijo}${k.n}: ${msg}`, el: ctl.wrap, falta, campo: `${prefijo}${k.n}` });
      }
    }
    return errores;
  }

  // ---------- Fotos ----------
  async alElegirFoto(k, e) {
    const archivo = e.target.files[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!archivo) return;
    // La etiqueta necesita coordenadas: si aún no se toma el punto, se toma ahora.
    if (!this.form.punto) {
      this.form.toast('Tomando el punto para la etiqueta de la foto…');
      if (!(await this.form.tomarPunto())) {
        this.form.toast('No se pudo etiquetar la foto: primero toma el punto', 4500);
        return;
      }
    }
    this.fotos[k.f] = { archivo, tomada: new Date(), dataUrl: null, original: null, etiqueta: '' };
    try {
      await this.etiquetarFoto(k.f);
    } catch (err) {
      delete this.fotos[k.f];
      this.form.toast('No se pudo procesar la foto: ' + err.message, 4500);
    }
  }

  lineasFoto(f) {
    const k = this.ctl[f].k;
    const foto = this.fotos[f];
    const p = this.form.punto;
    const que = this.item
      ? `${this.form.ficha.repetible.etiqueta(this.valoresConGuion())} · ${k.etiqueta}`
      : k.etiqueta;
    return [
      `${PROYECTO.nombre} · ${PROYECTO.faena}`,
      this.form.ficha.resumen(this.form.principal.valoresConGuion()),
      que,
      `Fecha: ${FOTOS.fechaHora(foto.tomada)}`,
      `UTM ${p.huso}: ${p.este} E · ${p.norte} N`,
    ];
  }

  valoresConGuion() {
    const v = this.valoresCrudos();
    for (const key of Object.keys(v)) if (vacio(v[key])) v[key] = '—';
    return v;
  }

  async etiquetarFoto(f) {
    const foto = this.fotos[f];
    if (!foto || !this.form.punto) return;
    const lineas = this.lineasFoto(f);
    if (foto.dataUrl && foto.etiqueta === lineas.join(' | ')) return; // nada cambió
    if (!foto.archivo && !foto.original) return; // sin original: queda tal cual
    const r = await FOTOS.etiquetar(foto, lineas);
    if (this.fotos[f] !== foto) return; // la quitaron mientras se dibujaba
    Object.assign(foto, r);
    this.mostrarFoto(f);
  }

  async reetiquetarTodas() {
    for (const f of Object.keys(this.fotos)) await this.etiquetarFoto(f);
  }

  mostrarFoto(f) {
    const { wrap, el } = this.ctl[f];
    const foto = this.fotos[f];
    const prev = wrap.querySelector('.foto-preview');
    prev.classList.toggle('hidden', !foto);
    if (foto) prev.querySelector('img').src = foto.dataUrl;
    el.classList.remove('invalido', 'en-blanco');
    el.textContent = foto ? '📷 Cambiar fotografía' : '📷 Tomar o adjuntar fotografía';
    const bloq = !!(foto && foto.bloqueada);
    el.classList.toggle('hidden', bloq);
    prev.querySelector('button').classList.toggle('hidden', bloq);
    wrap.querySelector('.aviso-bloqueo').classList.toggle('hidden', !bloq);
  }

  quitarFoto(k) {
    delete this.fotos[k.f];
    this.mostrarFoto(k.f);
  }

  // Fotos para guardar: { campo: { dataUrl, original, tomada, etiqueta } }.
  fotosParaGuardar() {
    const out = {};
    for (const [f, foto] of Object.entries(this.fotos)) {
      if (this.ctl[f].wrap.classList.contains('hidden')) continue; // condición ya no aplica
      out[f] = {
        dataUrl: foto.dataUrl,
        original: foto.original || null,
        tomada: foto.tomada instanceof Date ? foto.tomada.toISOString() : foto.tomada,
        etiqueta: foto.etiqueta || '',
      };
    }
    return out;
  }

  cargarFotos(fotos = {}, bloqueadas = true) {
    for (const [f, foto] of Object.entries(fotos)) {
      if (!this.ctl[f]) continue;
      this.fotos[f] = {
        archivo: null,
        original: foto.original,
        dataUrl: foto.dataUrl,
        tomada: new Date(foto.tomada),
        etiqueta: foto.etiqueta,
        bloqueada: bloqueadas,
      };
      this.mostrarFoto(f);
    }
  }
}

// ---------- El formulario completo de una ficha ----------
export class Formulario {
  constructor(ficha, root, { toast, onCambio = () => {} }) {
    this.ficha = ficha;
    this.root = root;
    this.toast = toast;
    this.onCambio = onCambio;
    this.punto = null;
    this.editando = null;
    this.items = [];
    this.dibujar();
  }

  dibujar() {
    const f = this.ficha;
    this.root.innerHTML = '';
    const principal = document.createElement('div');
    for (const s of f.secciones) {
      const fs = document.createElement('fieldset');
      fs.innerHTML = `<legend>${esc(s.titulo)}</legend>`;
      principal.appendChild(fs);
      s.cont = fs;
    }
    this.root.appendChild(principal);

    // Grupo principal: sus campos viven repartidos en las secciones.
    const todos = camposDe(f);
    this.principal = new Grupo(this, [], principal);
    for (const s of f.secciones) {
      this.principal.cont = s.cont;
      for (const k of s.campos) { this.principal.campos.push(k); this.principal.dibujar(k); }
    }

    if (f.repetible) {
      const r = f.repetible;
      const fs = document.createElement('fieldset');
      fs.className = 'repetible';
      fs.innerHTML = `<legend>${esc(r.titulo)}</legend>
        <p class="hint">Agrega uno por cada ${esc(r.item.toLowerCase())}, en orden desde la superficie. Toca uno para abrirlo o cerrarlo.</p>
        <div class="items"></div>
        <button type="button" class="btn-agregar">${esc(r.agregar)}</button>`;
      this.root.appendChild(fs);
      this.itemsCont = fs.querySelector('.items');
      this.repetibleFs = fs;
      fs.querySelector('.btn-agregar').addEventListener('click', () => this.agregarItem());
    }

    if (f.finales) {
      const fs = document.createElement('fieldset');
      fs.innerHTML = '<legend>Observaciones</legend>';
      this.root.appendChild(fs);
      this.principal.cont = fs;
      for (const k of f.finales) { this.principal.campos.push(k); this.principal.dibujar(k); }
    }
    this.principal.cont = principal;
    if (todos.length !== this.principal.campos.length) throw new Error('Campos mal armados en ' + f.id);

    this.root.addEventListener('input', (e) => { e.target.classList.remove('invalido', 'en-blanco'); this.cambio(); });
    this.root.addEventListener('change', (e) => { e.target.classList.remove('invalido', 'en-blanco'); this.cambio(); });
  }

  // ---------- Ítems repetibles (horizontes, mediciones) ----------
  agregarItem(valores = null, { id = null, fotos = null, abrir = true } = {}) {
    const r = this.ficha.repetible;
    const det = document.createElement('details');
    det.className = 'item';
    det.innerHTML = `<summary><span class="item-num"></span> <span class="item-resumen"></span></summary>
      <div class="item-cuerpo"></div>
      <div class="item-acciones">
        <button type="button" class="btn-mini" data-accion="listo">✔ Listo</button>
        <button type="button" class="btn-mini danger" data-accion="quitar">🗑️ Quitar ${esc(r.item.toLowerCase())}</button>
      </div>`;
    this.itemsCont.appendChild(det);
    const g = new Grupo(this, r.campos, det.querySelector('.item-cuerpo'), { item: { id: id || uuid() } });
    g.det = det;
    this.items.push(g);
    const inicial = valores || r.nuevo(this.items.length > 1 ? this.items[this.items.length - 2].valores() : null);
    for (const [f, v] of Object.entries(inicial)) g.fijar(f, v);
    if (fotos) g.cargarFotos(fotos, true);
    det.querySelector('[data-accion="quitar"]').addEventListener('click', () => this.quitarItem(g));
    det.querySelector('[data-accion="listo"]').addEventListener('click', () => {
      det.open = false;
      det.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    det.open = abrir;
    if (abrir) {
      // Cierra los demás para que la pantalla no crezca sin fin.
      this.items.forEach((x) => { if (x !== g) x.det.open = false; });
      setTimeout(() => det.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
    }
    this.repetibleFs.classList.remove('invalido');
    this.cambio();
    return g;
  }

  quitarItem(g) {
    const r = this.ficha.repetible;
    const nombre = r.resumen(g.valoresCrudos());
    if (!confirm(`¿Quitar ${r.item.toLowerCase()} ${nombre}?` +
      (this.editando ? '\nAl sincronizar también se quitará de la planilla.' : ''))) return;
    g.det.remove();
    this.items = this.items.filter((x) => x !== g);
    this.cambio();
  }

  // ---------- Cambios: automáticos, condicionales y etiquetas ----------
  cambio() {
    const extra = this.ficha.repetible ? { [this.ficha.repetible.f]: this.items.map((g) => g.valoresCrudos()) } : {};
    this.principal.actualizar(extra);
    const r = this.ficha.repetible;
    this.items.forEach((g, i) => {
      g.actualizar();
      g.det.querySelector('.item-num').textContent = `${r.item} ${i + 1}`;
      g.det.querySelector('.item-resumen').textContent = r.resumen(g.valoresConGuion());
    });
    // Las etiquetas de las fotos se vuelven a dibujar si cambió lo que dicen.
    clearTimeout(this._reloj);
    this._reloj = setTimeout(() => this.reetiquetar().catch(() => {}), 700);
    this.onCambio();
  }

  async reetiquetar() {
    await this.principal.reetiquetarTodas();
    for (const g of this.items) await g.reetiquetarTodas();
  }

  // ---------- GPS ----------
  async tomarPunto() {
    const ctl = this.gps;
    ctl.btn.disabled = true;
    ctl.btn.textContent = '📍 Obteniendo ubicación…';
    try {
      const c = await obtenerPosicion();
      const utm = latLonToUTM(c.latitude, c.longitude);
      this.punto = { ...utm, lat: c.latitude, lon: c.longitude, precision_m: Math.round(c.accuracy) };
      this.mostrarPunto();
      // La altitud del GPS del celular es aproximada: se propone, pero se puede corregir.
      const alt = this.principal.ctl.altitud;
      if (alt && c.altitude !== null && c.altitude !== undefined && alt.el.value === '') {
        alt.el.value = Math.round(c.altitude);
      }
      this.toast(`Punto registrado · ${utm.este} E · ${utm.norte} N`);
      await this.reetiquetar();
      return true;
    } catch (err) {
      ctl.btn.textContent = this.punto ? '📍 Volver a tomar el punto' : '📍 Tomar punto';
      this.toast('GPS: ' + err.message, 4000);
      return false;
    } finally {
      ctl.btn.disabled = false;
    }
  }

  mostrarPunto() {
    const ctl = this.gps;
    const p = this.punto;
    ctl.wrap.querySelector('[data-gps="este"]').value = p ? p.este : '';
    ctl.wrap.querySelector('[data-gps="norte"]').value = p ? p.norte : '';
    ctl.wrap.querySelector('.gps-info').textContent = p
      ? `UTM ${p.huso} (WGS84) · precisión ±${p.precision_m} m`
      : `Coordenadas UTM huso ${HUSO_TEXTO.replace('S', ' Sur')} (WGS84).`;
    ctl.btn.textContent = p ? '📍 Volver a tomar el punto' : '📍 Tomar punto';
    ctl.el.classList.remove('invalido');
  }

  // ---------- Validar y leer el registro ----------
  validar() {
    this.root.querySelectorAll('.invalido, .en-blanco').forEach((el) => el.classList.remove('invalido', 'en-blanco'));
    this.cambio();
    const r = this.ficha.repetible;
    const extra = r ? { [r.f]: this.items.map((g) => g.valores()) } : {};
    const errores = this.principal.validar('', extra);
    if (r) {
      if (this.items.length < (r.min || 0)) {
        this.repetibleFs.classList.add('invalido');
        errores.push({ texto: `${r.titulo}: agrega al menos un ${r.item.toLowerCase()}`, el: this.repetibleFs });
      }
      this.items.forEach((g, i) => {
        const e = g.validar(`${r.item} ${i + 1}: `);
        if (e.length) g.det.open = true;
        errores.push(...e);
      });
    }
    return errores;
  }

  // Registro listo para guardar (sin id local ni estado de sincronización).
  async leer() {
    await this.reetiquetar();
    const r = this.ficha.repetible;
    const v = this.principal.valores();
    const p = this.punto;
    const reg = {
      ficha: this.ficha.id,
      ...v,
      utm_este: p.este, utm_norte: p.norte, huso: p.huso,
      latitud: p.lat, longitud: p.lon, precision_m: p.precision_m,
      fotos: this.principal.fotosParaGuardar(),
    };
    if (r) {
      reg[r.f] = this.items.map((g, i) => ({
        item_id: g.item.id,
        orden: i + 1,
        ...g.valores(),
        fotos: g.fotosParaGuardar(),
      }));
    }
    return reg;
  }

  // ---------- Cargar (edición) y limpiar ----------
  cargar(reg) {
    this.limpiar(false);
    this.editando = reg;
    for (const k of this.principal.campos) this.principal.fijar(k.f, reg[k.f]);
    this.punto = { huso: reg.huso, este: reg.utm_este, norte: reg.utm_norte, lat: reg.latitud, lon: reg.longitud, precision_m: reg.precision_m };
    this.mostrarPunto();
    // El punto y las fotos de terreno quedan bloqueados en una corrección.
    this.gps.btn.classList.add('hidden');
    this.gps.wrap.querySelector('.aviso-bloqueo').classList.remove('hidden');
    this.principal.cargarFotos(reg.fotos, true);
    const r = this.ficha.repetible;
    if (r) {
      for (const it of reg[r.f] || []) {
        const { item_id, fotos, orden, ...vals } = it;
        this.agregarItem(vals, { id: item_id, fotos, abrir: false });
      }
    }
    this.cambio();
  }

  // Deja la ficha en blanco. `datosDelDia` repone fecha y evaluador.
  limpiar(conFecha = true, datosDelDia = null) {
    this.editando = null;
    this.punto = null;
    this.root.querySelectorAll('.invalido, .en-blanco').forEach((el) => el.classList.remove('invalido', 'en-blanco'));
    for (const k of this.principal.campos) {
      this.principal.fijar(k.f, k.t === 'varias' ? [] : '');
      if (k.t === 'foto') { delete this.principal.fotos[k.f]; this.principal.mostrarFoto(k.f); }
    }
    this.gps.btn.classList.remove('hidden');
    this.gps.wrap.querySelector('.aviso-bloqueo').classList.add('hidden');
    this.mostrarPunto();
    if (this.itemsCont) { this.itemsCont.innerHTML = ''; this.items = []; }
    if (conFecha) {
      this.principal.fijar('fecha', hoyLocal());
      if (this.principal.ctl.hora) this.principal.fijar('hora', horaLocal());
      if (datosDelDia) for (const [f, v] of Object.entries(datosDelDia)) if (v) this.principal.fijar(f, v);
    }
    this.cambio();
  }

  conDatos() {
    const v = this.principal.valoresCrudos();
    const ignorar = new Set(['fecha', 'hora', 'evaluador']);
    return !!(this.punto || this.items.length || Object.keys(this.principal.fotos).length ||
      Object.entries(v).some(([f, x]) => !ignorar.has(f) && !vacio(x) && this.principal.ctl[f].k.t !== 'auto'));
  }

  valor(f) { return this.principal.valor(f); }
  fijar(f, v) { this.principal.fijar(f, v); this.cambio(); }
}
