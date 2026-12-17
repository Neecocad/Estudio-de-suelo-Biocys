# Cómo instalar el script de sincronización (paso a paso)

Toma unos 10 minutos, en un computador, con esta guía al lado.

## Qué vas a hacer y por qué

La app del celular no puede escribir directamente en Google Sheets. Necesita un
intermediario: un **Apps Script**, un programa pequeño que vive dentro de la
planilla. Al publicarlo como **aplicación web** (Google lo llama
*implementación*), Google le da una dirección que termina en `/exec`. La app
envía cada registro a esa dirección y el script lo escribe en la planilla y
guarda las fotos en Drive.

```
Celular ──▶ https://script.google.com/…/exec ──▶ Planilla: Avance · Calicatas · Registro horizontes · Horizontes · Muestras
                                              │            Humedad · Mediciones humedad · Raíces
                                              └─▶ Drive (carpeta de la planilla) / Fotografías /
                                                     Calicata NN - Evaluador / Descripción · Horizontes · Muestras · Humedad
                                                     Raíces / AAAAMMDD_UH /
```

## ⚠️ La cuenta que instala

El script se ejecuta **con la cuenta de quien lo publica** ("Ejecutar como: Yo").
Esa cuenta debe poder **editar** la planilla y la carpeta donde está. Usa una
cuenta institucional que no vaya a desaparecer.

## Los pasos

### 1. Crear la planilla
En Drive, en la carpeta donde quieras los datos (por ejemplo una unidad
compartida del proyecto), crea una hoja de cálculo nueva, por ejemplo
**BD_Estudio de suelo Santiago Solar**. Las fotos se guardarán en una carpeta
**Fotografías** que el script crea al lado de la planilla.

### 2. Pegar el script
1. En la planilla: **Extensiones → Apps Script**.
2. En GitHub abre `apps-script/Codigo.gs` y presiona el botón **copiar**.
3. En el editor selecciona todo (Ctrl+A / Cmd+A), pega encima y guarda (Ctrl+S).

No hay que cambiar nada: el script usa la planilla en la que está pegado y la
carpeta donde está esa planilla.

### 3. Crear las hojas
Arriba del editor, en la lista de funciones elige **instalar** y presiona
**Ejecutar**. La primera vez pide permisos: **Revisar permisos → tu cuenta**.
Si aparece "Google no verificó esta app": **Configuración avanzada → Ir a … (no
seguro) → Permitir** (es normal en un script propio). Vuelve a la planilla: deben
aparecer las hojas **Avance**, Calicatas, Registro horizontes, Horizontes, Muestras, Humedad,
Mediciones humedad y Raíces. En Avance, las 46 calicatas con estado *Pendiente*.

### 4. Publicar (solo la primera vez)
**Implementar → Nueva implementación** → engranaje ⚙️ → **Aplicación web**:
- Ejecutar como: **Yo**
- Quién tiene acceso: **Cualquier persona**

> **¿"Cualquier persona" es seguro?** Significa que la app puede enviar datos sin
> que cada evaluador inicie sesión en Google. Solo quien conozca la dirección
> `/exec` puede enviar, y el script solo acepta registros de esta app. **No** da
> acceso a la planilla ni a las fotos.

### 5. Copiar la dirección y probarla
1. Copia la **URL de la aplicación web** (termina en `/exec`) y ábrela en el
   navegador. Debe responder `"status":"ok"` con el nombre de la planilla y la
   carpeta. Si dice `"status":"error"`, el mensaje explica qué falta.
2. Pásale esa URL a quien mantiene el repositorio para dejarla fija en la app
   (`DEFAULT_URL` en `js/sync.js`, y el ID de la planilla en `PLANILLA_ID`).
   Mientras tanto se pega en cada celular: **Sincronizar → Configuración**.

### 6. Cuando el script cambie
**No** crees una implementación nueva (cambia la URL). En su lugar:
1. Pega el archivo nuevo en el editor y guarda.
2. **Implementar → Administrar implementaciones → editar (✏️) → Versión: Nueva
   versión → Implementar.**

## Comprobar que todo funciona

1. En un celular, guarda una calicata de prueba y, en la pestaña Horizontes,
   un registro de esa calicata con dos horizontes. Sincroniza.
2. En la planilla: una fila en **Calicatas**, una en **Registro horizontes** y
   dos en **Horizontes**; las celdas
   de fotografía son enlaces. En **Avance** esa calicata pasa a *En curso*.
3. En Drive: **Fotografías → Calicata NN - Evaluador → Descripción / Horizontes /
   Muestras / Humedad** con las fotos etiquetadas.
4. En la app, corrige el registro de horizontes (✏️), quita un horizonte y sincroniza: la
   fila de ese horizonte desaparece y su foto va a la papelera; nada se duplica.
5. Borra después las filas y fotos de prueba.
