// Las cuatro fichas del estudio de suelo de Santiago Solar, descritas como datos.
//
// Cada ficha es una lista de secciones con campos. js/formulario.js las dibuja,
// las valida y lee sus valores; así una ficha nueva o un campo nuevo se agrega
// aquí, sin tocar la lógica del formulario.
//
// Fuente: datos/Informacion_de_UH_y_calicatas.xlsx, hojas
//   «Parametros calicata + formulari», «Parametros muestras de suelo»,
//   «Parametros humedad» y «Parametros raices».
// Los valores de las listas llevan su código entre paréntesis (p. ej.
// «Plano (A)») para que la planilla los muestre igual que la ficha.
//
// Tipos de campo (t):
//   texto · area · fecha · hora · num · una (elegir una) · varias (elegir varias)
//   calicata (lista de calicatas) · combo (lista con búsqueda) · auto (se calcula)
//   gps (botón «Tomar punto») · foto (cámara, con etiqueta)
// Opciones comunes:
//   opcional: true      → no se marca como «en blanco» si queda vacío
//   clave: true         → no se puede guardar sin él (además de la calicata,
//                         la fecha, el punto y las fotos, que identifican el registro).
//                         El resto puede quedar en blanco y completarse con ✏️.
//   may: true           → se escribe en MAYÚSCULAS
//   si: (v) => bool     → el campo solo aparece (y solo se exige) si se cumple
//   otro: 'campo'       → al elegir una opción «Otro/Otra…» aparece ese texto
//   calc: (v) => valor  → valor de un campo automático
//   aviso: (v) => texto → aviso amarillo que NO impide guardar
//   valida: (v) => texto→ error que SÍ impide guardar
import { CALICATAS, UHS, SECTORES } from './catalogos-datos.js';

export { CALICATAS, UHS, SECTORES };

export const PROYECTO = {
  nombre: 'Estudio de suelo',
  faena: 'Santiago Solar',
  organizacion: 'Biocys',
};

const c = (nombre, codigo) => `${nombre} (${codigo})`;
const esOtro = (valor) => /^otr[oa]/i.test(valor || '');
const num = (x) => (x === '' || x === null || x === undefined ? NaN : Number(x));

export function calicata(codigo) {
  return CALICATAS.find((k) => k.codigo === String(codigo)) || null;
}

// ---------- Clases automáticas (rangos de la ficha) ----------
export function clasePedregosidadSub(p) {
  p = num(p);
  if (!Number.isFinite(p)) return '';
  if (p < 5) return c('Sin pedregosidad', 'DP1');
  if (p < 15) return c('Ligera', 'DP2');
  if (p < 35) return c('Moderada', 'DP3');
  if (p < 60) return c('Abundante', 'DP4');
  return c('Muy abundante', 'DP5');
}

export function categoriaAltura(cm) {
  cm = num(cm);
  if (!Number.isFinite(cm)) return '';
  if (cm <= 60) return c('0–60 cm', 'CA-1');
  if (cm <= 150) return c('60–150 cm', 'CA-2');
  return c('>150 cm', 'CA-3');
}

export function promedio(...valores) {
  const v = valores.map(num).filter(Number.isFinite);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : '';
}

function diasEntre(desde, hasta) {
  if (!desde || !hasta) return '';
  return Math.round((new Date(hasta + 'T12:00') - new Date(desde + 'T12:00')) / 86400000);
}

// ---------- Listas ----------
// Porcentajes: enteros de 0 a 100. Medidas: aceptan decimales con coma.
const PORCENTAJE = { t: 'num', min: 0, max: 100, unidad: '%', entero: true };
const CM = { t: 'num', min: 0, max: 1000, unidad: 'cm' };
// Número con coma decimal para resúmenes y etiquetas de fotos (15.5 → «15,5»).
const dec = (x, vacio = '—') => (x === '' || x === null || x === undefined ? vacio : String(x).replace('.', ','));

const L = {
  exposicion: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'],
  formaPendiente: [c('Lineal', 'L'), c('Convexa', 'V'), c('Cóncava', 'C')],
  pedregosidadSup: [c('Sin pedregosidad', 'P1'), c('Ligera', 'P2'), c('Moderada', 'P3'), c('Abundante', 'P4'), c('Muy abundante', 'P5')],
  erosion: [c('No aparente', 'E1'), c('Ligera', 'E2'), c('Moderada', 'E3'), c('Severa', 'E4'), c('Muy severa', 'E5')],
  tipoErosion: ['Laminar', 'Canalículos', 'Regueros', 'Cárcavas', 'Movimientos en masa', 'Sin erosión'],
  modoFormacion: [c('In situ o residual', 'MF-RES'), c('Transportado – coluvial', 'MF-COL'), c('Transportado – aluvial', 'MF-ALU'),
    c('Transportado – eólico', 'MF-EOL'), c('Transportado – glacial', 'MF-GLA'), c('Transportado – lacustre', 'MF-LAC'),
    c('Transportado – marino', 'MF-MAR'), c('Mixto', 'MF-MIX'), c('No determinado', 'MF-ND')],
  fisiografia: [c('Área de cerros', 'FI-CER'), c('Área de lomajes', 'FI-LOM'), c('Área montañosa', 'FI-MON'),
    c('Valle intermontano', 'FI-VAL'), c('Piedemonte', 'FI-PIE'), c('Llanura', 'FI-LLA'), c('Terraza fluvial', 'FI-TER'),
    c('Otra / planicie', 'FI-OTR')],
  materialOrigen: [c('Granítico', 'MO-GRA'), c('Granodiorítico', 'MO-GRD'), c('Diorítico', 'MO-DIO'), c('Andesítico', 'MO-AND'),
    c('Basáltico', 'MO-BAS'), c('Cenizas volcánicas', 'MO-CEN'), c('Pómez', 'MO-POM'), c('Conglomerado volcánico', 'MO-CON'),
    c('Sedimentario', 'MO-SED'), c('Metamórfico', 'MO-MET'), c('Sedimentos no consolidados', 'MO-SNC'), c('Mixto', 'MO-MIX'),
    c('Otro', 'MO-OTR'), c('No determinado', 'MO-ND')],
  infiltracion: [c('Evaluada', 'IN-M'), c('No evaluada', 'IN-NE')],
  // Profundidad efectiva: se elige el rango (tabla SAG) en vez de medir los cm.
  profundidadEfectiva: ['Muy delgado (D1) · menor de 20 cm', 'Delgado (D2) · 20 a 40 cm',
    'Ligeramente profundo (D3) · 40 a 70 cm', 'Moderadamente profundo (D4) · 70 a 90 cm',
    'Profundo (D5) · mayor de 90 cm', 'Muy profundo (D6)'],
  limitante: ['Roca', 'Cementación', 'Compactación', 'Pedregosidad', 'Napa', 'Otra', 'Sin limitante'],
  drenaje: [c('Muy pobremente drenado', 'W1'), c('Pobremente drenado', 'W2'), c('Imperfecto', 'W3'), c('Moderado', 'W4'),
    c('Bien drenado', 'W5'), c('Excesivamente drenado', 'W6')],
  limite: ['Abrupto', 'Claro', 'Gradual', 'Difuso'],
  formaLimite: ['Liso', 'Ondulado', 'Irregular', 'Quebrado'],
  estructura: ['Granular', 'Bloques angulares', 'Bloques subangulares', 'Prismática', 'Columnar', 'Laminar', 'Grano simple', 'Masiva'],
  consSeca: ['Suelta', 'Frágil', 'Ligeramente dura', 'Dura', 'Muy dura', 'Extremadamente dura'],
  consHumeda: ['Suelta', 'Muy friable', 'Friable', 'Firme', 'Muy firme', 'Extremadamente firme'],
  adhesividad: ['No adhesiva', 'Ligeramente adhesiva', 'Adhesiva', 'Muy adhesiva'],
  plasticidad: ['No plástica', 'Ligeramente plástica', 'Plástica', 'Muy plástica'],
  // La ficha deja «Texturas» sin categorías: se usan las 12 clases texturales
  // del triángulo USDA. Cambiar aquí si el equipo usa otra lista.
  textura: ['Arenosa', 'Areno francosa', 'Franco arenosa', 'Franca', 'Franco limosa', 'Limosa', 'Franco arcillo arenosa',
    'Franco arcillosa', 'Franco arcillo limosa', 'Arcillo arenosa', 'Arcillo limosa', 'Arcillosa'],
  diametroRaices: ['Muy finas (<1 mm)', 'Finas (1–2 mm)', 'Medias (2–5 mm)', 'Gruesas (>5 mm)'],
  cantidadRaices: ['Sin raíces', 'Escasas', 'Comunes', 'Muchas'],
  porosidad: ['Fina', 'Media', 'Gruesa'],
  porosidadCantidad: ['Escasa', 'Común', 'Abundante'],
  porosidadForma: ['Esférica', 'Tubular', 'Irregular'],
  moteados: ['Ausentes', 'Escasos (<2%)', 'Comunes (2–20%)', 'Abundantes (≥20%)'],
  cementacion: ['Ausente', 'Débil', 'Fuerte', 'Endurecida'],
  humedadObservable: ['Seco', 'Húmedo', 'Mojado', 'Saturado'],
  // Muestras
  tipoMuestra: ['Análisis químico (MA)', 'Inalterada / densidad con cilindro (MI)'],
  limitanteMuestra: ['Sin limitante', 'Roca continua', 'Fragmentos gruesos', 'Estrato endurecido', 'Otra'],
  siNo: ['No', 'Sí'],
  // Humedad
  humedadSuperficial: [c('Seca', 'HS-S'), c('Húmeda', 'HS-H'), c('Mojada', 'HS-M')],
  medicionRealizada: [c('Sí', 'MR-S'), c('No', 'MR-N')],
  motivoImpedimento: [c('Roca', 'MI-R'), c('Pedregosidad', 'MI-P'), c('Estrato endurecido', 'MI-E'),
    c('Profundidad insuficiente', 'MI-D'), c('Falla del equipo', 'MI-F'), c('Otro', 'MI-O')],
  // Raíces
  especie: ['Espino – Vachellia caven (ESP)', 'Quillay – Quillaja saponaria (QUI)', 'Litre – Lithraea caustica (LIT)'],
  vitalidad: [c('Óptimo', 'V-O'), c('Regular', 'V-R'), c('Vulnerable', 'V-V'), c('Muerto', 'V-M')],
  raizPrincipal: [c('Sí', 'RP-S'), c('No', 'RP-N'), c('No determinado', 'RP-ND')],
  continuidad: [c('Sí', 'CR-S'), c('No', 'CR-N'), c('No determinado', 'CR-ND')],
  presencia: [c('Presente', 'PR-P'), c('Ausente', 'PR-A')],
  cantidadRaicesRaiz: ['Escasas', 'Comunes', 'Muchas'],
};

const HORIZONTE_VALIDO = /^(O|A|E|B|C|R)/;

// ---------- Designación de horizontes ----------
// Según «Especificación formulario designación horizontes Santiago Solar»
// (Fuentes Espoz 2006; Schoeneberger et al. 1998). La designación se arma sola
// con listas que dependen unas de otras; lo no previsto va por «Otra designación».
export const DESIG = {
  tipos: ['Simple (S) · ej. B', 'Transicional (T) · ej. BC', 'Combinado (C) · ej. B/C', 'Otra designación (revisión técnica)'],
  maestros: { O: 'Orgánico', A: 'Mineral superficial', E: 'Eluvial', B: 'Mineral subsuperficial', C: 'Material parental', R: 'Roca consolidada' },
  // Sección 3: horizonte predominante → secundarios posibles (T y C).
  secundario: { A: ['B', 'E', 'C'], E: ['A', 'B'], B: ['A', 'E', 'C'], C: ['A', 'B'] },
  // Sección 5: catálogo de sufijos (ff, jj y ss son un solo sufijo).
  sufijos: {
    a: 'Materia orgánica altamente descompuesta', b: 'Horizonte genético enterrado', c: 'Acumulación de concreciones o nódulos',
    d: 'Restricción física al desarrollo radicular (no cementado)', e: 'Materia orgánica moderadamente descompuesta',
    f: 'Material permanentemente congelado con hielo', ff: 'Permafrost seco', g: 'Gleización fuerte',
    h: 'Acumulación iluvial de materia orgánica', i: 'Materia orgánica ligeramente descompuesta', j: 'Acumulación de jarosita',
    jj: 'Evidencia de crioturbación', k: 'Acumulación de carbonatos', m: 'Cementación continua o casi continua',
    n: 'Acumulación de sodio intercambiable', o: 'Acumulación residual de sesquióxidos', p: 'Arado u otra perturbación superficial',
    q: 'Acumulación secundaria de sílice', r: 'Roca parental meteorizada o blanda',
    s: 'Acumulación iluvial de sesquióxidos y materia orgánica', ss: 'Superficies de fricción (slickensides)',
    t: 'Acumulación de arcillas silicatadas', v: 'Presencia de plintita', w: 'Desarrollo de color o estructura',
    x: 'Características de fragipán', y: 'Acumulación de yeso', z: 'Acumulación de sales más solubles que el yeso',
  },
  // Sección 4: primer sufijo según el horizonte maestro (Eg fuera del menú, R16).
  sufijo1: {
    O: ['a', 'e', 'i', 'p', 'f', 'ff'], A: ['p', 'b', 'g', 'k', 'ss'], E: ['b'],
    B: ['b', 'c', 'd', 'f', 'ff', 'g', 'h', 'j', 'jj', 'k', 'm', 'n', 'o', 'q', 's', 'ss', 't', 'v', 'w', 'x', 'y', 'z'],
    C: ['r', 'd', 'c', 'f', 'ff', 'g', 'jj', 'k', 'm', 'n', 'q', 'ss', 'y', 'z'], R: [],
  },
  // Sección 6: segundo sufijo según horizonte + primer sufijo (máximo dos, R01).
  sufijo2: {
    'A-p': ['g', 'b'], 'A-g': ['b'], 'A-k': ['b'], 'B-h': ['s'],
    'B-t': ['k', 'g', 'c', 'n', 'o', 'q', 'y', 'z', 'ss', 'x', 'b'], 'B-k': ['m', 'ss'], 'B-q': ['m'],
    'B-s': ['m', 'v'], 'B-y': ['m'], 'B-z': ['m'], 'B-ss': ['k'], 'C-r': ['t'],
  },
  SIN: 'Sin sufijo',
  REAPARICION: ['No', "Sí · agrega apóstrofo (')"],
};
const codigoDe = (o) => String(o || '').split(' · ')[0];
const opMaestro = (h) => `${h} · ${DESIG.maestros[h]}`;
const opSufijo = (x) => `${x} · ${DESIG.sufijos[x]}`;
const tipoH = (v) => (v.tipo_horizonte || '').match(/\((S|T|C)\)/)?.[1] || (v.tipo_horizonte ? 'OTRA' : '');
const sufijosDe = (v) => {
  const s1 = v.sufijo_1 && v.sufijo_1 !== DESIG.SIN ? codigoDe(v.sufijo_1) : '';
  const s2 = s1 && v.sufijo_2 && v.sufijo_2 !== DESIG.SIN ? codigoDe(v.sufijo_2) : '';
  return [s1, s2];
};
// Arma la designación final: [discontinuidad][maestro(s)]['][sufijos][subdivisión].
// Devuelve '' mientras falte algo obligatorio.
export function designacionHorizonte(v) {
  const t = tipoH(v);
  if (t === 'OTRA') return (v.otra_designacion || '').trim();
  const h = codigoDe(v.horizonte_principal);
  if (!t || !h) return '';
  let letras = h;
  if (t !== 'S') {
    const h2 = codigoDe(v.horizonte_secundario);
    if (!h2) return '';
    letras = t === 'T' ? h + h2 : `${h}/${h2}`;
  }
  let suf = '';
  if (t === 'S' && h !== 'R') {
    if (!v.sufijo_1) return '';
    const [s1, s2] = sufijosDe(v);
    if (s1 && DESIG.sufijo2[`${h}-${s1}`] && !v.sufijo_2) return '';
    suf = s1 + s2;
  }
  const pre = v.discontinuidad !== '' && v.discontinuidad != null ? String(v.discontinuidad) : '';
  const prima = (v.reaparicion || '').startsWith('Sí') ? "'" : '';
  const sub = v.subdivision !== '' && v.subdivision != null ? String(v.subdivision) : '';
  return `${pre}${letras}${prima}${suf}${sub}`;
}
const esOtraDesig = (v) => tipoH(v) === 'OTRA';
const conTipo = (v) => !!tipoH(v) && !esOtraDesig(v);
const camposDesignacion = [
  { f: 'tipo_horizonte', n: 'Tipo de horizonte', t: 'una', op: DESIG.tipos,
    ayuda: 'Simple: un horizonte maestro · Transicional: rasgos de dos, predomina el primero (BC) · Combinado: materiales diferenciables de dos (B/C).' },
  { f: 'horizonte_principal', n: 'Horizonte principal', t: 'una', si: conTipo,
    op: (v) => (tipoH(v) === 'S' ? Object.keys(DESIG.maestros) : Object.keys(DESIG.secundario)).map(opMaestro) },
  { f: 'horizonte_secundario', n: 'Horizonte secundario', t: 'una',
    si: (v) => ['T', 'C'].includes(tipoH(v)) && !!v.horizonte_principal,
    op: (v) => (DESIG.secundario[codigoDe(v.horizonte_principal)] || []).map(opMaestro) },
  { f: 'sufijo_1', n: 'Sufijo 1', t: 'una',
    si: (v) => tipoH(v) === 'S' && !!v.horizonte_principal && codigoDe(v.horizonte_principal) !== 'R',
    op: (v) => [DESIG.SIN, ...(DESIG.sufijo1[codigoDe(v.horizonte_principal)] || []).map(opSufijo)],
    ayuda: 'Solo los sufijos habilitados para este horizonte. Elige «Sin sufijo» si no corresponde.' },
  { f: 'sufijo_2', n: 'Sufijo 2', t: 'una',
    si: (v) => tipoH(v) === 'S' && !!sufijosDe(v)[0] && !!DESIG.sufijo2[`${codigoDe(v.horizonte_principal)}-${sufijosDe(v)[0]}`],
    op: (v) => [DESIG.SIN, ...(DESIG.sufijo2[`${codigoDe(v.horizonte_principal)}-${sufijosDe(v)[0]}`] || []).map(opSufijo)],
    ayuda: 'Solo las combinaciones de dos sufijos aceptadas para el proyecto.' },
  { f: 'discontinuidad', n: 'Discontinuidad litológica', t: 'num', min: 2, max: 9, step: 1, entero: true, opcional: true, si: conTipo,
    ayuda: 'Desde 2; se antepone al código (2Bt). Déjalo vacío si no hay.' },
  { f: 'subdivision', n: 'Subdivisión vertical', t: 'num', min: 1, max: 9, step: 1, entero: true, opcional: true, si: conTipo,
    ayuda: 'Desde 1; se agrega al final (A1, Bt2). Déjalo vacío si no hay.' },
  { f: 'reaparicion', n: 'Reaparición de horizonte', t: 'una', op: DESIG.REAPARICION, opcional: true, si: conTipo,
    ayuda: 'Sí cuando reaparece una designación idéntica separada por otros horizontes.' },
  { f: 'otra_designacion', n: 'Otra designación', t: 'texto', si: esOtraDesig, ph: 'Ej.: Btkn, 2BCt',
    ayuda: 'Para casos no contemplados. Queda pendiente de revisión técnica y exige una observación.',
    valida: (v) => (!(v.observaciones || '').trim() ? 'escribe en Observaciones la justificación' : '') },
  { f: 'designacion', n: 'Designación', t: 'auto', calc: designacionHorizonte },
  { f: 'revision_tecnica', n: 'Revisión técnica', t: 'auto',
    calc: (v) => (esOtraDesig(v) ? 'Pendiente de revisión técnica' : (v.tipo_horizonte ? 'No requiere' : '')) },
];

const tiene = (v, codigo) => (v.muestras || []).some((m) => m.includes(codigo));
const codigoMuestra = (v, tipo) => (v.calicata ? `${(calicata(v.calicata) || {}).uh}-${v.calicata}-${tipo}` : '');

// Campos que se repiten en las cuatro fichas.
const fecha = (n) => ({ f: 'fecha', n, t: 'fecha', recordar: true });
// Equipo evaluador, en orden alfabético. Lista con búsqueda (como el
// recolector en la colecta de semillas) + «Otro (especificar)» para alguien
// que no esté: se escribe en mayúsculas y se guarda en la misma columna.
export const EVALUADORES = ['Sabina Madariaga', 'Barbara Aros', 'Nicolás Calderón', 'Mauricio Lemus',
  'Cristian Morales', 'Hector Díaz'].sort((a, b) => a.localeCompare(b, 'es'));
const evaluador = (n = 'Evaluador') => ({ f: 'evaluador', n, t: 'combo', op: EVALUADORES, otro: true, clave: true,
  otroNombre: 'Nombre (si no está en la lista)', recordar: true });
const gps = { f: 'punto', n: 'Coordenadas', t: 'gps' };
const observaciones = (f = 'observaciones', n = 'Observaciones generales') => ({ f, n, t: 'area', opcional: true });
const uhDeCalicata = { f: 'uh', n: 'Unidad homogénea', t: 'auto', calc: (v) => (calicata(v.calicata) || {}).uh || '' };
const sectorDeCalicata = { f: 'sector', n: 'Sector', t: 'auto', calc: (v) => (calicata(v.calicata) || {}).sector || '' };

// Carpeta de fotos: «Calicata 03 - Nicolás Calderón / Horizontes». El
// evaluador separa el trabajo de cada persona en la misma calicata y la
// subcarpeta separa descripción, horizontes, muestras y humedad.
const carpetaCalicata = (sub) => (r) =>
  `Calicata ${String(r.calicata).padStart(2, '0')} - ${r.evaluador || 'Sin evaluador'}/${sub}`;

// ======================= 1. CALICATA =======================
const calicataFicha = {
  id: 'calicata',
  titulo: 'Descripción de calicata',
  corto: 'Calicata',
  icono: '🕳️',
  hoja: 'Calicatas',
  // Texto de la tarjeta en la lista y de la etiqueta de las fotos.
  resumen: (r) => `Calicata ${r.calicata} · ${r.uh}`,
  detalle: (r) => `${r.profundidad_excavada} cm excavados · ${(r.profundidad_efectiva || '').split(' ·')[0]}`,
  carpeta: carpetaCalicata('Descripción'),
  secciones: [
    {
      titulo: 'Identificación',
      campos: [
        { f: 'calicata', n: 'Código de calicata', t: 'calicata', ayuda: 'Verifica que corresponda al punto planificado.' },
        uhDeCalicata,
        fecha('Fecha de evaluación'),
        evaluador(),
        gps,
        { f: 'altitud', n: 'Altitud', t: 'num', min: -100, max: 7000, unidad: 'm s.n.m.',
          ayuda: 'Se completa con el GPS si el celular la entrega; si no, léela en el GPS y escríbela.' },
        { f: 'foto_entorno', n: 'Fotografía del entorno', t: 'foto', etiqueta: 'Entorno',
          ayuda: 'Imagen general: ubicación y vegetación del sitio, con referencia espacial.' },
      ],
    },
    {
      titulo: 'Entorno',
      campos: [
        // La pendiente (%) y su clase A–I se quitaron a pedido del equipo: sin
        // clinómetro es difícil de medir en terreno.
        { f: 'exposicion', n: 'Exposición', t: 'una', op: L.exposicion, ayuda: 'Rumbo hacia la máxima pendiente.' },
        { f: 'forma_pendiente', n: 'Forma de pendiente', t: 'una', op: L.formaPendiente },
        { f: 'pedregosidad_superficial', n: 'Pedregosidad superficial', t: 'una', op: L.pedregosidadSup,
          ayuda: 'P1: piedras <5%, gravas <10% · P2: 5–15% / 10–20% · P3: 15–35% / 20–40% · P4: 35–50% / 40–85% · P5: >50% / >85%.' },
        { f: 'cobertura_vegetal', n: 'Cobertura vegetal', ...PORCENTAJE, ayuda: 'Porcentaje de superficie cubierta por vegetación.' },
        { f: 'vegetacion', n: 'Vegetación (estrato dominante)', t: 'texto',
          ayuda: 'Texto libre: estrato dominante y especies que observes.' },
        { f: 'afloramientos', n: 'Afloramientos rocosos', ...PORCENTAJE, ayuda: 'Roca continua expuesta (no piedras sueltas).' },
        { f: 'erosion', n: 'Erosión', t: 'una', op: L.erosion,
          ayuda: 'E2: pérdida hasta 25% del horizonte A · E3: 25–75% · E4: ~75% · E5: pérdida total.' },
        // Siempre visible (antes solo aparecía con erosión E2–E5 y el equipo no lo veía).
        { f: 'tipo_erosion', n: 'Tipo de erosión', t: 'varias', op: L.tipoErosion,
          ayuda: 'Marca uno o más. Si la erosión es «No aparente», marca «Sin erosión».',
          valida: (v) => {
            const t = v.tipo_erosion || [];
            const sin = t.includes('Sin erosión');
            if (!t.length || !v.erosion) return '';
            if (sin && t.length > 1) return '«Sin erosión» no se combina con otros tipos';
            if (v.erosion.startsWith('No aparente') && !sin) return 'con erosión «No aparente» marca «Sin erosión»';
            if (!v.erosion.startsWith('No aparente') && sin) return 'hay erosión: marca de qué tipo';
            return '';
          } },
        { f: 'modo_formacion', n: 'Modo de formación', t: 'una', op: L.modoFormacion },
        { f: 'fisiografia', n: 'Fisiografía', t: 'una', op: L.fisiografia, otro: 'fisiografia_otra' },
        { f: 'fisiografia_otra', n: 'Fisiografía (especificar paisaje)', t: 'texto', si: (v) => esOtro(v.fisiografia) },
        { f: 'material_origen', n: 'Material de origen', t: 'una', op: L.materialOrigen, otro: 'material_origen_otro',
          ayuda: 'Identificación preliminar.' },
        { f: 'material_origen_otro', n: 'Material de origen (especificar)', t: 'texto', si: (v) => esOtro(v.material_origen) },
        { f: 'infiltracion', n: 'Infiltración', t: 'una', op: L.infiltracion,
          ayuda: 'Ensayo con botella de agua: qué tan rápido infiltra.' },
        // Antes «Tasa de infiltración (mm/h)»; el equipo mide el tiempo que tarda en infiltrar.
        { f: 'infiltracion_tiempo', n: 'Tiempo de infiltración', t: 'num', min: 0, max: 86400, unidad: 's',
          ayuda: 'Segundos que tarda en infiltrar el agua del ensayo.',
          si: (v) => (v.infiltracion || '').startsWith('Evaluada') },
      ],
    },
    {
      titulo: 'Perfil',
      campos: [
        { f: 'profundidad_excavada', n: 'Profundidad excavada', ...CM, ayuda: 'Profundidad total alcanzada, desde la superficie.' },
        { f: 'profundidad_efectiva', n: 'Profundidad efectiva', t: 'una', op: L.profundidadEfectiva,
          ayuda: 'Hasta la limitante permanente. Elige el rango.' },
        { f: 'limitante', n: 'Limitante', t: 'una', op: L.limitante, otro: 'limitante_otra',
          ayuda: 'Restricción al paso de raíces o agua.' },
        { f: 'limitante_otra', n: 'Limitante (especificar)', t: 'texto', si: (v) => v.limitante === 'Otra' },
        { f: 'foto_limitante', n: 'Fotografía de la limitante', t: 'foto', etiqueta: 'Limitante',
          si: (v) => v.limitante && v.limitante !== 'Sin limitante',
          ayuda: 'Evidencia: roca, cementación, raíces, erosión u otros.' },
        { f: 'drenaje', n: 'Drenaje', t: 'una', op: L.drenaje, ayuda: 'Se evalúa observando todo el perfil.' },
      ],
    },
  ],
};

// ======================= 2. HORIZONTES =======================
// Pestaña aparte, asociada a una calicata por su código. Varias personas pueden
// registrar horizontes de la misma calicata (una el O y A1, otra el A2 y B):
// cada registro trae los horizontes que esa persona describió, y en la planilla
// se juntan por el código de calicata (hoja Horizontes, una fila por horizonte).
const horizontesFicha = {
  id: 'horizontes',
  titulo: 'Descripción de horizontes',
  corto: 'Horizontes',
  icono: '🟫',
  hoja: 'Registro horizontes',
  resumen: (r) => `Horizontes · Calicata ${r.calicata} · ${r.uh}`,
  detalle: (r) => `${(r.horizontes || []).map((h) => h.designacion || '¿?').join(', ')}`,
  carpeta: carpetaCalicata('Horizontes'),
  secciones: [
    {
      titulo: 'Identificación',
      campos: [
        { f: 'calicata', n: 'Código de calicata', t: 'calicata', ayuda: 'Los horizontes quedan asociados a esta calicata.' },
        uhDeCalicata,
        fecha('Fecha de evaluación'),
        evaluador(),
        gps,
        // Opcional: si dos evaluadores trabajan a la vez, basta con que uno la
        // tome. La hoja Avance cuenta cuántas hay por calicata (0 = falta).
        { f: 'foto_perfil', n: 'Fotografía del perfil completo', t: 'foto', etiqueta: 'Perfil completo', opcional: true,
          ayuda: 'Imagen frontal con todos los horizontes, con escala y código. Basta una por calicata: si otro evaluador ya la tomó, puedes omitirla.' },
        // El número de horizontes de la calicata no se pide en la app: lo cuenta
        // la planilla (hoja Avance), sin repetir los que describieron dos personas.
        // Aquí solo se cuenta cuántos trae este registro (de este evaluador).
        { f: 'horizontes_registrados', n: 'Horizontes en este registro', t: 'auto',
          calc: (v) => (v.horizontes || []).length || '' },
      ],
    },
  ],
  // Datos que se van agregando: uno por cada horizonte (O, A1, A2, B…).
  repetible: {
    f: 'horizontes',
    tipo: 'horizonte',
    hoja: 'Horizontes',
    titulo: 'Horizontes',
    item: 'Horizonte',
    agregar: '➕ Agregar horizonte',
    min: 1,
    resumen: (h) => `${h.designacion || '¿?'} · ${dec(h.prof_inicio, '?')}–${dec(h.prof_fin, '?')} cm`,
    // Al agregar uno nuevo, parte donde terminó el anterior.
    // El primero queda vacío: puede ser el A2 si otra persona ya registró O y A1.
    nuevo: (anterior) => (anterior && anterior.prof_fin !== '' ? { prof_inicio: anterior.prof_fin } : {}),
    etiqueta: (h) => `Horizonte ${h.designacion || '—'} · ${dec(h.prof_inicio)}–${dec(h.prof_fin)} cm`,
    campos: [
      ...camposDesignacion,
      { f: 'prof_inicio', n: 'Profundidad de inicio', ...CM },
      { f: 'prof_fin', n: 'Profundidad de término', ...CM,
        valida: (v) => num(v.prof_fin) <= num(v.prof_inicio) ? 'El término debe ser mayor que el inicio' : '' },
      { f: 'limite', n: 'Límite', t: 'una', op: L.limite, ayuda: 'Abrupto <2 cm · Claro 2–5 cm · Gradual 5–15 cm · Difuso >15 cm.' },
      { f: 'forma_limite', n: 'Forma del límite', t: 'una', op: L.formaLimite },
      { f: 'color_munsell', n: 'Color (Munsell)', t: 'texto', may: true, ph: 'Ej.: 10YR 3/2 HÚMEDO',
        ayuda: 'Matiz, valor y croma; indica la condición de humedad.' },
      { f: 'estructura', n: 'Estructura', t: 'una', op: L.estructura },
      { f: 'consistencia_seca', n: 'Consistencia en seco', t: 'una', op: L.consSeca },
      { f: 'consistencia_humeda', n: 'Consistencia en húmedo', t: 'una', op: L.consHumeda },
      { f: 'adhesividad', n: 'Adhesividad (mojado)', t: 'una', op: L.adhesividad },
      { f: 'plasticidad', n: 'Plasticidad (mojado)', t: 'una', op: L.plasticidad },
      { f: 'textura', n: 'Textura', t: 'una', op: L.textura },
      { f: 'pedregosidad_sub_pct', n: 'Pedregosidad subsuperficial', ...PORCENTAJE,
        ayuda: 'Volumen de fragmentos mayores de 2 cm.' },
      { f: 'pedregosidad_sub_clase', n: 'Clase de pedregosidad subsuperficial', t: 'auto',
        calc: (v) => clasePedregosidadSub(v.pedregosidad_sub_pct) },
      { f: 'raices_cantidad', n: 'Raíces: cantidad', t: 'una', op: L.cantidadRaices },
      { f: 'raices_diametro', n: 'Raíces: diámetros presentes', t: 'varias', op: L.diametroRaices,
        si: (v) => v.raices_cantidad && v.raices_cantidad !== 'Sin raíces' },
      { f: 'porosidad', n: 'Porosidad: tamaño', t: 'una', op: L.porosidad },
      { f: 'porosidad_cantidad', n: 'Porosidad: cantidad', t: 'una', op: L.porosidadCantidad },
      { f: 'porosidad_forma', n: 'Porosidad: forma', t: 'una', op: L.porosidadForma },
      { f: 'moteados', n: 'Moteados', t: 'una', op: L.moteados },
      { f: 'cementacion', n: 'Cementación', t: 'una', op: L.cementacion },
      { f: 'humedad_observable', n: 'Humedad observable', t: 'una', op: L.humedadObservable },
      { f: 'observaciones', n: 'Observaciones', t: 'area', opcional: true,
        ayuda: 'Justificación de la designación o de las características observadas.' },
      { f: 'foto_detalle', n: 'Fotografía de detalle del horizonte', t: 'foto', etiqueta: 'Detalle',
        ayuda: 'Rasgos morfológicos relevantes, con escala y profundidad.' },
    ],
  },
};

// ======================= 3. MUESTRAS DE SUELO =======================
const muestraFicha = {
  id: 'muestra',
  titulo: 'Toma de muestras de suelo',
  corto: 'Muestras',
  icono: '🧪',
  hoja: 'Muestras',
  resumen: (r) => `Muestras · Calicata ${r.calicata} · ${r.uh}`,
  detalle: (r) => `${[r.codigo_ma, r.codigo_mi].filter(Boolean).join(' y ')} · ${r.profundidad_real} cm · horizonte ${r.horizonte}`,
  carpeta: carpetaCalicata('Muestras'),
  secciones: [
    {
      titulo: 'Identificación',
      campos: [
        { f: 'calicata', n: 'Código de calicata', t: 'calicata', ayuda: 'El mismo código del formulario de calicatas.' },
        uhDeCalicata,
        // Las dos muestras se sacan en el mismo punto: un solo registro con la
        // extracción en común, un código y una foto por cada muestra.
        { f: 'muestras', n: 'Muestras tomadas', t: 'varias', op: L.tipoMuestra,
          ayuda: 'Marca las dos si sacaste ambas en este punto.' },
        { f: 'codigo_ma', n: 'Código muestra análisis químico', t: 'auto', si: (v) => tiene(v, '(MA)'),
          calc: (v) => codigoMuestra(v, 'MA') },
        { f: 'codigo_mi', n: 'Código muestra inalterada (cilindro)', t: 'auto', si: (v) => tiene(v, '(MI)'),
          calc: (v) => codigoMuestra(v, 'MI'), ayuda: 'UH-Calicata-Tipo: MA alterada (análisis químico), MI inalterada (cilindro).' },
        fecha('Fecha de extracción'),
        { f: 'hora', n: 'Hora de extracción', t: 'hora' },
        evaluador('Responsable'),
        gps,
      ],
    },
    {
      titulo: 'Extracción (común para ambas muestras)',
      campos: [
        { f: 'profundidad_real', n: 'Profundidad real de extracción', ...CM,
          ayuda: 'Profundidad objetivo: 40 cm. Mide desde la superficie del suelo.',
          aviso: (v) => v.profundidad_real !== '' && num(v.profundidad_real) !== 40
            ? `La profundidad objetivo es 40 cm (registraste ${v.profundidad_real} cm). Si no se alcanzó, indica la limitante.` : '' },
        { f: 'limitante', n: 'Limitante para la extracción', t: 'una', op: L.limitanteMuestra, otro: 'limitante_otra' },
        { f: 'limitante_otra', n: 'Limitante (describir)', t: 'texto', si: (v) => v.limitante === 'Otra' },
        { f: 'en_limite', n: '¿La muestra está en el límite entre dos horizontes?', t: 'una', op: L.siNo,
          ayuda: 'Sí: identifica los límites y evita mezclar materiales contrastantes.' },
        { f: 'horizonte', n: 'Horizonte de procedencia', t: 'texto', may: true, ph: 'Ej.: A1 o A2/B',
          ayuda: 'Vincúlalo con la descripción morfológica de la calicata.',
          valida: (v) => v.horizonte && !HORIZONTE_VALIDO.test(v.horizonte) ? 'El horizonte debe partir con O, A, E, B, C o R' : '' },
      ],
    },
    {
      titulo: 'Fotografía',
      campos: [
        // Fotos opcionales a pedido del equipo: la muestra se guarda aunque no haya foto.
        { f: 'foto_ma', n: 'Fotografía muestra análisis químico', t: 'foto', etiqueta: 'Muestra análisis químico (MA)', opcional: true,
          si: (v) => tiene(v, '(MA)'), ayuda: 'Lugar de extracción y muestra embalada (opcional).' },
        { f: 'foto_mi', n: 'Fotografía muestra inalterada (cilindro)', t: 'foto', etiqueta: 'Muestra inalterada (MI)', opcional: true,
          si: (v) => tiene(v, '(MI)'), ayuda: 'Extracción con el cilindro: identificación e integridad de la muestra (opcional).' },
        observaciones(),
      ],
    },
  ],
};

// ======================= 4. HUMEDAD (+ mediciones por profundidad) =======================
const humedadFicha = {
  id: 'humedad',
  titulo: 'Medición de humedad',
  corto: 'Humedad',
  icono: '💧',
  hoja: 'Humedad',
  resumen: (r) => `Humedad · Calicata ${r.calicata} · ${r.uh}`,
  detalle: (r) => `${(r.mediciones || []).length} mediciones · ${r.dias_desde_calicata} días desde la calicata`,
  carpeta: carpetaCalicata('Humedad'),
  secciones: [
    {
      titulo: 'Identificación',
      campos: [
        { f: 'calicata', n: 'Código de calicata', t: 'calicata' },
        uhDeCalicata,
        sectorDeCalicata,
        fecha('Fecha de evaluación'),
        evaluador(),
        gps,
        { f: 'fecha_calicata', n: 'Fecha en que se hizo la calicata', t: 'fecha',
          ayuda: 'Se completa sola si la calicata está registrada en este celular.',
          valida: (v) => v.fecha_calicata && v.fecha && v.fecha_calicata > v.fecha
            ? 'La calicata no puede ser posterior a la medición' : '' },
        { f: 'dias_desde_calicata', n: 'Días desde que se hizo la calicata', t: 'auto',
          calc: (v) => diasEntre(v.fecha_calicata, v.fecha) },
      ],
    },
    {
      titulo: 'Condición superficial',
      campos: [
        { f: 'humedad_superficial', n: 'Humedad superficial', t: 'una', op: L.humedadSuperficial,
          ayuda: 'Observa la superficie antes de medir.' },
        { f: 'n_mediciones', n: 'Número de mediciones', t: 'auto', calc: (v) => (v.mediciones || []).length || '' },
      ],
    },
  ],
  repetible: {
    f: 'mediciones',
    tipo: 'medicion_humedad',
    hoja: 'Mediciones humedad',
    titulo: 'Mediciones por profundidad',
    item: 'Medición',
    agregar: '➕ Agregar medición',
    min: 1,
    resumen: (m) => `${dec(m.profundidad, '?')} cm · ${m.horizonte || '¿?'} · ${m.realizada && m.realizada.startsWith('Sí') ? `promedio ${dec(m.promedio)}` : 'sin medición'}`,
    nuevo: () => ({}),
    etiqueta: (m) => `Humedad a ${dec(m.profundidad)} cm · horizonte ${m.horizonte || '—'}`,
    campos: [
      { f: 'profundidad', n: 'Profundidad real', ...CM },
      { f: 'horizonte', n: 'Horizonte asociado', t: 'texto', may: true, ph: 'Ej.: A1',
        valida: (v) => v.horizonte && !HORIZONTE_VALIDO.test(v.horizonte) ? 'El horizonte debe partir con O, A, E, B, C o R' : '' },
      { f: 'realizada', n: 'Medición realizada', t: 'una', op: L.medicionRealizada },
      { f: 'motivo', n: 'Motivo de impedimento', t: 'varias', op: L.motivoImpedimento,
        si: (v) => (v.realizada || '').startsWith('No') },
      { f: 'motivo_otro', n: 'Otro motivo (describir)', t: 'texto',
        si: (v) => (v.realizada || '').startsWith('No') && (v.motivo || []).some(esOtro) },
      { f: 'rep1', n: 'Humedad – repetición 1', t: 'num', min: 0, max: 100, step: 'any', si: (v) => (v.realizada || '').startsWith('Sí') },
      { f: 'rep2', n: 'Humedad – repetición 2', t: 'num', min: 0, max: 100, step: 'any', opcional: true,
        ayuda: 'En un punto próximo y representativo. Deja vacía una medición no válida.', si: (v) => (v.realizada || '').startsWith('Sí') },
      { f: 'rep3', n: 'Humedad – repetición 3', t: 'num', min: 0, max: 100, step: 'any', opcional: true,
        si: (v) => (v.realizada || '').startsWith('Sí') },
      { f: 'promedio', n: 'Humedad promedio', t: 'auto', si: (v) => (v.realizada || '').startsWith('Sí'),
        calc: (v) => promedio(v.rep1, v.rep2, v.rep3) },
      { f: 'observaciones', n: 'Observaciones de la medición', t: 'area', opcional: true,
        ph: 'Piedras, raíces, dificultades de contacto…' },
      // Opcional a pedido del equipo: la medición se guarda aunque no haya foto.
      { f: 'foto_medicion', n: 'Fotografía de la medición', t: 'foto', etiqueta: 'Medición', opcional: true,
        ayuda: 'Posición del instrumento y profundidad (opcional).' },
    ],
  },
  finales: [observaciones()],
};

// ======================= 5. RAÍCES =======================
const raicesFicha = {
  id: 'raices',
  titulo: 'Evaluación de raíces',
  corto: 'Raíces',
  icono: '🌱',
  hoja: 'Raíces',
  resumen: (r) => `Raíces · Individuo ${r.codigo_individuo} · ${r.uh}`,
  detalle: (r) => `${(r.especie || '').split(' –')[0]} · ${r.altura} cm · raíces hasta ${r.prof_max_raices} cm`,
  carpeta: (r) => `Raíces/${(r.fecha || '').replace(/-/g, '')}_${r.uh}`,
  secciones: [
    {
      titulo: 'Identificación',
      campos: [
        { f: 'codigo_individuo', n: 'Código de individuo', t: 'texto', may: true, clave: true },
        { f: 'codigo_evaluacion', n: 'Código de evaluación', t: 'auto',
          calc: (v) => (v.codigo_individuo && v.fecha ? `RZ-${v.fecha.replace(/-/g, '')}-${v.codigo_individuo}` : '') },
        { f: 'uh', n: 'Unidad homogénea', t: 'combo', op: UHS, clave: true },
        { f: 'sector', n: 'Sector', t: 'una', op: SECTORES },
        fecha('Fecha de evaluación'),
        evaluador(),
        gps,
      ],
    },
    {
      titulo: 'Caracterización del individuo',
      campos: [
        { f: 'especie', n: 'Especie', t: 'una', op: L.especie },
        { f: 'anio_plantacion', n: 'Año de plantación', t: 'num', min: 1990, max: 2100, step: 1, entero: true },
        { f: 'altura', n: 'Altura total', t: 'num', min: 0, max: 3000, step: 'any', unidad: 'cm',
          ayuda: 'Del cuello de la planta a su punto vivo más alto.' },
        { f: 'categoria_altura', n: 'Categoría de altura', t: 'auto', calc: (v) => categoriaAltura(v.altura) },
        { f: 'dac', n: 'Diámetro a la altura del cuello (DAC)', t: 'num', min: 0, max: 1000, step: 'any', unidad: 'mm',
          ayuda: 'Con pie de metro. Si es multicaulinar, anótalo en observaciones.' },
        { f: 'vitalidad', n: 'Vitalidad', t: 'una', op: L.vitalidad, ayuda: 'Criterios del monitoreo de vitalidad de Santiago Solar.' },
      ],
    },
    {
      titulo: 'Excavación y desarrollo radicular',
      campos: [
        { f: 'prof_excavada', n: 'Profundidad excavada', ...CM, step: 'any', ayuda: 'Desde la superficie original del suelo.' },
        { f: 'prof_max_raices', n: 'Profundidad máxima observada de raíces', ...CM, step: 'any' },
        { f: 'extension_lateral', n: 'Extensión lateral máxima observada', ...CM, step: 'any',
          ayuda: 'Distancia horizontal del cuello a la raíz más lejana expuesta.' },
        { f: 'raiz_principal', n: 'Raíz principal identificable', t: 'una', op: L.raizPrincipal },
        { f: 'prof_raiz_principal', n: 'Profundidad observada de la raíz principal', ...CM, step: 'any',
          si: (v) => (v.raiz_principal || '').startsWith('Sí') },
        { f: 'continuidad', n: 'Continuidad de raíces bajo la excavación', t: 'una', op: L.continuidad },
      ],
    },
    {
      titulo: 'Distribución radicular',
      campos: [
        { f: 'presencia_raices', n: 'Presencia de raíces', t: 'una', op: L.presencia },
        { f: 'diametro_raices', n: 'Diámetro de raíces', t: 'varias', op: L.diametroRaices,
          si: (v) => (v.presencia_raices || '').startsWith('Presente') },
        { f: 'cantidad_raices', n: 'Cantidad de raíces', t: 'una', op: L.cantidadRaicesRaiz,
          si: (v) => (v.presencia_raices || '').startsWith('Presente') },
      ],
    },
    {
      titulo: 'Registro fotográfico',
      campos: [
        { f: 'foto_individuo', n: 'Fotografía del individuo', t: 'foto', etiqueta: 'Individuo', ayuda: 'Individuo completo, con escala.' },
        { f: 'foto_raices', n: 'Fotografía del sistema radicular', t: 'foto', etiqueta: 'Sistema radicular',
          ayuda: 'Raíces expuestas, con escala de profundidad.' },
        observaciones(),
      ],
    },
  ],
};

export const FICHAS = [calicataFicha, horizontesFicha, muestraFicha, humedadFicha, raicesFicha];
export const FICHA = Object.fromEntries(FICHAS.map((f) => [f.id, f]));

// Todos los campos de una ficha (secciones + finales), en orden.
export function camposDe(ficha) {
  return [...ficha.secciones.flatMap((s) => s.campos), ...(ficha.finales || [])];
}

// ---------- Columnas de la planilla ----------
// Se derivan de los campos (mismo orden de la ficha) + columnas de control al
// final. El Apps Script tiene la misma lista (COLUMNAS_POR_TIPO): si se agrega
// un campo, agregarlo AL FINAL en ambos para no mover columnas con datos.
// tests/probar_columnas.mjs comprueba que coincidan.
function columnasDeCampos(campos) {
  const out = [];
  for (const k of campos) {
    if (k.t === 'gps') {
      out.push(['Coordenada Este', 'utm_este'], ['Coordenada Norte', 'utm_norte']);
    } else {
      out.push([k.n + (k.unidad ? ` (${k.unidad})` : ''), k.f]);
    }
  }
  return out;
}

const CONTROL_REGISTRO = [
  ['Huso UTM', 'huso'], ['Latitud', 'latitud'], ['Longitud', 'longitud'], ['Precisión GPS (m)', 'precision_m'],
  ['Registrado en la app', 'fecha_creacion'], ['Sincronizado', '_sincronizado'], ['Versión app', '_version_app'],
  ['ID registro', 'record_id'], ['Campos en blanco', 'en_blanco'],
];
const CONTROL_ITEM = [
  ['Registrado en la app', 'fecha_creacion'], ['Sincronizado', '_sincronizado'], ['Versión app', '_version_app'],
  ['ID registro', 'record_id'], ['ID ítem', 'item_id'],
];
// Datos del registro padre que se repiten en cada fila de horizonte/medición,
// para poder filtrar la hoja sin cruzarla con la otra.
const PADRE = {
  horizonte: [['Código de calicata', 'calicata'], ['Unidad homogénea', 'uh'], ['Fecha de evaluación', 'fecha'],
    ['Evaluador', 'evaluador'], ['N° de horizonte', 'orden']],
  medicion_humedad: [['Código de calicata', 'calicata'], ['Unidad homogénea', 'uh'], ['Fecha de evaluación', 'fecha'],
    ['Evaluador', 'evaluador'], ['N° de medición', 'orden']],
};

export const COLUMNAS = {};
for (const ficha of FICHAS) {
  COLUMNAS[ficha.id] = [...columnasDeCampos(camposDe(ficha)), ...CONTROL_REGISTRO];
  if (ficha.repetible) {
    const r = ficha.repetible;
    COLUMNAS[r.tipo] = [...PADRE[r.tipo], ...columnasDeCampos(r.campos), ...CONTROL_ITEM];
  }
}

// Hojas de la planilla, por tipo de dato.
export const HOJAS = Object.fromEntries(FICHAS.flatMap((f) =>
  [[f.id, f.hoja], ...(f.repetible ? [[f.repetible.tipo, f.repetible.hoja]] : [])]));
