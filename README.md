# 🕳️ Estudio de suelo — Santiago Solar (Biocys)

App instalable en el celular (PWA) y **100 % offline** para registrar en terreno
el estudio de suelo de Santiago Solar, con **punto GPS** y **fotografías
etiquetadas**. Funciona igual que la ficha de colecta de semillas
([colectasemillas](https://github.com/Neecocad/colectasemillas)): todo se guarda
en el celular sin señal y el botón **Sincronizar** lo envía a una planilla de
Google Sheets y las fotos a Drive.

> **PWA** = página web que se instala como app y funciona sin internet.
> **IndexedDB** = la "base de datos" interna del navegador, donde quedan los
> registros mientras no hay señal.

## Las cinco fichas

Arriba del formulario se elige la ficha. Campos y listas vienen de
`datos/Informacion_de_UH_y_calicatas.xlsx` (hojas *Parametros calicata +
formulari*, *Parametros muestras de suelo*, *Parametros humedad* y *Parametros
raices*).

| Ficha | Qué es un registro | Fotos | Datos que se van agregando |
|---|---|---|---|
| 🕳️ **Calicata** | Descripción de una calicata: identificación, entorno y perfil | Entorno, limitante (si hay) | — |
| 🟫 **Horizontes** | Horizontes de una calicata registrados por una persona (asociados por el código de calicata) | Perfil completo | **Horizontes** (O, A1, A2, B…), cada uno con su foto de detalle |
| 🧪 **Muestras** | La toma de muestras en una calicata: MA, MI o ambas, con la extracción en común | Una por muestra (MA y/o MI) | — |
| 💧 **Humedad** | Una evaluación de humedad en una calicata | Una por medición | **Mediciones por profundidad** |
| 🌱 **Raíces** | Un individuo evaluado (espino, quillay o litre) | Individuo y sistema radicular | — |

### Horizontes (y mediciones de humedad)

Los horizontes van en su **propia pestaña** (🟫 Horizontes). Primero se elige
el **código de calicata**: así varias personas pueden describir la misma
calicata (por ejemplo, una registra O y A1 y otra A2 y B) y todo queda junto en
la planilla por ese código. Luego se toca **➕ Agregar horizonte** por cada
horizonte que registra esa persona, en orden desde la superficie. Cada horizonte se abre
como una tarjeta con todos sus campos (designación, profundidades, límite,
color Munsell, estructura, consistencias, textura, pedregosidad, raíces,
porosidad, moteados, cementación, humedad, observaciones y foto de detalle).
Al cerrarla queda el resumen, por ejemplo **Horizonte 2 · A1 · 5–25 cm**.

- La profundidad de inicio de un horizonte nuevo parte donde terminó el anterior.
- **Designación** (según *Especificación formulario designación horizontes
  Santiago Solar*, guardada en `docs/`): se elige el **tipo** (Simple,
  Transicional, Combinado), el **horizonte principal** (y el secundario en T y
  C), el **sufijo 1** filtrado por el horizonte y el **sufijo 2** solo cuando la
  combinación está aceptada; opcionales la discontinuidad litológica (2…), la
  subdivisión (1…) y la reaparición ('). La designación final se arma sola
  (p. ej. `2Btss1`, `BC`, `B/C`, `Crt`). Al cambiar el horizonte, las opciones
  que ya no corresponden se limpian. Lo no previsto va por **«Otra
  designación»**: exige una justificación en Observaciones y queda marcado
  *Pendiente de revisión técnica* en la planilla.
- El **número de horizontes** de la calicata no se pide en la app: lo cuenta
  la planilla (hoja *Avance*, columna *Número de horizontes*) como
  **designaciones distintas** de esa calicata, así un horizonte descrito por dos
  evaluadores no se cuenta dos veces. La columna *Evaluadores de horizontes*
  dice quiénes registraron horizontes, y en *Registro horizontes* cada fila
  trae cuántos horizontes registró ese evaluador.
- La **foto del perfil completo** es **opcional** en la pestaña Horizontes:
  si dos evaluadores trabajan a la vez, basta con que uno la tome. La columna
  *Fotos del perfil completo* de *Avance* cuenta cuántas hay por calicata
  (0 = falta tomarla; 2 = se tomó dos veces).
- En **Humedad** la foto de cada medición es **opcional**. Si no se toma
  ninguna foto, el punto GPS se toma con el botón **📍 Tomar punto**.
- En **Muestras** las fotos de MA y MI también son **opcionales** (mismo
  cuidado con el punto GPS si no se toma ninguna).
- En la planilla cada horizonte es **una fila** de la hoja *Horizontes*, con el
  código de calicata, la UH, la fecha y el evaluador repetidos para poder filtrar.

Las mediciones de humedad funcionan igual (hoja *Mediciones humedad*).

### Lo que se completa solo

- **UH** (y **sector** en humedad) al elegir la calicata, según el listado del Excel.
- **Clase de pedregosidad subsuperficial** (DP1–DP5) desde el %; **categoría
  de altura** (CA-1–3) desde la altura.
- **Códigos de muestra** `UH-Calicata-Tipo` (p. ej. `UH-07-12-MA` y `UH-07-12-MI`).
- **Humedad promedio** de las repeticiones válidas.
- **Días desde que se hizo la calicata** (lo pedido en la hoja de humedad): la
  fecha de la calicata se completa sola si está registrada en el mismo celular;
  si no, se escribe.
- **Código de evaluación** de raíces: `RZ-AAAAMMDD-CódigoIndividuo`.
- **Altitud**: se propone la del GPS si el celular la entrega (se puede corregir).

### Reglas del formulario

- **Se puede guardar con campos en blanco** para completarlos después con ✏️.
  Al guardar se avisa cuántos quedaron en blanco; la tarjeta muestra
  «⚠ N en blanco» y la planilla tiene la columna *Campos en blanco*. Al
  corregir, lo que falta aparece marcado en amarillo.
- **Sí impiden guardar:** el código de calicata (en raíces, el código de
  individuo y la UH), la fecha, el punto GPS y **las fotografías**, que
  identifican el registro y la calicata; los datos con error (fuera de rango, fin de horizonte
  menor que el inicio, tipo de erosión que no cuadra, «Otra designación» sin
  justificación), y en Horizontes/Humedad al menos un horizonte/medición.
  Los campos que dependen de otro (p. ej. *foto de la limitante*) solo aparecen
  cuando corresponde.
- **Tipo de erosión** está siempre visible, entre *Erosión* y *Modo de
  formación*. Con erosión *No aparente (E1)* se marca *Sin erosión*.
- **Elegir una opción = lista desplegable.** Solo donde se puede marcar más
  de una (p. ej. *tipo de erosión*, *muestras tomadas*) se usan botones.
- **Profundidad efectiva** se elige de la lista de rangos (D1 menor de 20 cm …
  D5 mayor de 90 cm, D6 muy profundo).
- **Porcentajes** (cobertura vegetal, afloramiento rocoso, pedregosidad):
  **números enteros** entre 0 y 100; si no, aviso en rojo y no se guarda.
- **Decimales con coma** (p. ej. profundidad de inicio y término `15,5`):
  todas las medidas aceptan coma decimal; si se escribe un punto, se cambia
  solo por coma. A la planilla llegan como número.
- **Evaluador**: lista en orden alfabético (Barbara Aros, Cristian Morales,
  Hector Díaz, Mauricio Lemus, Nicolás Calderón, Sabina Madariaga) que se filtra
  al escribir; *Otro (especificar)* permite escribir otro nombre (queda en mayúsculas).
- Muestras: si la profundidad no es 40 cm aparece un **aviso** (no impide guardar).
- **Fecha y evaluador** se recuerdan para el siguiente registro **solo el mismo día**.

### Fotografías

La etiqueta va **dibujada sobre la foto** (WhatsApp y Drive borran los
metadatos):

```
Estudio de suelo · Santiago Solar
Calicata 12 · UH-07
Horizonte A1 · 5–25 cm · Detalle
Fecha: 14-12-2026 13:41
UTM 19S: 334749 E · 6286318 N
```

Si se adjunta una foto antes de tomar el punto, la app toma el punto sola.
Si se corrige un dato que sale en la etiqueta (la calicata, la designación),
la etiqueta se vuelve a dibujar sobre la imagen original.

## Sincronización con Google Sheets

```
Celular ──▶ Apps Script (/exec) ──▶ Planilla: Avance · Calicatas · Registro horizontes · Horizontes · Muestras · Humedad · Mediciones humedad · Raíces
                                └─▶ Drive / Fotografías / Calicata NN - Evaluador / (Descripción · Horizontes · Muestras · Humedad)
                                    y   Fotografías / Raíces / AAAAMMDD_UH /
```

- **Instalación del script:** [`apps-script/COMO-INSTALAR.md`](apps-script/COMO-INSTALAR.md).
- **Por partes:** se envía el registro con sus fotos y, aparte, cada horizonte o
  medición con la suya. Si algo falla por señal, el registro queda *Pendiente* y
  la próxima vez se envía solo lo que faltó.
- **Sin duplicados:** cada registro y cada horizonte tiene su ID; reenviar
  actualiza la misma fila. Las fotos tampoco se duplican.
- **Hoja Avance:** las 46 calicatas planificadas con UH y sector, y para cada
  una si ya está descrita, cuántos horizontes, muestras (MA y MI) y mediciones
  de humedad tiene, y su estado (*Pendiente*, *En curso*, *Completa* = descrita
  + muestra MA + muestra MI + humedad). Arriba, los totales. Se calcula sola.
- **Corregir:** en *Registros*, ✏️ abre el registro con las mismas validaciones.
  El **punto y las fotos ya tomadas quedan bloqueados (🔒)** (se corrige lejos
  del lugar). Se pueden **agregar o quitar horizontes**: al sincronizar, el
  horizonte quitado desaparece de la planilla y su foto va a la papelera de Drive.
- **Las correcciones se hacen en la app, no en la planilla**: lo editado a mano
  en la planilla se pierde si el registro se vuelve a enviar.
- **Columnas por título:** el script ubica cada dato por el título de la
  columna. Si un campo se quita de la app, su columna queda en la planilla con
  los datos antiguos (no se borra nada) y los campos nuevos se agregan al final.
- **Eliminar en el celular** no borra nada en la planilla ni en Drive.
- **Descargas sin internet** (pestaña Sincronizar): Excel con una hoja por tipo
  de dato y .zip con las fotos ordenadas por carpeta.

### Si un iPhone recarga la página al sincronizar

Safari en iPhone cierra y vuelve a abrir la página cuando se queda sin
memoria. Desde la v16 la app carga los registros de a uno al sincronizar y la
lista usa miniaturas pequeñas. Si aun así pasa: sincronizar más seguido (menos
registros pendientes a la vez), cerrar otras apps y pestañas, y avisar cuántos
registros y fotos tenía pendientes.

## Pendiente de definir con el equipo

- **Planilla y carpeta de destino**: crear la planilla, pegar el script y pasar
  la URL `/exec` (y el ID de la planilla) para dejarlos fijos en `js/sync.js`.
- **Texturas**: la ficha dejó la fila sin categorías; se usan las 12 clases
  texturales USDA (`js/fichas.js`, lista `textura`).
- **Infiltración**: se registra solo el **tiempo de infiltración en segundos**
  (la clasificación Baja / Media / Rápida se quitó a pedido del equipo).
- **Unidad de humedad** del instrumento (hoy acepta 0 a 100).
- **Raíces**: se agregó *Sin raíces* a la cantidad de raíces por horizonte, para
  no obligar a marcar diámetros cuando no hay.

## Estructura

```
index.html               · pantalla: Nuevo registro / Registros / Sincronizar
css/styles.css           · estilos (colores tierra)
js/fichas.js             · LAS CINCO FICHAS: campos, listas, reglas y columnas de la planilla
js/formulario.js         · dibuja una ficha, valida, GPS, fotos, horizontes que se agregan
js/fotos.js              · etiqueta dibujada sobre la foto
js/app.js                · selector de ficha, guardar, editar, lista, sincronizar
js/catalogos-datos.js    · GENERADO: calicatas → UH → sector, lista de UH
js/db.js                 · IndexedDB (guardado en el celular)
js/sync.js               · envío por partes al Apps Script
js/export.js             · Excel y .zip sin internet
js/combobox.js, utm.js, xlsx-mini.js · copiados tal cual de colectasemillas
apps-script/Codigo.gs    · script de Google (se pega en la planilla)
tools/generar_catalogos.py · regenera las calicatas desde datos/
tools/generar_columnas.mjs · copia las columnas de js/fichas.js al script
tools/generar_iconos.py  · íconos de la app a partir de datos/logo-biocys.jpg
tests/                   · pruebas del script (Node) y de la app (Chromium)
docs/PATRONES.md         · guía de patrones heredada de colectasemillas
```

## Cambiar campos o listas

- **Listas y campos de las fichas:** `js/fichas.js`. Un campo nuevo va **al
  final** de su ficha (o de los horizontes/mediciones) para no mover columnas de
  la planilla. Después: `node tools/generar_columnas.mjs`, pegar el script nuevo
  y publicar una **nueva versión**.
- **Calicatas / UH:** reemplazar el Excel en `datos/` (mismo nombre) y correr
  `python3 tools/generar_catalogos.py` (necesita `pip install openpyxl`).
- Después de cualquier cambio, subir `CACHE` en `sw.js` y `VERSION` en
  `js/app.js`; si no, los celulares pueden seguir con la versión anterior.

## Publicar (GitHub Pages)

1. **Settings → Pages → Deploy from a branch**, rama `main`, carpeta `/ (root)`.
2. La app queda en `https://neecocad.github.io/Estudio-de-suelo-Biocys/`
   (HTTPS: necesario para GPS, cámara e instalación).
3. Android: Chrome → *Instalar aplicación*. iPhone: Safari → *Agregar a pantalla de inicio*.

## Probar antes de salir a terreno

1. **Sin señal:** con la app abierta una vez, modo avión, guardar una calicata
   y, en la pestaña Horizontes, dos horizontes con fotos.
2. **Obligatorios:** Guardar con la ficha vacía → lista lo que falta, no guarda.
3. **Automáticos:** calicata 12 → UH-07; muestra MA y MI → `UH-07-12-MA` y `UH-07-12-MI`.
4. **Horizontes:** agregar O (0–5) y A1: A1 debe partir en 5.
5. **Corrección:** ✏️ en el registro de horizontes → punto y fotos con 🔒; quitar un horizonte y guardar.

Pruebas automáticas (para quien mantiene el código):

```bash
node tests/probar_script.mjs
```

```bash
python3 -m http.server 8765
```

```bash
node tests/probar_app.cjs ruta/a/una/foto.jpg
```
