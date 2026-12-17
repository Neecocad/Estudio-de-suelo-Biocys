/**
 * Estudio de suelo · Santiago Solar (Biocys) — Web App de sincronización.
 *
 * Recibe lo que envía la app del celular (botón "Sincronizar") y:
 *   1. guarda las fotografías en Drive, en  Fotografías / Calicata NN - Evaluador / Tipo /  (o
 *      Fotografías / Raíces / AAAAMMDD_UH /  para la ficha de raíces);
 *   2. escribe (o actualiza) una fila por registro en su hoja:
 *        Calicatas · Registro horizontes · Horizontes · Muestras · Humedad · Mediciones humedad · Raíces
 *   3. mantiene la hoja "Avance": las 46 calicatas planificadas y, para cada
 *      una, si ya está descrita, cuántos horizontes, muestras y mediciones de
 *      humedad tiene (fórmulas que se actualizan solas).
 *
 * La app envía POR PARTES: el registro principal con sus fotos y, aparte, cada
 * horizonte o medición de humedad con la suya. Así cada llamada es corta y
 * nunca choca con el límite de tiempo de Apps Script.
 *
 * Es idempotente (enviar dos veces lo mismo no duplica nada): la fila se busca
 * por su ID y la foto por el enlace de esa fila o por su nombre en la carpeta.
 *
 * Correcciones (registros editados en la app): la fila se actualiza en su
 * lugar. Si la foto es la misma imagen (mismo tamaño) solo se renombra o
 * mueve; si cambió su etiqueta, se sube la nueva y la anterior va a la
 * papelera. Si en la corrección se quitó un horizonte o una medición, su fila
 * se borra y su foto va a la papelera. Nunca quedan dos fotos para un campo.
 *
 * --- Instalación --- (guía detallada: apps-script/COMO-INSTALAR.md)
 * 1. Crea la planilla (p. ej. «BD_Estudio de suelo Santiago Solar») en la
 *    carpeta de Drive donde quieras las fotos → Extensiones → Apps Script.
 *    Borra todo, pega este archivo y guarda.
 * 2. Ejecuta una vez la función `instalar` (crea las hojas y el Avance).
 * 3. Implementar → Nueva implementación → Aplicación web:
 *      - Ejecutar como: Yo
 *      - Quién tiene acceso: Cualquier persona
 * 4. Copia la URL .../exec y pégala en la app (Sincronizar → Configuración).
 * 5. Para actualizar este archivo más adelante NO crees otra implementación:
 *    Implementar → Administrar implementaciones → editar (lápiz) →
 *    Versión: Nueva versión → Implementar. Así la URL no cambia.
 */

// Planilla del estudio de suelo (lo que va entre /d/ y /edit en su URL).
// Vacío = la planilla en la que está pegado este script.
const SPREADSHEET_ID = '1k1chXxp4f7sYph6sOtWFeCA55BSxOzntSQcPvPu8rDU';
// Vacío = la carpeta donde está la planilla. Dentro se crea «Fotografías».
const CARPETA_BD_ID = '';
const CARPETA_FOTOS = 'Fotografías';

const VERSION_SCRIPT = 'v5';
const TIPO_PAQUETE = 'suelo_santiago_solar';

// <COLUMNAS> (generado por tools/generar_columnas.mjs desde js/fichas.js: no editar a mano)
const TIPOS = {
  calicata: {
    hoja: "Calicatas",
    id: "record_id",
    fotos: ["foto_entorno","foto_limitante"],
    texto: ["calicata","uh","fecha","evaluador","exposicion","forma_pendiente","pedregosidad_superficial","vegetacion","erosion","tipo_erosion","modo_formacion","fisiografia","fisiografia_otra","material_origen","material_origen_otro","infiltracion","profundidad_efectiva","limitante","limitante_otra","drenaje","huso","fecha_creacion","record_id","en_blanco"],
    columnas: [
      ["Código de calicata","calicata"],
      ["Unidad homogénea","uh"],
      ["Fecha de evaluación","fecha"],
      ["Evaluador","evaluador"],
      ["Coordenada Este","utm_este"],
      ["Coordenada Norte","utm_norte"],
      ["Altitud (m s.n.m.)","altitud"],
      ["Fotografía del entorno","foto_entorno"],
      ["Exposición","exposicion"],
      ["Forma de pendiente","forma_pendiente"],
      ["Pedregosidad superficial","pedregosidad_superficial"],
      ["Cobertura vegetal (%)","cobertura_vegetal"],
      ["Vegetación (estrato dominante)","vegetacion"],
      ["Afloramientos rocosos (%)","afloramientos"],
      ["Erosión","erosion"],
      ["Tipo de erosión","tipo_erosion"],
      ["Modo de formación","modo_formacion"],
      ["Fisiografía","fisiografia"],
      ["Fisiografía (especificar paisaje)","fisiografia_otra"],
      ["Material de origen","material_origen"],
      ["Material de origen (especificar)","material_origen_otro"],
      ["Infiltración","infiltracion"],
      ["Tiempo de infiltración (s)","infiltracion_tiempo"],
      ["Profundidad excavada (cm)","profundidad_excavada"],
      ["Profundidad efectiva","profundidad_efectiva"],
      ["Limitante","limitante"],
      ["Limitante (especificar)","limitante_otra"],
      ["Fotografía de la limitante","foto_limitante"],
      ["Drenaje","drenaje"],
      ["Huso UTM","huso"],
      ["Latitud","latitud"],
      ["Longitud","longitud"],
      ["Precisión GPS (m)","precision_m"],
      ["Registrado en la app","fecha_creacion"],
      ["Sincronizado","_sincronizado"],
      ["Versión app","_version_app"],
      ["ID registro","record_id"],
      ["Campos en blanco","en_blanco"],
    ],
  },
  horizontes: {
    hoja: "Registro horizontes",
    id: "record_id",
    fotos: ["foto_perfil"],
    texto: ["calicata","uh","fecha","evaluador","horizontes_registrados","huso","fecha_creacion","record_id","en_blanco"],
    columnas: [
      ["Código de calicata","calicata"],
      ["Unidad homogénea","uh"],
      ["Fecha de evaluación","fecha"],
      ["Evaluador","evaluador"],
      ["Coordenada Este","utm_este"],
      ["Coordenada Norte","utm_norte"],
      ["Fotografía del perfil completo","foto_perfil"],
      ["Horizontes en este registro","horizontes_registrados"],
      ["Huso UTM","huso"],
      ["Latitud","latitud"],
      ["Longitud","longitud"],
      ["Precisión GPS (m)","precision_m"],
      ["Registrado en la app","fecha_creacion"],
      ["Sincronizado","_sincronizado"],
      ["Versión app","_version_app"],
      ["ID registro","record_id"],
      ["Campos en blanco","en_blanco"],
    ],
  },
  horizonte: {
    hoja: "Horizontes",
    id: "item_id",
    fotos: ["foto_detalle"],
    texto: ["calicata","uh","fecha","evaluador","tipo_horizonte","horizonte_principal","horizonte_secundario","sufijo_1","sufijo_2","reaparicion","otra_designacion","designacion","revision_tecnica","limite","forma_limite","color_munsell","estructura","consistencia_seca","consistencia_humeda","adhesividad","plasticidad","textura","pedregosidad_sub_clase","raices_cantidad","raices_diametro","porosidad","porosidad_cantidad","porosidad_forma","moteados","cementacion","humedad_observable","observaciones","fecha_creacion","record_id","item_id"],
    columnas: [
      ["Código de calicata","calicata"],
      ["Unidad homogénea","uh"],
      ["Fecha de evaluación","fecha"],
      ["Evaluador","evaluador"],
      ["N° de horizonte","orden"],
      ["Tipo de horizonte","tipo_horizonte"],
      ["Horizonte principal","horizonte_principal"],
      ["Horizonte secundario","horizonte_secundario"],
      ["Sufijo 1","sufijo_1"],
      ["Sufijo 2","sufijo_2"],
      ["Discontinuidad litológica","discontinuidad"],
      ["Subdivisión vertical","subdivision"],
      ["Reaparición de horizonte","reaparicion"],
      ["Otra designación","otra_designacion"],
      ["Designación","designacion"],
      ["Revisión técnica","revision_tecnica"],
      ["Profundidad de inicio (cm)","prof_inicio"],
      ["Profundidad de término (cm)","prof_fin"],
      ["Límite","limite"],
      ["Forma del límite","forma_limite"],
      ["Color (Munsell)","color_munsell"],
      ["Estructura","estructura"],
      ["Consistencia en seco","consistencia_seca"],
      ["Consistencia en húmedo","consistencia_humeda"],
      ["Adhesividad (mojado)","adhesividad"],
      ["Plasticidad (mojado)","plasticidad"],
      ["Textura","textura"],
      ["Pedregosidad subsuperficial (%)","pedregosidad_sub_pct"],
      ["Clase de pedregosidad subsuperficial","pedregosidad_sub_clase"],
      ["Raíces: cantidad","raices_cantidad"],
      ["Raíces: diámetros presentes","raices_diametro"],
      ["Porosidad: tamaño","porosidad"],
      ["Porosidad: cantidad","porosidad_cantidad"],
      ["Porosidad: forma","porosidad_forma"],
      ["Moteados","moteados"],
      ["Cementación","cementacion"],
      ["Humedad observable","humedad_observable"],
      ["Observaciones","observaciones"],
      ["Fotografía de detalle del horizonte","foto_detalle"],
      ["Registrado en la app","fecha_creacion"],
      ["Sincronizado","_sincronizado"],
      ["Versión app","_version_app"],
      ["ID registro","record_id"],
      ["ID ítem","item_id"],
    ],
  },
  muestra: {
    hoja: "Muestras",
    id: "record_id",
    fotos: ["foto_ma","foto_mi"],
    texto: ["calicata","uh","muestras","codigo_ma","codigo_mi","fecha","hora","evaluador","limitante","limitante_otra","en_limite","horizonte","observaciones","huso","fecha_creacion","record_id","en_blanco"],
    columnas: [
      ["Código de calicata","calicata"],
      ["Unidad homogénea","uh"],
      ["Muestras tomadas","muestras"],
      ["Código muestra análisis químico","codigo_ma"],
      ["Código muestra inalterada (cilindro)","codigo_mi"],
      ["Fecha de extracción","fecha"],
      ["Hora de extracción","hora"],
      ["Responsable","evaluador"],
      ["Coordenada Este","utm_este"],
      ["Coordenada Norte","utm_norte"],
      ["Profundidad real de extracción (cm)","profundidad_real"],
      ["Limitante para la extracción","limitante"],
      ["Limitante (describir)","limitante_otra"],
      ["¿La muestra está en el límite entre dos horizontes?","en_limite"],
      ["Horizonte de procedencia","horizonte"],
      ["Fotografía muestra análisis químico","foto_ma"],
      ["Fotografía muestra inalterada (cilindro)","foto_mi"],
      ["Observaciones generales","observaciones"],
      ["Huso UTM","huso"],
      ["Latitud","latitud"],
      ["Longitud","longitud"],
      ["Precisión GPS (m)","precision_m"],
      ["Registrado en la app","fecha_creacion"],
      ["Sincronizado","_sincronizado"],
      ["Versión app","_version_app"],
      ["ID registro","record_id"],
      ["Campos en blanco","en_blanco"],
    ],
  },
  humedad: {
    hoja: "Humedad",
    id: "record_id",
    fotos: [],
    texto: ["calicata","uh","sector","fecha","evaluador","fecha_calicata","humedad_superficial","observaciones","huso","fecha_creacion","record_id","en_blanco"],
    columnas: [
      ["Código de calicata","calicata"],
      ["Unidad homogénea","uh"],
      ["Sector","sector"],
      ["Fecha de evaluación","fecha"],
      ["Evaluador","evaluador"],
      ["Coordenada Este","utm_este"],
      ["Coordenada Norte","utm_norte"],
      ["Fecha en que se hizo la calicata","fecha_calicata"],
      ["Días desde que se hizo la calicata","dias_desde_calicata"],
      ["Humedad superficial","humedad_superficial"],
      ["Número de mediciones","n_mediciones"],
      ["Observaciones generales","observaciones"],
      ["Huso UTM","huso"],
      ["Latitud","latitud"],
      ["Longitud","longitud"],
      ["Precisión GPS (m)","precision_m"],
      ["Registrado en la app","fecha_creacion"],
      ["Sincronizado","_sincronizado"],
      ["Versión app","_version_app"],
      ["ID registro","record_id"],
      ["Campos en blanco","en_blanco"],
    ],
  },
  medicion_humedad: {
    hoja: "Mediciones humedad",
    id: "item_id",
    fotos: ["foto_medicion"],
    texto: ["calicata","uh","fecha","evaluador","horizonte","realizada","motivo","motivo_otro","observaciones","fecha_creacion","record_id","item_id"],
    columnas: [
      ["Código de calicata","calicata"],
      ["Unidad homogénea","uh"],
      ["Fecha de evaluación","fecha"],
      ["Evaluador","evaluador"],
      ["N° de medición","orden"],
      ["Profundidad real (cm)","profundidad"],
      ["Horizonte asociado","horizonte"],
      ["Medición realizada","realizada"],
      ["Motivo de impedimento","motivo"],
      ["Otro motivo (describir)","motivo_otro"],
      ["Humedad – repetición 1","rep1"],
      ["Humedad – repetición 2","rep2"],
      ["Humedad – repetición 3","rep3"],
      ["Humedad promedio","promedio"],
      ["Observaciones de la medición","observaciones"],
      ["Fotografía de la medición","foto_medicion"],
      ["Registrado en la app","fecha_creacion"],
      ["Sincronizado","_sincronizado"],
      ["Versión app","_version_app"],
      ["ID registro","record_id"],
      ["ID ítem","item_id"],
    ],
  },
  raices: {
    hoja: "Raíces",
    id: "record_id",
    fotos: ["foto_individuo","foto_raices"],
    texto: ["codigo_individuo","codigo_evaluacion","uh","sector","fecha","evaluador","especie","categoria_altura","vitalidad","raiz_principal","continuidad","presencia_raices","diametro_raices","cantidad_raices","observaciones","huso","fecha_creacion","record_id","en_blanco"],
    columnas: [
      ["Código de individuo","codigo_individuo"],
      ["Código de evaluación","codigo_evaluacion"],
      ["Unidad homogénea","uh"],
      ["Sector","sector"],
      ["Fecha de evaluación","fecha"],
      ["Evaluador","evaluador"],
      ["Coordenada Este","utm_este"],
      ["Coordenada Norte","utm_norte"],
      ["Especie","especie"],
      ["Año de plantación","anio_plantacion"],
      ["Altura total (cm)","altura"],
      ["Categoría de altura","categoria_altura"],
      ["Diámetro a la altura del cuello (DAC) (mm)","dac"],
      ["Vitalidad","vitalidad"],
      ["Profundidad excavada (cm)","prof_excavada"],
      ["Profundidad máxima observada de raíces (cm)","prof_max_raices"],
      ["Extensión lateral máxima observada (cm)","extension_lateral"],
      ["Raíz principal identificable","raiz_principal"],
      ["Profundidad observada de la raíz principal (cm)","prof_raiz_principal"],
      ["Continuidad de raíces bajo la excavación","continuidad"],
      ["Presencia de raíces","presencia_raices"],
      ["Diámetro de raíces","diametro_raices"],
      ["Cantidad de raíces","cantidad_raices"],
      ["Fotografía del individuo","foto_individuo"],
      ["Fotografía del sistema radicular","foto_raices"],
      ["Observaciones generales","observaciones"],
      ["Huso UTM","huso"],
      ["Latitud","latitud"],
      ["Longitud","longitud"],
      ["Precisión GPS (m)","precision_m"],
      ["Registrado en la app","fecha_creacion"],
      ["Sincronizado","_sincronizado"],
      ["Versión app","_version_app"],
      ["ID registro","record_id"],
      ["Campos en blanco","en_blanco"],
    ],
  },
};
// </COLUMNAS>

// <CALICATAS> (generado por tools/generar_catalogos.py)
const CALICATAS = [
  ["1", "UH-01", "D"],
  ["2", "UH-02", "F"],
  ["3", "UH-03", "B"],
  ["4", "UH-03", "H"],
  ["5", "UH-04", "F"],
  ["6", "UH-04", "D"],
  ["7", "UH-04", "A"],
  ["8", "UH-05", "I"],
  ["9", "UH-05", "E"],
  ["10", "UH-06", "M"],
  ["11", "UH-07", "T"],
  ["12", "UH-07", "Q"],
  ["13", "UH-07", "U"],
  ["14", "UH-08", "L"],
  ["15", "UH-09", "N"],
  ["16", "UH-10", "L"],
  ["17", "UH-11", "Q"],
  ["18", "UH-12", "B"],
  ["19", "UH-13", "F"],
  ["20", "UH-RD-14", "C"],
  ["21", "UH-RD-15", "D"],
  ["22", "UH-RD-16", "J"],
  ["23", "UH-RD-17", "L"],
  ["24", "UH-RD-18", "P"],
  ["25", "UH-RD-18", "J"],
  ["26", "UH-RD-19", "C"],
  ["27", "UH-RD-20", "O"],
  ["28", "UH-RD-21", "G"],
  ["29", "UH-RD-22", "G"],
  ["30", "UH-RD-23", "J"],
  ["31", "UH-RD-23", "D"],
  ["32", "UH-RD-24", "F"],
  ["33", "UH-RD-25", "A"],
  ["34", "UH-RD-25", "M"],
  ["35", "UH-RD-26", "R"],
  ["36", "UH-RD-26", "O"],
  ["37", "UH-RD-27", "S"],
  ["38", "UH-RD-28", "Q"],
  ["39", "UH-RD-29", "O"],
  ["40", "UH-RD-30", "Q"],
  ["41", "UH-RD-31", "K"],
  ["42", "UH-RD-31", "K"],
  ["43", "UH-RD-32", "I"],
  ["44", "UH-RD-33", "N"],
  ["45", "UH-RD-34", "Q"],
  ["46", "UH-RD-35", "O"],
];
// </CALICATAS>

function doPost(e) {
  // Evita que dos celulares sincronizando a la vez escriban la misma fila.
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const payload = JSON.parse(e.parameter && e.parameter.data ? e.parameter.data : e.postData.contents);
    if (payload.tipo !== TIPO_PAQUETE) {
      return _json({ status: 'error', mensaje: 'Este Web App solo recibe tipo: ' + TIPO_PAQUETE + '. Recibido: ' + payload.tipo });
    }
    const p = payload.parte;
    const cfg = p && TIPOS[p.tipo];
    if (!cfg) return _json({ status: 'error', mensaje: 'Tipo de registro desconocido: ' + (p && p.tipo) });
    const id = p.datos && p.datos[cfg.id];
    if (!id) return _json({ status: 'error', mensaje: 'Falta el ' + cfg.id + ' del registro' });

    const sh = _hoja(p.tipo);
    const fila = _filaDeId(sh, cfg, id);
    const carpeta = _carpeta(p.carpeta);
    const avisos = [];
    const urls = {};
    cfg.fotos.forEach(function (campo) {
      const anterior = fila ? _fotoDeCelda(sh, fila, _col(cfg, campo)) : null;
      const foto = p.fotos && p.fotos[campo];
      if (foto && foto.dataUrl) {
        const r = _guardarFoto(carpeta, foto.dataUrl, foto.nombre, anterior);
        urls[campo] = r.url;
        if (r.aviso) avisos.push(r.aviso);
      } else if (anterior) {
        // En la corrección ese campo ya no aplica (p. ej. «Sin limitante»).
        try { anterior.setTrashed(true); } catch (err) { avisos.push('No se pudo enviar a la papelera ' + anterior.getName()); }
      }
    });
    const n = _escribirFila(sh, cfg, fila, p.datos, payload.version_app, urls);
    if (p.hijos && TIPOS[p.hijos.tipo]) {
      const quitados = _quitarHijosSobrantes(p.hijos.tipo, p.datos.record_id, p.hijos.ids || []);
      if (quitados) avisos.push(quitados + ' fila(s) de ' + TIPOS[p.hijos.tipo].hoja + ' quitadas por la corrección');
    }
    const r = { status: 'ok', hoja: cfg.hoja, fila: n, fotos: urls, carpeta: carpeta.getName(), version_script: VERSION_SCRIPT };
    if (avisos.length) r.aviso = avisos.join(' ');
    // El avance es accesorio: si falla, el registro YA quedó escrito y el envío
    // no se da por fallido (si no, el celular lo reenviaría sin motivo).
    try {
      _asegurarAvance(false);
    } catch (err) {
      r.avance_error = String(err && err.message ? err.message : err);
    }
    return _json(r);
  } catch (err) {
    return _json({ status: 'error', mensaje: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

// Diagnóstico: abrir la URL /exec en el navegador muestra a qué planilla y a
// qué carpeta está conectado este deployment, y si la cuenta tiene acceso.
function doGet() {
  const r = { status: 'ok', mensaje: 'Estudio de suelo – Santiago Solar – API activa', version_script: VERSION_SCRIPT };
  try {
    const ss = _ss();
    r.planilla = ss.getName();
    r.planilla_url = ss.getUrl();
    r.hojas = ss.getSheets().map(function (h) { return h.getName(); });
  } catch (err) {
    r.status = 'error';
    r.mensaje = 'No se pudo abrir la planilla: ' + err;
  }
  try {
    r.carpeta = _carpetaBase().getName();
  } catch (err) {
    r.status = 'error';
    r.mensaje = 'No se pudo abrir la carpeta de fotos: ' + err;
  }
  return _json(r);
}

// Crea todas las hojas y el avance de una vez (ejecutar desde el editor).
function instalar() {
  Object.keys(TIPOS).forEach(_hoja);
  _asegurarAvance(true);
}

function reconstruirAvance() {
  _asegurarAvance(true);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Estudio de suelo')
    .addItem('Reconstruir hoja Avance', 'reconstruirAvance')
    .addToUi();
}

// ---------- Hojas ----------

function _ss() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

// Las columnas se ubican POR SU TÍTULO en la fila 1 de la hoja, no por su
// posición: si la ficha cambia (se quita un campo, se renombra otro), los datos
// que ya están en la planilla no se corren. `_hoja()` arma este mapa.
const _MAPAS = {};

function _col(cfg, campo) {
  const mapa = _MAPAS[cfg.hoja];
  if (mapa) return mapa[campo] || 0;
  return cfg.columnas.findIndex(function (c) { return c[1] === campo; }) + 1;
}

function _letra(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; }
  return s;
}

function _hoja(tipo) {
  const cfg = TIPOS[tipo];
  const ss = _ss();
  let sh = ss.getSheetByName(cfg.hoja);
  if (!sh) {
    // La planilla nueva trae una «Hoja 1» vacía: se reutiliza en vez de dejarla sobrando.
    const unica = ss.getSheets().length === 1 ? ss.getSheets()[0] : null;
    sh = unica && unica.getLastRow() === 0 ? unica.setName(cfg.hoja) : ss.insertSheet(cfg.hoja);
  }
  // Sin datos todavía (vacía o solo con títulos): se escriben los títulos
  // completos, por si la ficha cambió de columnas (p. ej. al quitar la pendiente).
  if (sh.getLastRow() <= 1) {
    if (sh.getLastColumn() > cfg.columnas.length) {
      sh.getRange(1, cfg.columnas.length + 1, 1, sh.getLastColumn() - cfg.columnas.length).clearContent();
    }
    sh.getRange(1, 1, 1, cfg.columnas.length)
      .setValues([cfg.columnas.map(function (c) { return c[0]; })])
      .setFontWeight('bold').setWrap(true).setVerticalAlignment('middle');
    sh.setFrozenRows(1);
  } else {
    // Hoja con datos: una columna que la ficha tiene y la hoja no (campo nuevo
    // o renombrado) se agrega AL FINAL. Las columnas que la ficha ya no usa se
    // dejan como están, con sus datos antiguos.
    const titulos = _titulos(sh);
    cfg.columnas.forEach(function (c) {
      if (titulos.indexOf(c[0]) === -1) {
        titulos.push(c[0]);
        sh.getRange(1, titulos.length).setValue(c[0]).setFontWeight('bold').setWrap(true).setVerticalAlignment('middle');
      }
    });
  }
  const titulos = _titulos(sh);
  const mapa = {};
  cfg.columnas.forEach(function (c) { mapa[c[1]] = titulos.indexOf(c[0]) + 1; });
  _MAPAS[cfg.hoja] = mapa;
  return sh;
}

function _titulos(sh) {
  const n = sh.getLastColumn();
  return n ? sh.getRange(1, 1, 1, n).getValues()[0].map(function (t) { return String(t).trim(); }) : [];
}

// Fila del registro (upsert): si ya existe su ID, se sobrescribe; si no, se agrega al final.
function _escribirFila(sh, cfg, filaExistente, d, versionApp, urls) {
  const ahora = Utilities.formatDate(new Date(), 'America/Santiago', 'yyyy-MM-dd HH:mm:ss');
  const valores = cfg.columnas.map(function (col) {
    const campo = col[1];
    if (campo === '_sincronizado') return ahora;
    if (campo === '_version_app') return versionApp || '';
    if (campo === 'fecha_creacion') return _fechaHora(d[campo]);
    const v = d[campo];
    return v === null || v === undefined ? '' : v;
  });
  const fila = filaExistente || sh.getLastRow() + 1;
  // Textos (fechas, códigos de calicata, horizontes…) como texto: así Sheets no
  // reinterpreta «2026-12-14» ni convierte «01» en 1.
  cfg.texto.forEach(function (campo) {
    const c = _col(cfg, campo);
    if (c) sh.getRange(fila, c).setNumberFormat('@');
  });
  // Se escribe por tramos de columnas seguidas, sin tocar las columnas que la
  // ficha ya no usa (conservan sus datos y enlaces antiguos).
  const porCol = cfg.columnas.map(function (c, i) { return [_col(cfg, c[1]), valores[i]]; })
    .sort(function (a, b) { return a[0] - b[0]; });
  let i = 0;
  while (i < porCol.length) {
    let j = i;
    while (j + 1 < porCol.length && porCol[j + 1][0] === porCol[j][0] + 1) j++;
    sh.getRange(fila, porCol[i][0], 1, j - i + 1).setValues([porCol.slice(i, j + 1).map(function (x) { return x[1]; })]);
    i = j + 1;
  }
  // El nombre de cada foto queda como enlace al archivo en Drive.
  Object.keys(urls).forEach(function (campo) {
    sh.getRange(fila, _col(cfg, campo)).setRichTextValue(
      SpreadsheetApp.newRichTextValue().setText(String(d[campo] || 'foto')).setLinkUrl(urls[campo]).build());
  });
  return fila;
}

function _filaDeId(sh, cfg, id) {
  if (sh.getLastRow() < 2) return 0;
  const celda = sh.getRange(2, _col(cfg, cfg.id), sh.getLastRow() - 1, 1)
    .createTextFinder(String(id)).matchEntireCell(true).findNext();
  return celda ? celda.getRow() : 0;
}

// Horizontes o mediciones que ya no están en el registro corregido: se borra
// su fila y su foto va a la papelera. Devuelve cuántas filas se quitaron.
function _quitarHijosSobrantes(tipo, recordId, idsVigentes) {
  const cfg = TIPOS[tipo];
  const sh = _hoja(tipo);
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const cRec = _col(cfg, 'record_id');
  const cId = _col(cfg, 'item_id');
  const recs = sh.getRange(2, cRec, n - 1, 1).getValues();
  const ids = sh.getRange(2, cId, n - 1, 1).getValues();
  let quitadas = 0;
  for (let i = n - 2; i >= 0; i--) { // de abajo hacia arriba, para no correr las filas
    if (String(recs[i][0]) === String(recordId) && idsVigentes.indexOf(String(ids[i][0])) === -1) {
      cfg.fotos.forEach(function (campo) {
        const f = _fotoDeCelda(sh, i + 2, _col(cfg, campo));
        if (f) { try { f.setTrashed(true); } catch (err) { /* queda en Drive */ } }
      });
      sh.deleteRow(i + 2);
      quitadas++;
    }
  }
  return quitadas;
}

// ---------- Fotos ----------

function _carpetaBase() {
  if (CARPETA_BD_ID) return DriveApp.getFolderById(CARPETA_BD_ID);
  const padres = DriveApp.getFileById(_ss().getId()).getParents();
  if (!padres.hasNext()) throw new Error('La planilla no está en ninguna carpeta: completa CARPETA_BD_ID');
  return padres.next();
}

// Fotografías / Calicata 07 - Evaluador / Horizontes   o   Fotografías / Raíces / 20261214_UH-07
function _carpeta(ruta) {
  let c = _subcarpeta(_carpetaBase(), CARPETA_FOTOS);
  String(ruta || 'Sin carpeta').split('/').forEach(function (parte) {
    c = _subcarpeta(c, _limpio(parte, 'Sin nombre'));
  });
  return c;
}

// Texto apto para un nombre de carpeta: sin / \ : * ? " < > | ni espacios repetidos.
function _limpio(texto, siVacio) {
  return String(texto || siVacio).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || siVacio;
}

function _subcarpeta(padre, nombre) {
  const it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

// Archivo de la foto enlazada en una celda (o null si no hay o está en la papelera).
function _fotoDeCelda(sh, fila, col) {
  try {
    const rt = sh.getRange(fila, col).getRichTextValue();
    const url = rt && rt.getLinkUrl();
    const m = url && String(url).match(/[-\w]{25,}/);
    if (!m) return null;
    const archivo = DriveApp.getFileById(m[0]);
    return archivo.isTrashed() ? null : archivo;
  } catch (err) {
    return null;
  }
}

function _estaEn(archivo, carpeta) {
  const padres = archivo.getParents();
  while (padres.hasNext()) if (padres.next().getId() === carpeta.getId()) return true;
  return false;
}

// Guarda la foto (dataURL base64) y devuelve { url, aviso? }.
// - Registro nuevo: si ya existe un archivo con ese nombre y tamaño en la
//   carpeta (reenvío de un intento cortado), se reutiliza en vez de duplicarlo.
// - Registro corregido (`anterior` = su foto actual): si la imagen es la misma
//   (mismo tamaño en bytes), solo se renombra y/o se mueve; si cambió, se sube
//   la nueva y la anterior va a la papelera.
function _guardarFoto(carpeta, dataUrl, nombre, anterior) {
  const partes = String(dataUrl).split(',');
  const bytes = Utilities.base64Decode(partes[1] || partes[0]);
  nombre = _limpio(nombre, 'foto.jpg');

  if (anterior && anterior.getSize() === bytes.length) {
    const avisos = [];
    if (anterior.getName() !== nombre) anterior.setName(nombre);
    if (!_estaEn(anterior, carpeta)) {
      try { anterior.moveTo(carpeta); } catch (err) { avisos.push('No se pudo mover la foto a ' + carpeta.getName() + ': ' + err); }
    }
    return { url: anterior.getUrl(), aviso: avisos.join(' ') };
  }

  let url = null;
  const existentes = carpeta.getFilesByName(nombre);
  while (!url && existentes.hasNext()) {
    const f = existentes.next();
    if ((!anterior || f.getId() !== anterior.getId()) && f.getSize() === bytes.length) url = f.getUrl();
  }
  if (!url) url = carpeta.createFile(Utilities.newBlob(bytes, 'image/jpeg', nombre)).getUrl();
  if (anterior && anterior.getUrl() !== url) {
    try {
      anterior.setTrashed(true);
    } catch (err) {
      return { url: url, aviso: 'Foto nueva subida, pero no se pudo enviar la anterior a la papelera (' + anterior.getName() + '): ' + err };
    }
  }
  return { url: url };
}

// ---------- Hoja «Avance» ----------
// Una fila por calicata planificada (listado del Excel de UH y calicatas) con
// fórmulas que cuentan lo que ya llegó a cada hoja. Se reconstruye solo si
// cambia AVANCE_VERSION o desde el menú «Estudio de suelo».

const HOJA_AVANCE = 'Avance';
const AVANCE_VERSION = '5';
const FILA_TABLA = 8;

function _asegurarAvance(forzar) {
  const props = PropertiesService.getDocumentProperties();
  const ss = _ss();
  let sh = ss.getSheetByName(HOJA_AVANCE);
  if (!forzar && sh && props.getProperty('AVANCE_VERSION') === AVANCE_VERSION) return;
  Object.keys(TIPOS).forEach(_hoja); // las fórmulas necesitan que existan todas las hojas
  if (!sh) sh = ss.insertSheet(HOJA_AVANCE, 0);
  sh.clear();
  _construirAvance(sh);
  props.setProperty('AVANCE_VERSION', AVANCE_VERSION);
}

// Rango de una columna de otra hoja, p. ej. 'Mediciones humedad'!B2:B
function _rango(tipo, campo) {
  const cfg = TIPOS[tipo];
  const L = _letra(_col(cfg, campo));
  return "'" + cfg.hoja + "'!" + L + '2:' + L;
}

function _construirAvance(sh) {
  const ult = FILA_TABLA + CALICATAS.length;
  sh.getRange('A1').setValue('Avance del estudio de suelo · Santiago Solar').setFontSize(16).setFontWeight('bold').setFontColor('#5a3b22');
  sh.getRange('A2').setValue('Se actualiza solo con cada sincronización. No escribir en esta hoja: se reconstruye desde el menú «Estudio de suelo».')
    .setFontColor('#6b6258');

  const t = 'A' + (FILA_TABLA + 1) + ':A' + ult;
  const col = function (L) { return L + (FILA_TABLA + 1) + ':' + L + ult; };
  const kpis = [
    ['Calicatas descritas', '=COUNTIF(' + col('D') + ',">0")&" de "&COUNTA(' + t + ')'],
    ['Horizontes descritos', '=SUM(' + col('E') + ')'],
    ['Muestras de suelo', '=SUM(' + col('F') + ')+SUM(' + col('G') + ')'],
    ['Evaluaciones de humedad', '=SUM(' + col('H') + ')'],
    ['Evaluaciones de raíces', '=COUNTA(' + _rango('raices', 'record_id') + ')'],
    ['Calicatas completas', '=COUNTIF(' + col('J') + ',"Completa")'],
  ];
  kpis.forEach(function (k, i) {
    sh.getRange(4, i + 1).setValue(k[0]).setFontColor('#6b6258').setWrap(true);
    sh.getRange(5, i + 1).setFormula(k[1]).setFontSize(16).setFontWeight('bold').setFontColor('#5a3b22');
  });

  const titulos = ['Calicata', 'Unidad homogénea', 'Sector', 'Descripción', 'Número de horizontes', 'Muestras análisis químico (MA)',
    'Muestras densidad (MI)', 'Evaluaciones de humedad', 'Mediciones de humedad', 'Estado', 'Evaluadores de horizontes',
    'Fotos del perfil completo'];
  sh.getRange(FILA_TABLA, 1, 1, titulos.length).setValues([titulos]).setFontWeight('bold').setWrap(true)
    .setBackground('#f6efe6').setVerticalAlignment('middle');
  sh.setFrozenRows(FILA_TABLA);
  if (!CALICATAS.length) return;
  sh.getRange(FILA_TABLA + 1, 1, CALICATAS.length, 1).setNumberFormat('@');
  sh.getRange(FILA_TABLA + 1, 1, CALICATAS.length, 3).setValues(CALICATAS);

  // Número de horizontes = designaciones DISTINTAS de la calicata: si dos
  // evaluadores describen el mismo horizonte, no se cuenta dos veces.
  const hz = { d: _rango('horizonte', 'designacion'), rc: _rango('horizontes', 'calicata'), re: _rango('horizontes', 'evaluador'),
    fp: _rango('horizontes', 'foto_perfil') };
  const cal = { c: _rango('calicata', 'calicata'), h: _rango('horizonte', 'calicata'), m: _rango('muestra', 'calicata'),
    mt: _rango('muestra', 'muestras'), u: _rango('humedad', 'calicata'), um: _rango('medicion_humedad', 'calicata') };
  const formulas = CALICATAS.map(function (_, i) {
    const r = FILA_TABLA + 1 + i;
    const A = '$A' + r;
    return [
      '=COUNTIF(' + cal.c + ',' + A + ')',
      '=COUNTUNIQUEIFS(' + hz.d + ',' + cal.h + ',' + A + ')',
      '=COUNTIFS(' + cal.m + ',' + A + ',' + cal.mt + ',"*Análisis químico*")',
      '=COUNTIFS(' + cal.m + ',' + A + ',' + cal.mt + ',"*Inalterada*")',
      '=COUNTIF(' + cal.u + ',' + A + ')',
      '=COUNTIF(' + cal.um + ',' + A + ')',
      '=IF(D' + r + '=0,"Pendiente",IF(AND(F' + r + '>0,G' + r + '>0,H' + r + '>0),"Completa","En curso"))',
      '=IFERROR(TEXTJOIN(", ",TRUE,UNIQUE(FILTER(' + hz.re + ',' + hz.rc + '&""=' + A + '&""))),"")',
      // La foto del perfil es opcional en cada registro: 0 = nadie la tomó.
      '=COUNTIFS(' + hz.rc + ',' + A + ',' + hz.fp + ',"<>")',
    ];
  });
  sh.getRange(FILA_TABLA + 1, 4, CALICATAS.length, 9).setFormulas(formulas);

  const estado = sh.getRange('J' + (FILA_TABLA + 1) + ':J' + ult);
  const reglas = [
    ['Completa', '#d9ead3'], ['En curso', '#fff2cc'], ['Pendiente', '#f4cccc'],
  ].map(function (x) {
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(x[0]).setBackground(x[1]).setRanges([estado]).build();
  });
  sh.setConditionalFormatRules(reglas);
  sh.setColumnWidths(1, 10, 120);
  sh.setColumnWidth(11, 220);
  sh.setColumnWidth(12, 120);
  sh.getRange(FILA_TABLA + 1, 1, CALICATAS.length, 10).setHorizontalAlignment('center');
}

// ---------- Utilidades ----------

function _fechaHora(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? String(iso) : Utilities.formatDate(d, 'America/Santiago', 'yyyy-MM-dd HH:mm:ss');
}

function _json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
