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
      await p.$$eval(`${sel} .campo:not(.hidden)`, (ws) => ws.forEach((w) => {
        const chips = w.querySelector('.chips');
        if (chips && !chips.querySelector('[aria-pressed="true"]')) chips.querySelector('.chip').click();
        const s = w.querySelector('select');
        if (s && !s.value) { s.selectedIndex = 1; s.dispatchEvent(new Event('change', { bubbles: true })); }
        const i = w.querySelector('input[type=number]');
        if (i && i.value === '') { i.value = '30'; i.dispatchEvent(new Event('input', { bubbles: true })); }
        const t = w.querySelector('input[type=text]:not([readonly]):not([role=combobox])');
        if (t && !t.value && !t.closest('.oculto')) { t.value = 'A'; t.dispatchEvent(new Event('input', { bubbles: true })); }
      }));
      await p.waitForTimeout(100);
    }
  }
  async function foto(sel) {
    await p.setInputFiles(`${sel} input[type=file]`, FOTO);
    await p.waitForSelector(`${sel} .foto-preview:not(.hidden)`);
  }

  // ===== Calicata =====
  await p.click('.selector-ficha [data-ficha="calicata"]');
  await elegirCalicata('calicata', 12);
  assert.equal(await p.inputValue(`${campo('calicata', 'uh')} input`), 'UH-07');
  await p.fill(`${campo('calicata', 'evaluador')} input`, 'ana pérez');
  assert.equal(await p.inputValue(`${campo('calicata', 'evaluador')} input`), 'ANA PÉREZ');
  await foto(campo('calicata', 'foto_entorno')); // toma el punto solo
  assert.ok(await p.inputValue(`${campo('calicata', 'punto')} [data-gps="este"]`));
  await p.fill(`${campo('calicata', 'pendiente_pct')} input`, '12');
  assert.equal(await p.inputValue(`${campo('calicata', 'pendiente_clase')} input`), 'Fuertemente inclinado (E)');
  await p.click(`${campo('calicata', 'erosion')} .chip[data-valor="Ligera (E2)"]`);
  assert.ok(await p.isVisible(campo('calicata', 'tipo_erosion')), 'tipo de erosión aparece con erosión ≠ E1');
  await p.click(`${campo('calicata', 'limitante')} .chip[data-valor="Roca"]`);
  await p.fill(`${campo('calicata', 'profundidad_excavada')} input`, '80');
  await p.fill(`${campo('calicata', 'profundidad_efectiva')} input`, '60');
  assert.equal(await p.inputValue(`${campo('calicata', 'profundidad_efectiva_clase')} input`), 'Ligeramente profundo (D3)');
  await p.click(`${campo('calicata', 'fisiografia')} .chip[data-valor="Otra / planicie (FI-OTR)"]`);
  assert.ok(await p.isVisible(campo('calicata', 'fisiografia_otra')));
  await llenarVisibles(ficha('calicata'));
  await foto(campo('calicata', 'foto_limitante'));
  await foto(campo('calicata', 'foto_perfil'));

  // Guardar sin horizontes: debe pedir al menos uno.
  await p.click('#btn-guardar');
  assert.match(await p.textContent('#errores'), /agrega al menos un horizonte/);

  // Horizontes O, A1, A2, B
  for (const [i, d] of ['O', 'A1', 'A2', 'B'].entries()) {
    await p.click(`${ficha('calicata')} .btn-agregar`);
    const item = `${ficha('calicata')} details.item:nth-of-type(${i + 1})`;
    await p.fill(`${item} .campo[data-f="designacion"] input`, d.toLowerCase());
    if (i > 0) assert.equal(await p.inputValue(`${item} .campo[data-f="prof_inicio"] input`), String(i * 15), 'parte donde terminó el anterior');
    await p.fill(`${item} .campo[data-f="prof_fin"] input`, String((i + 1) * 15));
    await llenarVisibles(item);
    await foto(`${item} .campo[data-f="foto_detalle"]`);
  }
  assert.equal(await p.inputValue(`${campo('calicata', 'n_horizontes')} input`), '4');
  await p.click('#btn-guardar');
  await p.waitForFunction(() => document.getElementById('count').textContent === '1');
  console.log('✓ calicata con 4 horizontes guardada');

  // ===== Humedad: la fecha de la calicata se completa sola =====
  await p.click('.selector-ficha [data-ficha="humedad"]');
  assert.equal(await p.inputValue(`${campo('humedad', 'evaluador')} input`), 'ANA PÉREZ', 'evaluador recordado del día');
  await elegirCalicata('humedad', 12);
  await p.waitForFunction(() => document.querySelector('.ficha[data-ficha="humedad"] .campo[data-f="fecha_calicata"] input').value !== '');
  assert.equal(await p.inputValue(`${campo('humedad', 'sector')} input`), 'Q');
  assert.equal(await p.inputValue(`${campo('humedad', 'dias_desde_calicata')} input`), '0');
  await p.click(`${ficha('humedad')} .btn-agregar`);
  const m = `${ficha('humedad')} details.item:nth-of-type(1)`;
  await p.click(`${m} .campo[data-f="realizada"] .chip[data-valor="Sí (MR-S)"]`);
  await p.fill(`${m} .campo[data-f="rep1"] input`, '10');
  await p.fill(`${m} .campo[data-f="rep2"] input`, '13');
  await llenarVisibles(ficha('humedad'));
  assert.equal(await p.inputValue(`${m} .campo[data-f="promedio"] input`), '17.67'); // 10, 13 y 30 (rep3 rellenada)
  await foto(`${m} .campo[data-f="foto_medicion"]`);
  await p.click('#btn-guardar');
  await p.waitForFunction(() => document.getElementById('count').textContent === '2');
  console.log('✓ humedad guardada');

  // ===== Muestra (aviso de 40 cm) y raíces =====
  await p.click('.selector-ficha [data-ficha="muestra"]');
  await elegirCalicata('muestra', 12);
  await p.click(`${campo('muestra', 'tipo_muestra')} .chip[data-valor="Inalterada / densidad con cilindro (MI)"]`);
  assert.equal(await p.inputValue(`${campo('muestra', 'codigo_muestra')} input`), 'UH-07-12-MI');
  await p.fill(`${campo('muestra', 'profundidad_real')} input`, '35');
  assert.match(await p.textContent(`${campo('muestra', 'profundidad_real')} .hint.warn`), /objetivo es 40 cm/);
  await llenarVisibles(ficha('muestra'));
  await foto(campo('muestra', 'foto_extraccion'));
  await p.click('#btn-guardar');
  await p.waitForFunction(() => document.getElementById('count').textContent === '3');

  await p.click('.selector-ficha [data-ficha="raices"]');
  await p.fill(`${campo('raices', 'codigo_individuo')} input`, 'ind-5');
  await p.click(`${campo('raices', 'uh')} input`);
  await p.click(`${campo('raices', 'uh')} li[data-valor="UH-07"]`);
  await p.fill(`${campo('raices', 'altura')} input`, '75');
  assert.equal(await p.inputValue(`${campo('raices', 'categoria_altura')} input`), '60–150 cm (CA-2)');
  await p.fill(`${campo('raices', 'anio_plantacion')} input`, '2022');
  await llenarVisibles(ficha('raices'));
  await foto(campo('raices', 'foto_individuo'));
  await foto(campo('raices', 'foto_raices'));
  await p.click('#btn-guardar');
  await p.waitForFunction(() => document.getElementById('count').textContent === '4');
  console.log('✓ muestra y raíces guardadas');

  // ===== Corrección de la calicata: punto y fotos bloqueados; se quita A2 =====
  await p.click('.tab[data-view="list"]');
  await p.click('.card:has(strong:text-is("Calicata 12 · UH-07")) [data-accion="editar"]');
  await p.waitForTimeout(300);
  assert.ok(await p.isVisible('#aviso-edicion'));
  assert.ok(await p.isHidden(`${campo('calicata', 'punto')} .btn-gps`), 'punto bloqueado');
  assert.ok(await p.isHidden(`${campo('calicata', 'foto_entorno')} .btn-foto`), 'foto bloqueada');
  assert.equal(await p.locator(`${ficha('calicata')} details.item`).count(), 4);
  await p.click(`${ficha('calicata')} details.item:nth-of-type(3) summary`);
  await p.click(`${ficha('calicata')} details.item:nth-of-type(3) [data-accion="quitar"]`);
  await p.click('#btn-guardar');
  await p.waitForSelector('#view-list.active');
  console.log('✓ corrección guardada');

  // ===== Sincronizar =====
  await p.click('.tab[data-view="sync"]');
  await p.click('.config summary');
  await p.fill('#sync-url', URL_SYNC);
  await p.dispatchEvent('#sync-url', 'change');
  await p.click('#btn-sync');
  await p.waitForFunction(() => /Sincronizados 4 de 4/.test(document.getElementById('sync-info').textContent));
  const porTipo = recibidas.reduce((o, x) => ({ ...o, [x.tipo]: (o[x.tipo] || 0) + 1 }), {});
  assert.deepEqual(porTipo, { calicata: 1, horizonte: 3, humedad: 1, medicion_humedad: 1, muestra: 1, raices: 1 });
  const cal = recibidas.find((x) => x.tipo === 'calicata');
  assert.equal(cal.hijos.ids.length, 3);
  assert.equal(cal.carpeta, 'Calicata 12');
  assert.match(cal.datos.foto_entorno, /^C12_\d{8}_Calicata_Entorno\.jpg$/);
  const hz = recibidas.filter((x) => x.tipo === 'horizonte').map((x) => x.datos.designacion);
  assert.deepEqual(hz, ['O', 'A1', 'B']);
  assert.match(recibidas.find((x) => x.tipo === 'horizonte').fotos.foto_detalle.nombre, /_H1-O_Detalle\.jpg$/);
  await p.waitForFunction(() => document.getElementById('n-pendientes').textContent === '0');
  console.log('✓ sincronizado:', JSON.stringify(porTipo));

  // Excel sin internet
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btn-excel')]);
  assert.match(dl.suggestedFilename(), /\.xlsx$/);
  await p.screenshot({ path: process.env.CAPTURA || 'captura-sync.png' });
  assert.deepEqual(errores, [], 'sin errores en la consola');
  console.log('✅ App: todas las pruebas pasaron');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
