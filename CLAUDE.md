# Contexto para Claude

## Cómo comunicarse en este proyecto

Quien mantiene este repositorio **no es programador de oficio** y quiere entender
lo que se construye. Explicar el **porqué** de cada decisión, traducir los
términos técnicos la primera vez (PWA, IndexedDB, service worker, rama, commit),
señalar las trampas y decir **qué mirar para comprobar que funciona**. Responder
en español.

## Qué es este proyecto

PWA offline con las **fichas de terreno del estudio de suelo de Santiago Solar**
(Biocys). Construida a partir de `Neecocad/colectasemillas` (rama
`formulario-colecta`) siguiendo su `docs/PATRONES.md` (copiado en `docs/`).
Cinco fichas, cada una con punto GPS (UTM 19S) y fotos etiquetadas:

1. **Calicata**: descripción (identificación, entorno, perfil). Sin horizontes.
2. **Horizontes**: pestaña aparte. Se elige el código de calicata y se van
   **agregando horizontes** (O, A1, A2, B…), cada uno con su foto. Varias
   personas pueden registrar horizontes de la misma calicata (un registro cada
   una); se juntan por el código. El n.º de horizontes NO va en la app: lo
   cuenta la hoja Avance (designaciones distintas, `COUNTUNIQUEIFS`) y lista
   los evaluadores; cada registro trae `horizontes_registrados`.
   Fotos en `Calicata NN - Evaluador/<Descripción|Horizontes|Muestras|Humedad>`;
   el evaluador es obligatorio porque va en el nombre de la carpeta.
   La foto del perfil completo es opcional (dos evaluadores pueden trabajar a
   la vez); Avance cuenta las fotos del perfil por calicata.
3. **Muestras**: un registro por toma; se marcan MA y/o MI, extracción común,
   un código por muestra; la foto de cada muestra es opcional.
4. **Humedad**: una evaluación por calicata + **mediciones por profundidad** que
   se van agregando; la foto de cada medición es opcional.
5. **Raíces**: una por individuo evaluado.

Fuente de campos y listas: `datos/Informacion_de_UH_y_calicatas.xlsx`, solo las
hojas «Parametros calicata + formulari», «Parametros muestras de suelo»,
«Parametros humedad» y «Parametros raices». De «Hoja1» e «Información general»
se toma únicamente el listado de calicatas → UH → sector y la lista de UH.

## Reglas que no se deben romper

- Las fichas se describen como **datos** en `js/fichas.js`; `js/formulario.js`
  las dibuja y valida. Un campo nuevo se agrega en `fichas.js`, **al final** de
  su ficha o de su lista de horizontes/mediciones (no mover columnas con datos),
  y después se corre `node tools/generar_columnas.mjs` para copiar las columnas
  al Apps Script.
- **Se puede guardar con campos en blanco** (pedido del equipo): `validar()`
  marca `falta: true` en lo vacío y la app guarda igual, con la lista en
  `en_blanco` (columna «Campos en blanco»). Solo bloquean: calicata, fecha,
  punto, campos `clave: true`, errores de formato/coherencia (`valida`, rangos)
  y el mínimo de horizontes/mediciones.
- La pendiente (% y clase A–I) se quitó de la ficha de calicata a pedido del
  equipo (sin clinómetro es difícil de medir). Exposición y forma de pendiente siguen.
- Elegir una opción = `<select>` (lista desplegable); solo `varias` usa botones.
  Profundidad efectiva es una lista de rangos (D1–D6). Porcentajes: enteros 0–100.
- Números: `<input type=text inputmode=decimal>` (no type=number) para aceptar
  **coma decimal**; `aNumero()` la convierte y se guarda como número.
- Designación de horizontes: listas dependientes (`op` como función en
  `fichas.js`, objeto `DESIG`) según `docs/Especificacion_designacion_horizontes.docx`;
  la designación final es automática (`designacionHorizonte`). Lo no previsto va
  por «Otra designación» + observación obligatoria + revisión técnica.
- Vegetación es texto libre; infiltración evaluada pide **tiempo (s)**, sin tasa ni clasificación.
- Evaluador: combo con `EVALUADORES` (orden alfabético) + «Otro (especificar)»
  que guarda el texto en mayúsculas.
- Clases automáticas según los rangos de la ficha: pedregosidad subsuperficial (DP1–DP5),
  categoría de altura (CA-1–3), promedio de humedad, días desde la calicata.
- UH y sector salen de la calicata elegida (solo lectura). En raíces se eligen.
- Fecha y evaluador se reponen **solo el mismo día** (localStorage con la fecha).
- Etiqueta de las fotos **dibujada sobre los píxeles**; se guarda la original
  para re-etiquetar. UTM huso **19S fijo**.
- **Correcciones solo desde la app** (✏️): mismo `record_id`; punto y fotos ya
  tomadas quedan bloqueados. Se pueden agregar o quitar horizontes/mediciones;
  el script borra de la planilla los quitados y manda su foto a la papelera.
- El script ubica las columnas **por título** (`_MAPAS`): columnas de campos
  quitados quedan con sus datos; títulos nuevos se agregan al final.
- `js/catalogos-datos.js` es generado (`tools/generar_catalogos.py`), y el
  bloque `<COLUMNAS>` de `Codigo.gs` también (`tools/generar_columnas.mjs`):
  nunca se editan a mano.

## Al trabajar aquí

- Probar: `node tests/probar_script.mjs` (Apps Script con Sheets/Drive
  simulados) y `node tests/probar_app.cjs foto.jpg` con `python3 -m http.server 8765`
  corriendo (Chromium + GPS simulado + servidor de sincronización simulado).
- Al cambiar cualquier archivo cacheado, subir `CACHE` en `sw.js` y `VERSION` en
  `js/app.js`.
- **Memoria (iPhone):** nunca cargar todos los registros con sus fotos
  (`DB.getRegistros()` solo para exportar). La lista usa `DB.recorrer(liviano)`
  y miniaturas (`reg.miniatura`, ~160 px); la sincronización carga los
  pendientes de a uno (`DB.idsPendientes()`). Safari en iPhone recarga la
  página cuando se queda sin memoria.
- Sincronización por partes (`js/sync.js`): el registro con sus fotos y, aparte,
  cada horizonte/medición con la suya. Upsert por `record_id` / `item_id`.
- Cambiar `apps-script/Codigo.gs` no basta: hay que pegarlo en el editor de
  Google y publicar una **nueva versión** de la implementación existente
  (nunca una implementación nueva: cambia la URL). Recordarlo siempre.
- Las fórmulas de la hoja Avance (COUNTIF/COUNTIFS, en inglés y con comas) solo
  se comprueban en Google: pedir una prueba real.
- **Publicar:** la app se publica desde `main` (GitHub Pages). El responsable
  dio permiso (15-12-2026) para que Claude una los cambios a `main` sin PR,
  **después de que pasen las dos pruebas**: trabajar en la rama `claude/…`,
  empujarla y luego `git push origin HEAD:main`. Avisar siempre que la app
  quedó publicada y qué versión debe aparecer.
