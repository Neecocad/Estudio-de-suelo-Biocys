// Exportación sin internet: Excel con una hoja por tipo de dato (las mismas
// columnas de la planilla de Google) y las fotos en un .zip.
import { buildXlsx, zipStore } from './xlsx-mini.js';
import { COLUMNAS, HOJAS } from './fichas.js';
import { partes } from './sync.js';

function hoy() {
  return new Date().toISOString().slice(0, 10);
}

function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function ordenar(regs) {
  return [...regs].sort((a, b) =>
    (a.fecha || '').localeCompare(b.fecha || '') || (a.fecha_creacion || '').localeCompare(b.fecha_creacion || ''));
}

function dataUrlABytes(dataUrl) {
  const bin = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Filas por tipo (calicata, horizonte, muestra…), armadas con las mismas
// "partes" que se envían a la planilla.
export function hojasExcel(regs) {
  const filas = Object.fromEntries(Object.keys(COLUMNAS).map((t) => [t, [COLUMNAS[t].map(([titulo]) => titulo)]]));
  for (const reg of ordenar(regs)) {
    for (const p of partes(reg)) {
      const d = { ...p.datos, _sincronizado: reg.fecha_sincronizacion || '' };
      filas[p.tipo].push(COLUMNAS[p.tipo].map(([, campo]) => d[campo] ?? ''));
    }
  }
  return Object.keys(COLUMNAS).map((t) => ({ name: HOJAS[t], rows: filas[t] }));
}

export function descargarExcel(regs) {
  descargar(buildXlsx(hojasExcel(regs)), `estudio_suelo_santiago_solar_${hoy()}.xlsx`);
}

export function descargarFotosZip(regs) {
  const archivos = [];
  for (const reg of ordenar(regs)) {
    for (const p of partes(reg)) {
      for (const foto of Object.values(p.fotos)) {
        if (foto.dataUrl) archivos.push([`${p.carpeta}/${foto.nombre}`, dataUrlABytes(foto.dataUrl)]);
      }
    }
  }
  descargar(zipStore(archivos, 'application/zip'), `fotos_estudio_suelo_${hoy()}.zip`);
}
