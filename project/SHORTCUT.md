# Atajo «Entrena»: recordatorios y Apple Salud (fase 6)

Una PWA instalada en el iPhone **no puede** programar notificaciones locales ni leer HealthKit. El único puente posible sin servidor
es un **Atajo de Apple** (app Atajos) que la usuaria instala una sola vez desde un enlace de iCloud. La app le entrega los datos con
`shortcuts://run-shortcut?name=Entrena&input=text&text=<JSON>` y el Atajo hace el trabajo nativo (Calendario, Recordatorios, Salud).

> **Estado:** el Atajo **aún no está construido ni compartido** (hay guía en PDF) (hay que crearlo y compartirlo desde un iPhone o iPad). Esta guía describe cómo
> hacerlo; los nombres exactos de algunas acciones cambian según la versión de iOS y el idioma (aquí van en español con el nombre
> en inglés entre paréntesis). La app ya funciona sin el Atajo: los recordatorios se pueden guardar en el Calendario con un archivo `.ics`
> y el peso/estatura se pueden registrar a mano.

## 1. Qué le manda la app al Atajo

Siempre es **un texto con un diccionario JSON**. El campo `action` dice qué hacer.

### `action: "reminders"` (crear, editar o apagar los recordatorios)
```json
{ "action": "reminders", "on": true, "days": [1, 3, 5], "time": "19:00",
  "title": "Entrenar · Cuerpo completo 20 min", "url": "https://…github.io/pt-homeworkouts/",
  "profile": "Anita", "calendar": "Entrena", "repeat": "weekly", "weeks": 8,
  "dates": ["2026-11-18T19:00:00", "2026-11-20T19:00:00", "2026-11-23T19:00:00", "…"] }
```
- `days`: 0 = domingo … 6 = sábado. `time`: «HH:MM» (hora local).
- `dates`: **cada ocurrencia de las próximas `weeks` (8) semanas**, ya calculada por la app (hora local, `AAAA-MM-DDTHH:MM:SS`, en orden). El Atajo no calcula
  días ni repite: borra el calendario «Entrena» y crea un evento por fecha. `repeat` se conserva por compatibilidad y el Atajo lo ignora.
- `on: false` → `dates: []`: el Atajo solo **borra** los eventos y no crea nada.

### `action: "import"` (traer peso y estatura desde Salud)
```json
{ "action": "import", "profile": "p1", "name": "Anita", "app": "https://…github.io/pt-homeworkouts/" }
```
El Atajo responde abriendo `app + "?health=" + <JSON codificado>` con `{"weight":61.8,"height":165,"date":"2026-11-10","profile":"p1"}`
(`weightUnit`/`heightUnit` son opcionales: `kg`/`lb`, `cm`/`m`/`in`; la app convierte).

### `action: "log"` (guardar un entrenamiento terminado en Salud)
```json
{ "action": "log", "profile": "p1", "type": "Functional Strength Training",
  "start": "2026-11-17T22:00:00.000Z", "end": "2026-11-17T22:41:00.000Z", "minutes": 41, "kcal": 230, "title": "Dynamic Reset 3×3" }
```
`start`/`end` están en UTC (ISO 8601); `kcal` puede ser `null`.

## 2. Construir el Atajo «Entrena» (versión simple)

**Guía visual paso a paso (PDF, dos columnas: dibujo del bloque + nombres exactos): `project/shortcut-guide/Atajo-Entrena-guia.pdf`** (fuente: `guide.html`).
Un solo atajo llamado exactamente **Entrena**, sin menús: *Obtener diccionario de la entrada* → *Obtener valor* `action` → tres bloques **Si** (`reminders`, `import`, `log`).
Antes: crear en Calendario un calendario llamado `Entrena`. Nombres en español de iPhone (es-ES / es-419) con el inglés entre paréntesis; ver «Qué está confirmado» abajo.

1. **Obtener diccionario de la entrada** (*Get Dictionary from Input*) con «Entrada de atajo»; **Obtener valor del diccionario** clave `action` → **Establecer variable** `accion`. Tres **Si** `accion` **es** `reminders` / `import` / `log`.
2. **reminders**: valores `title`→`titulo`, `url`→`enlace`, `dates`→`fechas`; **Buscar eventos del calendario** (Calendario **es** `Entrena`) → **Eliminar eventos**;
   **Si** `fechas` **tiene algún valor** → **Repetir con cada** `fechas`: **Obtener fechas de la entrada** (elemento) → **Ajustar fecha** (+30 min) → **Añadir evento nuevo** / *Agregar nuevo evento* (título, inicio, fin, calendario `Entrena`, alerta «Al momento del evento», URL `enlace`) → **Mostrar notificación**.
   Sin repetición semanal (esa acción no la tiene): la app manda **todas** las fechas de 8 semanas (`dates`, `weeks: 8`; con `on:false`, `dates: []`, así solo borra). «Aplicar con el Atajo» otra vez renueva 8 semanas.
3. **import**: **Buscar muestras de Salud** (Peso corporal, más reciente, límite 1) y lo mismo con Estatura; **Formatear fecha** (`yyyy-MM-dd`); **Texto** `{"weight":"<peso › Valor>","height":"<estatura › Valor>","date":"<dia>","profile":"<perfil>"}` → **Copiar al portapapeles** → **Mostrar notificación**.
   Opcional: **Codificar URL** + **Texto** `app?health=…` + **Abrir URLs** (solo útil si la app se usa desde Safari). `parseHealth` acepta el valor con unidad pegada («61,8 kg», «1,65 m», «136 lb»).
4. **log**: valores `minutes`→`minutos`, `kcal`; **Si** `kcal` **tiene algún valor** → **Registrar entrenamiento** (*Log Workout*: Entrenamiento de fuerza funcional, duración, calorías) / **Si no** → el mismo sin calorías → **Mostrar notificación**.
   Se registra con la hora de ejecución (la app lo lanza al terminar). Alternativa si falla: **Registrar muestra de Salud** (*Log Health Sample*) con Tiempo de ejercicio y Energía activa.
5. Ajustes (ⓘ): nombre `Entrena`, «Mostrar en la hoja de compartir» desactivado.
6. Probar: bloque **Texto** temporal con un JSON de la sección 1 (hay ejemplos en la guía, sección 6).

## 3. Compartirlo como enlace de iCloud y conectarlo con la app

1. En Atajos: **···** sobre «Entrena» → **Compartir** → **Copiar enlace de iCloud** (sin datos personales).
2. Pega el enlace (`https://www.icloud.com/shortcuts/<código>`) en **`docs/js/health.js`** → `HEALTH.installURL`. Si cambia el nombre del atajo, actualiza `HEALTH.shortcutName`; el calendario es `HEALTH.calendarName`.
3. Publica (sube `CACHE_VERSION`). Mientras `installURL` tenga el texto de ejemplo, «Instalar atajo» queda desactivado.
4. En el iPhone: Ajustes de la app → Apple Salud → **Instalar atajo** → agregar → **Ya lo instalé**. La primera ejecución pide permisos (Calendario, Salud).

### Qué está confirmado y qué no
Al redactar esto no hubo acceso a support.apple.com (red bloqueada) ni a un iPhone: los nombres en español son **inferidos** del editor de Atajos. Confirmado por búsquedas: existen *Log Workout* (tipo, fecha opcional, duración, calorías, distancia; con fallos conocidos de duración 0 s / 5 min), *Log Health Sample* (el tipo no admite variable), *Repeat with Each* y *Add New Event* (sin parámetro de repetición documentado). Inferidos: *Eliminar eventos* (*Remove Events*), *Buscar eventos del calendario*, *Añadir evento nuevo* vs *Agregar nuevo evento*, «Si no» vs «Otro». Verificar en un iPhone real y corregir el PDF.

## 4. Limitaciones (conviene saberlas)

- **El retorno `?health=` abre Safari, no la app instalada.** iOS abre las URL `https://` en Safari aunque la PWA esté en la pantalla de inicio, y Safari y la app
  instalada **no comparten datos**. Por eso el Atajo también copia el JSON al portapapeles y la app ofrece **«Pegar datos del atajo»** (Ajustes → Apple Salud y
  en Historial → Cuerpo): después de ejecutar el Atajo, abre la app instalada y pulsa ese botón. Si usas la app desde Safari (sin instalar), el retorno automático funciona.
- **Registrar entrenamiento** (*Log Workout*) existe desde iOS 16.x con distinta cantidad de campos; en versiones antiguas no está y habrá que usar **Registrar muestra de Salud**
  (Calorías activas y Tiempo de ejercicio) o dejar de usar esa opción.
- **Repetición semanal**: «Añadir evento nuevo» no la tiene; por eso son 8 semanas de eventos sueltos y hay que volver a aplicar para renovar. El `.ics` sí repite sin fin.
- Un atajo **no puede enviar notificaciones por sí mismo**: lo que avisa es la alerta del evento de Calendario o del recordatorio. Si quieres que además se **ejecute solo**, crea una
  **Automatización** personal (Hora del día) que corra «Entrena» con entrada fija; es opcional y no la necesita la app.
- El primer uso de cada rama pide permisos y puede tardar unos segundos; con el iPhone bloqueado, algunas acciones (Salud) no se ejecutan.
- No hay manera de saber desde la web si el Atajo está instalado: por eso la app solo recuerda el botón «Ya lo instalé».
- El `.ics` y el Atajo **no se sincronizan entre sí**: si usas ambos, aparecerán dos eventos. Usa uno solo.

## 5. Recordatorios sin Atajo (archivo `.ics`)

Ajustes → Recordatorios → **Guardar en mi Calendario**: la app genera `entrena-<perfil>.ics` con **un** evento semanal (`RRULE:FREQ=WEEKLY;BYDAY=…`), una alerta
a la hora de inicio (`VALARM`, `TRIGGER:PT0S`), el título «Entrenar · {plan}», la URL de la app y un `UID` estable por perfil.
Cada edición sube `SEQUENCE`, para que Calendario lo trate como una actualización del mismo evento (puede preguntar si quieres **reemplazar** el anterior).
Si apagas los recordatorios, el botón genera una versión `METHOD:CANCEL` para **quitar** el evento (Calendario puede pedir confirmación; si no lo quita, bórralo a mano).
