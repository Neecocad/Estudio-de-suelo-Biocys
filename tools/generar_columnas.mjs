// Copia las columnas de cada hoja (derivadas de js/fichas.js) al Apps Script,
// entre las marcas <COLUMNAS> de apps-script/Codigo.gs. Así la app y el script
// nunca quedan con columnas distintas.
//
// Uso: node tools/generar_columnas.mjs
// Recordatorio: columnas NUEVAS siempre al final de cada ficha (o de su lista
// de horizontes/mediciones), para no mover las que ya tienen datos.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FICHAS, COLUMNAS, HOJAS, camposDe } from '../js/fichas.js';

const SCRIPT = fileURLToPath(new URL('../apps-script/Codigo.gs', import.meta.url));

// Campos numéricos: todo lo demás se guarda como texto en la planilla.
const NUMERICOS = new Set(['utm_este', 'utm_norte', 'latitud', 'longitud', 'precision_m', 'orden',
  'n_horizontes', 'n_mediciones', 'dias_desde_calicata', 'promedio']);
const fotos = {};
for (const ficha of FICHAS) {
  const grupos = [[ficha.id, camposDe(ficha)]];
  if (ficha.repetible) grupos.push([ficha.repetible.tipo, ficha.repetible.campos]);
  for (const [tipo, campos] of grupos) {
    fotos[tipo] = campos.filter((k) => k.t === 'foto').map((k) => k.f);
    campos.filter((k) => k.t === 'num').forEach((k) => NUMERICOS.add(k.f));
  }
}

export function bloqueTipos() {
  const tipos = {};
  for (const [tipo, cols] of Object.entries(COLUMNAS)) {
    tipos[tipo] = {
      hoja: HOJAS[tipo],
      id: cols.some(([, c]) => c === 'item_id') ? 'item_id' : 'record_id',
      fotos: fotos[tipo],
      texto: cols.map(([, c]) => c).filter((c) => !NUMERICOS.has(c) && !fotos[tipo].includes(c) && !c.startsWith('_')),
      columnas: cols,
    };
  }
  return '// <COLUMNAS> (generado por tools/generar_columnas.mjs desde js/fichas.js: no editar a mano)\n' +
    'const TIPOS = {\n' + Object.entries(tipos).map(([t, x]) =>
      `  ${t}: {\n    hoja: ${JSON.stringify(x.hoja)},\n    id: ${JSON.stringify(x.id)},\n` +
      `    fotos: ${JSON.stringify(x.fotos)},\n    texto: ${JSON.stringify(x.texto)},\n    columnas: [\n` +
      x.columnas.map((c) => `      ${JSON.stringify(c)},\n`).join('') + '    ],\n  },\n').join('') +
    '};\n// </COLUMNAS>';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const gs = readFileSync(SCRIPT, 'utf8');
  const nuevo = gs.replace(/\/\/ <COLUMNAS>[\s\S]*?\/\/ <\/COLUMNAS>/, () => bloqueTipos());
  if (nuevo === gs) console.log('Codigo.gs ya estaba al día');
  else { writeFileSync(SCRIPT, nuevo); console.log('Codigo.gs: columnas actualizadas'); }
  for (const [t, c] of Object.entries(COLUMNAS)) console.log(`  ${HOJAS[t]}: ${c.length} columnas`);
}
