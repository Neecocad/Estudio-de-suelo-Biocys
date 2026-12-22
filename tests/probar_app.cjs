// Prueba de la app en Chromium (Playwright) con GPS simulado, una foto de
// prueba y un servidor de sincronización simulado.
// Uso: python3 -m http.server 8765  (en la raíz del repo, en otra terminal)
//      node tests/probar_app.cjs ruta/a/una/foto.jpg
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const FOTO = process.argv[2];
const URL_APP = process.env.URL_APP || 'http://localhost:8765/';
const URL_SYNC = 'https://script.google.com/macros/s/PRUEBA/exec';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, geolocation: { latitude: -33.55, longitude: -70.78 }, permissions: ['geolocation'] });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  p.on('dialog', (d) => d.accept());
  const recibidas = [];
  await ctx.route(URL_SYNC, async (route) => {
    const body = decodeURIComponent(route.request().postData().replace(/^data=/, ''));
    const data = JSON.parse(body);
    recibidas.push(data.parte);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
  });
  await p.goto(URL_APP);
  await p.waitForTimeout(500);

  const ficha = (id) => `.ficha[data-ficha="${id}"]`;
  const campo = (id, f, dentro = '') => `${ficha(id)} ${dentro} .campo[data-f="${f}"]`;
  async function elegirCalicata(id, n) {
    await p.click(`${campo(id, 'calicata')} input`);
    await p.fill(`${campo(id, 'calicata')} input`, `Calicata ${n} `);
    await p.click(`${campo(id, 'calicata')} li[data-valor^="Calicata ${n} "]`);
  }
  // Llena todo lo visible y vacío con un valor válido (primera opción, 30, «A»…).
  async function llenarVisibles(sel) {
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      await p.$$eval(`${sel} .campo:not(.hidden):not([data-f=discontinuidad]):not([data-f=subdivision])`, (ws) => ws.forEach((w) => {
        const chips = w.querySelector('.chips');
        if (chips && !chips.querySelector('[aria-pressed="true"]')) chips.querySelector('.chip').click();
        const s = w.querySelector('select');
        if (s && !s.value) { s.selectedIndex = 1; s.dispatchEvent(new Event('change', { bubbles: true })); }
        const i = w.querySelector('input.numero');
        if (i && i.value === '') { i.value = '30'; i.dispatchEvent(new Event('input', { bubbles: true })); }
        const t = w.querySelector('input[type=text]:not(.numero):not([readonly]):not([role=combobox])');
        if (t && !t.value && !t.closest('.oculto')) { t.value = 'A'; t.dispatchEvent(new Event('input', { bubbles: true })); }
      }));
      await p.waitForTimeout(100);
    }
  }
  async function foto(sel) {
    await p.setInputFiles(`${sel} input[type=file]`, FOTO);
    await p.waitForSelector(`${sel} .foto-preview:not(.hidden)`);
  }

  const elegir = (sel, valor) => p.selectOption(`${sel} select`, valor);
  async function elegirEvaluador(id, texto, nombre) {
    await p.click(`${campo(id, 'evaluador')} input`);
    await p.fill(`${campo(id, 'evaluador')} input`, texto);
    await p.click(`${campo(id, 'evaluador')} li[data-valor="${nombre}"]`);
  }

  // ===== Calicata =====
  await p.click('.selector-ficha [data-ficha="calicata"]');
  await p.click('#btn-guardar');
  {
    const box = await p.textContent('#errores');
    assert.match(box, /Código de calicata: falta completar/, 'sin calicata no se guarda');
    assert.match(box, /falta tomar el punto/, 'sin punto no se guarda');
    assert.doesNotMatch(box, /Fisiografía/, 'lo demás puede quedar en blanco');
  }
  await elegirCalicata('calicata', 12);
  assert.equal(await p.inputValue(`${campo('calicata', 'uh')} input`), 'UH-07');
  // Evaluador: lista en orden alfabético, filtrable al escribir.
  await p.click(`${campo('calicata', 'evaluador')} input`);
  const lista = await p.$$eval(`${campo('calicata', 'evaluador')} li[data-valor]`, (ls) => ls.map((l) => l.dataset.valor));
  assert.deepEqual(lista, ['Barbara Aros', 'Cristian Morales', 'Hector Díaz', 'Mauricio Lemus', 'Nicolás Calderón', 'Sabina Madariaga', 'Otro (especificar)']);
  await p.fill(`${campo('calicata', 'evaluador')} input`, 'nico');
  assert.equal(await p.locator(`${campo('calicata', 'evaluador')} li[data-valor]:visible`).count(), 1, 'el texto filtra la lista');
  await p.click(`${campo('calicata', 'evaluador')} li[data-valor="Nicolás Calderón"]`);
  await foto(campo('calicata', 'foto_entorno')); // toma el punto solo
  assert.ok(await p.inputValue(`${campo('calicata', 'punto')} [data-gps="este"]`));
  assert.equal(await p.locator(campo('calicata', 'pendiente_pct')).count(), 0, 'sin campo pendiente');
  assert.equal(await p.locator(`${ficha('calicata')} .btn-agregar`).count(), 0, 'los horizontes ya no van en la calicata');
  // Porcentajes: entre 0 y 100.
  await p.fill(`${campo('calicata', 'cobertura_vegetal')} input`, '150');
  assert.match(await p.textContent(`${campo('calicata', 'cobertura_vegetal')} .hint.error`), /entre 0 y 100/);
  await p.fill(`${campo('calicata', 'cobertura_vegetal')} input`, '40,5');
  assert.match(await p.textContent(`${campo('calicata', 'cobertura_vegetal')} .hint.error`), /número entero/, 'porcentajes enteros');
  await p.fill(`${campo('calicata', 'cobertura_vegetal')} input`, '40');
  assert.ok(await p.isHidden(`${campo('calicata', 'cobertura_vegetal')} .hint.error`));
  // Elegir una opción = lista desplegable; varias = botones.
  assert.ok(await p.isVisible(campo('calicata', 'tipo_erosion')), 'tipo de erosión siempre visible');
  const orden = await p.$$eval(`${ficha('calicata')} .campo`, (ws) => ws.map((w) => w.dataset.f));
  assert.equal(orden[orden.indexOf('erosion') + 1], 'tipo_erosion');
  assert.equal(orden[orden.indexOf('tipo_erosion') + 1], 'modo_formacion');
  await elegir(campo('calicata', 'erosion'), 'No aparente (E1)');
  await p.click(`${campo('calicata', 'tipo_erosion')} .chip[data-valor="Laminar"]`);
  await p.click('#btn-guardar');
  assert.match(await p.textContent('#errores'), /marca «Sin erosión»/);
  await elegir(campo('calicata', 'erosion'), 'Ligera (E2)');
  assert.ok(await p.locator(`${campo('calicata', 'tipo_erosion')} .chip`).count() > 1, 'tipo de erosión admite varias');
  assert.equal(await p.locator(`${campo('calicata', 'vegetacion')} input[type=text]`).count(), 1, 'vegetación es texto libre');
  await p.fill(`${campo('calicata', 'vegetacion')} input`, 'Espinal abierto con herbáceas');
  await elegir(campo('calicata', 'infiltracion'), 'Evaluada (IN-M)');
  assert.match(await p.textContent(`${campo('calicata', 'infiltracion_tiempo')} label`), /Tiempo de infiltración.*s/);
  await p.fill(`${campo('calicata', 'infiltracion_tiempo')} input`, '45');
  assert.equal(await p.locator(campo('calicata', 'infiltracion_tasa')).count(), 0);
  await elegir(campo('calicata', 'limitante'), 'Roca');
  await p.fill(`${campo('calicata', 'profundidad_excavada')} input`, '80.5');
  assert.equal(await p.inputValue(`${campo('calicata', 'profundidad_excavada')} input`), '80,5', 'el punto se cambia por coma');
  await elegir(campo('calicata', 'profundidad_efectiva'), 'Ligeramente profundo (D3) · 40 a 70 cm');
  await elegir(campo('calicata', 'fisiografia'), 'Otra / planicie (FI-OTR)');
  assert.ok(await p.isVisible(campo('calicata', 'fisiografia_otra')));
  await llenarVisibles(ficha('calicata'));
  await foto(campo('calicata', 'foto_limitante'));
  await p.click('#btn-guardar');
  await p.waitForFunction(() => document.getElementById('count').textContent === '1');
  console.log('✓ calicata guardada (sin horizontes)');

  // ===== Horizontes: dos personas en la misma calicata =====
  // Designación con listas dependientes: [tipo, principal, secundario|sufijo1, sufijo2, discontinuidad, subdivisión]
  const TIPOS_H = { S: 'Simple (S) · ej. B', T: 'Transicional (T) · ej. BC', C: 'Combinado (C) · ej. B/C' };
  async function designar(item, [tipo, h, x, s2, disc, sub, esperado]) {
    const f = (n) => `${item} .campo[data-f="${n}"]`;
    await p.selectOption(`${f('tipo_horizonte')} select`, TIPOS_H[tipo]);
    await p.selectOption(`${f('horizonte_principal')} select`, { label: (await p.$$eval(`${f('horizonte_principal')} option`, (os) => os.map((o) => o.textContent))).find((o) => o.startsWith(h + ' ·')) });
    const elegirPor = async (campo, cod) => {
      const ops = await p.$$eval(`${f(campo)} option`, (os) => os.map((o) => o.textContent));
      await p.selectOption(`${f(campo)} select`, { label: cod ? ops.find((o) => o.startsWith(cod + ' ·')) : 'Sin sufijo' });
    };
    if (tipo === 'S') {
      if (h !== 'R') await elegirPor('sufijo_1', x);
      if (s2 !== undefined) await elegirPor('sufijo_2', s2);
    } else await elegirPor('horizonte_secundario', x);
    if (disc) await p.fill(`${f('discontinuidad')} input`, String(disc));
    if (sub) await p.fill(`${f('subdivision')} input`, String(sub));
    await p.selectOption(`${f('reaparicion')} select`, 'No');
    assert.equal(await p.inputValue(`${f('designacion')} input`), esperado);
  }
  async function registrarHorizontes(quien, texto, designaciones, desde) {
    await p.click('.selector-ficha [data-ficha="horizontes"]');
    await elegirCalicata('horizontes', 12);
    assert.equal(await p.inputValue(`${campo('horizontes', 'uh')} input`), 'UH-07');
    if (quien) await elegirEvaluador('horizontes', texto, quien);
    assert.equal(await p.locator(campo('horizontes', 'n_horizontes')).count(), 0, 'el n.º de horizontes lo cuenta la planilla');
    // El segundo evaluador no toma la foto del perfil (opcional): igual se guarda.
    if (!quien) await foto(campo('horizontes', 'foto_perfil'));
    for (const [i, d] of designaciones.entries()) {
      await p.click(`${ficha('horizontes')} .btn-agregar`);
      const item = `${ficha('horizontes')} details.item:nth-of-type(${i + 1})`;
      await designar(item, d);
      if (i === 0) await p.fill(`${item} .campo[data-f="prof_inicio"] input`, String(desde));
      else assert.equal(await p.inputValue(`${item} .campo[data-f="prof_inicio"] input`), String(desde + i * 15), 'parte donde terminó el anterior');
      await p.fill(`${item} .campo[data-f="prof_fin"] input`, String(desde + (i + 1) * 15 + (desde && i ? 0.5 : 0)).replace('.', ','));
      await llenarVisibles(item);
      await foto(`${item} .campo[data-f="foto_detalle"]`);
    }
    await llenarVisibles(ficha('horizontes'));
    await p.click('#btn-guardar');
  }
  await registrarHorizontes(null, '', [['S', 'O', 'i', undefined, 0, 0, 'Oi'], ['S', 'A', '', undefined, 0, 1, 'A1']], 0);
  await p.waitForFunction(() => document.getElementById('count').textContent === '2');
  await registrarHorizontes('Sabina Madariaga', 'sabi', [['T', 'B', 'C', undefined, 0, 0, 'BC'], ['S', 'B', 't', 'ss', 2, 1, '2Btss1']], 30);
  await p.waitForFunction(() => document.getElementById('count').textContent === '3');
  console.log('✓ horizontes Oi, A1 y BC, 2Btss1 registrados por dos personas');

  // ===== Humedad: la fecha de la calicata se completa sola =====
  await p.click('.selector-ficha [data-ficha="humedad"]');
  assert.equal(await p.inputValue(`${campo('humedad', 'evaluador')} input`), 'Sabina Madariaga', 'evaluador recordado del día');
  await elegirCalicata('humedad', 12);
  await p.waitForFunction(() => document.querySelector('.ficha[data-ficha="humedad"] .campo[data-f="fecha_calicata"] input').value !== '');
  assert.equal(await p.inputValue(`${campo('humedad', 'sector')} input`), 'Q');
  assert.equal(await p.inputValue(`${campo('humedad', 'dias_desde_calicata')} input`), '0');
  await p.click(`${ficha('humedad')} .btn-agregar`);
  const m = `${ficha('humedad')} details.item:nth-of-type(1)`;
  await elegir(`${m} .campo[data-f="realizada"]`, 'Sí (MR-S)');
  await p.fill(`${m} .campo[data-f="rep1"] input`, '10');
  await p.fill(`${m} .campo[data-f="rep2"] input`, '13');
  await llenarVisibles(ficha('humedad'));
  assert.equal(await p.inputValue(`${m} .campo[data-f="promedio"] input`), '17.67'); // 10, 13 y 30 (rep3 rellenada)
  // La foto de la medición es opcional: se guarda sin ella. Sin foto, el punto
  // GPS (que sigue siendo obligatorio) se toma con el botón.
  await p.click(`${campo('humedad', 'punto')} .btn-gps`);
  await p.waitForFunction(() => document.querySelector('.ficha[data-ficha="humedad"] [data-gps="este"]').value !== '');
  await p.click('#btn-guardar');
  await p.waitForFunction(() => document.getElementById('count').textContent === '4');
  console.log('✓ humedad guardada (sin foto de la medición)');

  // ===== Muestras MA + MI (extracción común) y raíces =====
  await p.click('.selector-ficha [data-ficha="muestra"]');
  await elegirCalicata('muestra', 12);
  await p.click(`${campo('muestra', 'muestras')} .chip[data-valor="Análisis químico (MA)"]`);
  await p.click(`${campo('muestra', 'muestras')} .chip[data-valor="Inalterada / densidad con cilindro (MI)"]`);
  assert.equal(await p.inputValue(`${campo('muestra', 'codigo_ma')} input`), 'UH-07-12-MA');
  assert.equal(await p.inputValue(`${campo('muestra', 'codigo_mi')} input`), 'UH-07-12-MI');
  await p.fill(`${campo('muestra', 'profundidad_real')} input`, '35');
  assert.match(await p.textContent(`${campo('muestra', 'profundidad_real')} .hint.warn`), /objetivo es 40 cm/);
  await llenarVisibles(ficha('muestra'));
  await foto(campo('muestra', 'foto_ma'));
  // La foto de la muestra MI es opcional: se guarda sin ella.
  await p.click('#btn-guardar');
  await p.waitForFunction(() => document.getElementById('count').textContent === '5');

  await p.click('.selector-ficha [data-ficha="raices"]');
  // Evaluador fuera de la lista: «Otro (especificar)» + nombre en mayúsculas.
  await elegirEvaluador('raices', 'otro', 'Otro (especificar)');
  await p.fill(`${campo('raices', 'evaluador')} .otro input`, 'ana pérez');
  assert.equal(await p.inputValue(`${campo('raices', 'evaluador')} .otro input`), 'ANA PÉREZ');
  await p.fill(`${campo('raices', 'codigo_individuo')} input`, 'ind-5');
  await p.click(`${campo('raices', 'uh')} input`);
  await p.click(`${campo('raices', 'uh')} li[data-valor="UH-07"]`);
  await p.fill(`${campo('raices', 'altura')} input`, '75');
  assert.equal(await p.inputValue(`${campo('raices', 'categoria_altura')} input`), '60–150 cm (CA-2)');
  await p.fill(`${campo('raices', 'anio_plantacion')} input`, '2022');
  await llenarVisibles(ficha('raices'));
  await foto(campo('raices', 'foto_individuo'));
  // Sin la foto del sistema radicular no se guarda (las fotos son obligatorias)…
  await p.click('#btn-guardar');
  assert.match(await p.textContent('#errores'), /Fotografía del sistema radicular: falta la fotografía/);
  await foto(campo('raices', 'foto_raices'));
  // …pero un dato sin respuesta (la vitalidad) puede quedar en blanco.
  await p.selectOption(`${campo('raices', 'vitalidad')} select`, '');
  await p.click('#btn-guardar');
  await p.waitForFunction(() => document.getElementById('count').textContent === '6');
  await p.click('.tab[data-view="list"]');
  assert.match(await p.textContent('.card:has(strong:text-is("Raíces · Individuo IND-5 · UH-07")) .card-sub.blanco'), /1 en blanco/);
  await p.click('.tab[data-view="form"]');
  // La lista usa miniaturas pequeñas, no las fotos completas (memoria en iPhone).
  const tamanos = await p.$$eval('#lista img.card-foto', (is) => is.map((i) => i.src.length));
  assert.ok(tamanos.length >= 5 && tamanos.every((n) => n < 30000), `miniaturas livianas: ${tamanos}`);
  console.log('✓ muestras y raíces guardadas (raíces con un campo en blanco)');

  // ===== Corrección del primer registro de horizontes: punto y fotos bloqueados; se quita A1 =====
  await p.click('.tab[data-view="list"]');
  await p.locator('.card:has(strong:text-is("Horizontes · Calicata 12 · UH-07"))').last().locator('[data-accion="editar"]').click();
  await p.waitForTimeout(300);
  assert.ok(await p.isVisible('#aviso-edicion'));
  assert.ok(await p.isHidden(`${campo('horizontes', 'punto')} .btn-gps`), 'punto bloqueado');
  assert.ok(await p.isHidden(`${campo('horizontes', 'foto_perfil')} .btn-foto`), 'foto bloqueada');
  assert.equal(await p.locator(`${ficha('horizontes')} details.item`).count(), 2);
  assert.equal(await p.inputValue(`${ficha('horizontes')} details.item:nth-of-type(2) .campo[data-f="designacion"] input`), 'A1');
  assert.equal(await p.inputValue(`${ficha('horizontes')} details.item:nth-of-type(1) .campo[data-f="sufijo_1"] select`), 'i · Materia orgánica ligeramente descompuesta');
  // Listas dependientes: cambiar el horizonte limpia el sufijo incompatible; «Otra designación» exige observación.
  {
    const it = `${ficha('horizontes')} details.item:nth-of-type(1)`;
    await p.click(`${it} summary`);
    await p.selectOption(`${it} .campo[data-f="horizonte_principal"] select`, 'B · Mineral subsuperficial');
    assert.equal(await p.inputValue(`${it} .campo[data-f="sufijo_1"] select`), '', 'sufijo «i» no existe para B');
    assert.equal(await p.locator(`${it} .campo[data-f="sufijo_1"] option`).count(), 24, '— Selecciona — + Sin sufijo + 22 de B');
    await p.selectOption(`${it} .campo[data-f="tipo_horizonte"] select`, 'Otra designación (revisión técnica)');
    await p.fill(`${it} .campo[data-f="otra_designacion"] input`, 'Oe');
    await p.click('#btn-guardar');
    assert.match(await p.textContent('#errores'), /justificación/);
    await p.fill(`${it} .campo[data-f="observaciones"] textarea`, 'Mezcla de materia orgánica moderada y ligera');
    assert.equal(await p.inputValue(`${it} .campo[data-f="revision_tecnica"] input`), 'Pendiente de revisión técnica');
  }
  await p.click(`${ficha('horizontes')} details.item:nth-of-type(2) summary`);
  await p.click(`${ficha('horizontes')} details.item:nth-of-type(2) [data-accion="quitar"]`);
  await p.click('#btn-guardar');
  await p.waitForSelector('#view-list.active');
  console.log('✓ corrección guardada');

  // ===== Sincronizar =====
  await p.click('.tab[data-view="sync"]');
  await p.click('.config summary');
  await p.fill('#sync-url', URL_SYNC);
  await p.dispatchEvent('#sync-url', 'change');
  await p.click('#btn-sync');
  await p.waitForFunction(() => /Sincronizados 6 de 6/.test(document.getElementById('sync-info').textContent));
  const porTipo = recibidas.reduce((o, x) => ({ ...o, [x.tipo]: (o[x.tipo] || 0) + 1 }), {});
  assert.deepEqual(porTipo, { calicata: 1, horizontes: 2, horizonte: 3, humedad: 1, medicion_humedad: 1, muestra: 1, raices: 1 });
  const cal = recibidas.find((x) => x.tipo === 'calicata');
  assert.equal(cal.carpeta, 'Calicata 12 - Nicolás Calderón/Descripción');
  const regsHz = recibidas.filter((x) => x.tipo === 'horizontes');
  assert.deepEqual(regsHz.map((x) => x.carpeta).sort(), ['Calicata 12 - Nicolás Calderón/Horizontes', 'Calicata 12 - Sabina Madariaga/Horizontes']);
  assert.deepEqual(regsHz.map((x) => x.datos.horizontes_registrados).map(Number).sort(), [1, 2], 'cuántos horizontes trae cada evaluador');
  const sabina = regsHz.find((x) => x.datos.evaluador === 'Sabina Madariaga');
  assert.equal(sabina.datos.foto_perfil || '', '', 'foto del perfil omitida');
  assert.equal(sabina.datos.en_blanco, '', 'una foto opcional no cuenta como en blanco');
  assert.ok(recibidas.filter((x) => x.tipo === 'horizonte').every((x) => !('moteados_color' in x.datos)), 'sin color de moteados');
  assert.equal(cal.datos.evaluador, 'Nicolás Calderón');
  assert.match(cal.datos.foto_entorno, /^C12_\d{8}_Calicata_Entorno\.jpg$/);
  assert.equal(cal.datos.profundidad_efectiva, 'Ligeramente profundo (D3) · 40 a 70 cm');
  assert.equal(cal.datos.vegetacion, 'Espinal abierto con herbáceas');
  assert.equal(cal.datos.profundidad_excavada, 80.5, 'decimal con coma llega como número');
  assert.equal(cal.datos.infiltracion_tiempo, 45);
  const hz = recibidas.filter((x) => x.tipo === 'horizonte');
  assert.deepEqual(hz.map((x) => x.datos.designacion).sort(), ['2Btss1', 'BC', 'Oe']);
  assert.equal(hz.find((x) => x.datos.designacion === 'Oe').datos.revision_tecnica, 'Pendiente de revisión técnica');
  assert.equal(hz.find((x) => x.datos.designacion === '2Btss1').datos.sufijo_2, 'ss · Superficies de fricción (slickensides)');
  assert.ok(hz.every((x) => x.datos.calicata === '12'));
  assert.equal(hz.find((x) => x.datos.designacion === '2Btss1').datos.prof_fin, 60.5, 'profundidad con coma decimal');
  assert.match(hz.find((x) => x.datos.designacion === '2Btss1').fotos.foto_detalle.nombre, /\.jpg$/);
  assert.match(hz[0].fotos.foto_detalle.nombre, /^C12_\d{8}_Horizontes-.{4}_H1-/);
  const mu = recibidas.find((x) => x.tipo === 'muestra');
  assert.equal(mu.datos.codigo_mi, 'UH-07-12-MI');
  assert.ok(mu.fotos.foto_ma && !mu.fotos.foto_mi, 'foto MA sí, MI omitida');
  assert.equal(mu.datos.en_blanco, '', 'una foto opcional no cuenta como en blanco');
  assert.equal(recibidas.find((x) => x.tipo === 'raices').datos.evaluador, 'ANA PÉREZ');
  assert.equal(recibidas.find((x) => x.tipo === 'raices').datos.en_blanco, 'Vitalidad');
  assert.equal(cal.datos.en_blanco, '');
  assert.ok(recibidas.every((x) => !('miniatura' in x.datos)), 'la miniatura no viaja a la planilla');
  const hum = recibidas.find((x) => x.tipo === 'humedad');
  assert.equal(hum.datos.en_blanco, '', 'sin foto de medición no cuenta como en blanco');
  assert.deepEqual(Object.keys(recibidas.find((x) => x.tipo === 'medicion_humedad').fotos), []);
  await p.waitForFunction(() => document.getElementById('n-pendientes').textContent === '0');
  console.log('✓ sincronizado:', JSON.stringify(porTipo));

  // Registros guardados antes de la v16 no tienen miniatura: se crea sola al ver la lista.
  await p.evaluate(() => new Promise((ok) => {
    indexedDB.open('suelo-santiago-solar').onsuccess = (e) => {
      const t = e.target.result.transaction('registros', 'readwrite');
      const st = t.objectStore('registros');
      st.openCursor().onsuccess = (ev) => { const c = ev.target.result; if (c) { const v = c.value; delete v.miniatura; c.update(v); c.continue(); } };
      t.oncomplete = ok;
    };
  }));
  const sincAntes = await p.textContent('#n-sincronizadas');
  await p.click('.tab[data-view="list"]');
  await p.waitForFunction(() => document.querySelectorAll('#lista img.card-foto').length >= 5);
  assert.ok((await p.$$eval('#lista img.card-foto', (is) => is.map((i) => i.src.length))).every((n) => n < 30000));
  await p.click('.tab[data-view="sync"]');
  assert.equal(await p.textContent('#n-sincronizadas'), sincAntes, 'crear miniaturas no cambia el estado de sincronización');

  // Excel sin internet
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btn-excel')]);
  assert.match(dl.suggestedFilename(), /\.xlsx$/);
  await p.screenshot({ path: process.env.CAPTURA || 'captura-sync.png' });
  assert.deepEqual(errores, [], 'sin errores en la consola');
  console.log('✅ App: todas las pruebas pasaron');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
