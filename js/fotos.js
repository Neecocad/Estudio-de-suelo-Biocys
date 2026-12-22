// Fotografías con etiqueta dibujada sobre la imagen (copiado de la ficha de
// colecta de semillas, generalizado a varias fotos por registro).
//
// La etiqueta se dibuja sobre los píxeles (Canvas), no en los metadatos EXIF,
// porque WhatsApp, Drive y otras apps suelen borrar los EXIF. Se guarda también
// la imagen original SIN etiqueta (`original`) para volver a dibujarla si
// cambia lo que dice (p. ej. se corrige la calicata o la designación del
// horizonte). Es siempre la misma imagen de terreno: solo cambia el texto.

const MAX_LADO = 1600;
const CALIDAD = 0.85;

export function fechaHora(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function dataUrlABlob(dataUrl) {
  const [cab, b64] = dataUrl.split(',');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: (cab.match(/data:([^;]+)/) || [])[1] || 'image/jpeg' });
}

// Miniatura pequeña (≈160 px) para la lista de registros: mostrar las fotos
// completas en cada tarjeta gasta mucha memoria (sobre todo en iPhone).
export async function miniatura(dataUrl, lado = 160) {
  if (!dataUrl) return '';
  const img = await cargarImagen(dataUrlABlob(dataUrl));
  const esc = Math.min(1, lado / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * esc);
  c.height = Math.round(img.height * esc);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

function cargarImagen(archivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')); };
    img.src = url;
  });
}

// Corta una línea en varias para que quepa en `ancho` (por palabras).
function cortarLinea(ctx, texto, ancho) {
  const palabras = texto.split(' ');
  const out = [];
  let actual = '';
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (actual && ctx.measureText(prueba).width > ancho) { out.push(actual); actual = p; }
    else actual = prueba;
  }
  if (actual) out.push(actual);
  return out;
}

// Dibuja `lineas` sobre la imagen. `foto` = { archivo?, original?, ... }.
// Devuelve { dataUrl, original, etiqueta }.
export async function etiquetar(foto, lineas) {
  const fuente = foto.archivo || (foto.original ? dataUrlABlob(foto.original) : null);
  if (!fuente) return { dataUrl: foto.dataUrl, original: foto.original || null, etiqueta: foto.etiqueta || '' };
  const img = await cargarImagen(fuente);
  const escala = Math.min(1, MAX_LADO / Math.max(img.width, img.height));
  const w = Math.round(img.width * escala);
  const h = Math.round(img.height * escala);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const original = foto.original || canvas.toDataURL('image/jpeg', CALIDAD);

  // Letra proporcional a la foto, achicada hasta que la línea más larga quepa,
  // sin bajar de un mínimo legible: lo que igual no quepa se corta en dos.
  let fs = Math.max(16, Math.round(Math.min(w, h) * 0.038));
  const fsMin = Math.max(12, Math.round(Math.min(w, h) * 0.026));
  const anchoMax = (t) => {
    ctx.font = `bold ${t}px sans-serif`;
    return Math.max(...lineas.map((l) => ctx.measureText(l).width));
  };
  while (fs > fsMin && anchoMax(fs) > w - fs * 2) fs -= 1;
  ctx.font = `bold ${fs}px sans-serif`;
  const pad = Math.round(fs * 0.6);
  const cortadas = lineas.flatMap((l) => cortarLinea(ctx, l, w - pad * 2));
  const altoLinea = Math.round(fs * 1.35);
  const altoCaja = altoLinea * cortadas.length + pad * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, h - altoCaja, w, altoCaja);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'top';
  cortadas.forEach((l, i) => ctx.fillText(l, pad, h - altoCaja + pad + i * altoLinea));

  return { dataUrl: canvas.toDataURL('image/jpeg', CALIDAD), original, etiqueta: lineas.join(' | ') };
}
