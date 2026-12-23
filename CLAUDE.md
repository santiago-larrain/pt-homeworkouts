# CLAUDE.md: PT Home Workouts

Web app (PWA) de entrenamiento en casa para **Anita**, instalable en iPhone desde Safari ("Agregar a inicio"),
sin cuentas ni servidor. Se publica con **GitHub Pages desde la carpeta `/docs`** de la rama `main`.
Todo el contenido visible está en **español** (Chile/neutral). El código y los comentarios técnicos pueden estar en español.

## Mapa del repo

| Ruta | Qué es |
|---|---|
| `docs/` | **La app publicada** (raíz de GitHub Pages). Sin build: HTML + ES modules + CSS. |
| `docs/data/catalog.js` | **Galería de movimientos** (`MOVES`, 92): los 17 originales + `moves2.js`. Fuente de verdad de cada ejercicio. La app solo muestra los que tienen fotogramas (`hasFrames`; desde v1.36, los 92). |
| `docs/data/moves2.js` | Movimientos v2 (`MOVES2`, 75) con `CATEGORIES2` y `EQUIPMENT2`; lo genera `project/tools/gen_moves2.py` desde `project/catalog_v2/moves.json`. `catalog.js` los concatena. |
| `docs/data/plans.js` | **Planes incluidos** (`DEFAULT_PLANS`): *Orión* (antes Dynamic Reset 3×3) + `PLANS2`. |
| `docs/data/plans2.js` | Planes v2 (`PLANS2`, 7), con nombres de constelaciones: nombre con inicial según el foco (v1.20: A abdomen, B brazos, P piernas/glúteos, C cuerpo completo, M movilidad): Casiopea (cuerpo completo 20), Pléyades (glúteos y piernas con bandas), Bellatrix (tren superior), Andrómeda (id `core-postura`, core y postura), Miranda (movilidad 10) + **Polaris** (id `andromeda`, glúteos, pecho y cintura) y **Vía Láctea** (4 ejercicios al límite); lunas rápidas Mimas, Pandora, Ariel, Bianca, Calisto. `store.migrateLetterNames` (estado v9) renombra por id solo si la copia conserva el nombre anterior. Spec: `project/PLANS_ANITA.md`. |
| `docs/js/musclemap.js` · `docs/data/muscles.js` | **Mapa muscular** (SVG frente/espalda teñido por carga) y su geometría/alias. Ver `project/MUSCLEMAP.md`. |
| `docs/js/health.js` | Fase 6 (v1.8): configuración del Atajo de Apple (nombre, enlace iCloud), `.ics` de recordatorios, URLs `shortcuts://`, lectura de `?health=`. Ver `project/SHORTCUT.md`. |
| `docs/js/calories.js` | Motor de calorías (funciones puras): MET × peso con corrección Mifflin, descansos, carga acotada. Autotest: `node project/tools/test_calories.mjs`. Ver `project/RESEARCH_CALORIES.md`. |
| `docs/js/progress.js` | Semanas, meta semanal, racha en SEMANAS e hitos (puras). Los hitos se guardan por perfil en `profile.milestones`. |
| `docs/js/rotation.js` | **Rotación dinámica** (v1.27, pura): por sesión propone cambiar UN ejercicio del plan por otro compatible (patrón de movimiento, equilibrio del bloque, foco compartido, mismo o más nivel, carga → carga, intensidad ≥ 80 %, implementos que hay en casa). No rota calentamientos, estiramientos, aro ni escaleras. Solo usa movimientos con fotogramas. |
| `docs/js/levels.js` | **Niveles y XP** (v1.27, puras): `xpLedger`, 18 `LEVELS`, retos semanales, equipo recomendado por nivel. Ver `project/LEVELS.md`. |
| `docs/js/food.js` · `docs/data/food.js` | **Desafíos de alimentación** (v1.29, reemplazan al hábito de v1.28): 61 metas en orden, una a la vez (saltar = al final, sin XP), sin gluten, con «qué hace en tu cuerpo» (zonas sobre el cuerpo del mapa muscular). Ver `project/NUTRITION.md`. |
| `docs/js/recipes.js` | **Recetario privado** (v1.29): importa un JSON (`ptw-recetario`) a IndexedDB del teléfono. Los libros tienen derechos de autor: **nunca** van al repo (`.gitignore` bloquea `recetario*.json`). |
| `docs/js/gestures.js` | **Gestos que siguen al dedo** (v1.33): `edgeBack` (deslizar desde el borde izquierdo para volver; la vista anterior asoma debajo desde `snaps`, guardadas al hacer `push`) y `sheetDrag` (arrastrar una hoja hacia abajo para cerrarla; borde izquierdo = su botón «Atrás»). Solo táctil; el primer `touchmove` decide la dirección. |
| `docs/js/engine.js` | Convierte un plan en pasos del temporizador (`buildSteps`), textos de dosis y estimaciones. |
| `docs/js/app.js` | UI: navegación por pestañas, vistas, sheets, editor de planes y **reproductor** (`P`). |
| `docs/js/store.js` | Estado en `localStorage` (`ptw.state.v1`): ajustes, planes editados, historial. |
| `docs/js/audio.js` | Pitidos con Web Audio + voz guía (`speechSynthesis`). |
| `docs/sw.js` | Service worker (offline). **Subir `CACHE_VERSION` en cada cambio.** Al instalar guarda el núcleo + la miniatura de cada movimiento; los fotogramas de los planes de la usuaria los pide la app con un mensaje `warm` y el resto se guarda al verlos. |
| `docs/data/anim.js` · `docs/data/arrows.js` | **Animaciones** (`ANIM`): fotogramas por movimiento y qué fotograma es cada posición; `ARROWS`: flechas de movimiento (se generan, no se editan a mano). |
| `docs/js/frames.js` | Reproductor de fotogramas (`FrameAnimator`): precarga, fundidos, pausas en cada posición, respiración y capa SVG de flechas (se espeja con `.flip`). |
| `docs/img/anim/<f\|m>/<id>-<k>.webp` | **Fotogramas** (fuente de verdad visual, v1.3), mujer `f` y hombre `m`. `list.json` = lista para el service worker. |
| `docs/js/rig/` | Modelo vectorial anterior (v1.2). Solo **respaldo** para movimientos sin fotogramas. |
| `docs/img/equipment/<id>.webp` | Ilustraciones de implementos (v1.9, Wonder, 360 px) para la hoja de cada implemento (chips de equipo → `eqSheetHTML` en `app.js`; cargas por perfil en `profile.loads`). Fuentes en `project/references/equipment/`. |
| `docs/img/moves/<id>-N.webp` | Ilustraciones antiguas (ChatGPT/vector). **Ya no se usan en la app**; quedan como referencia visual. |
| `project/renderer/` | Versión Node antigua del dibujo (exporta PNG). La app usa `docs/js/rig/`. |
| `project/tools/compose_anim.py` | **Movimientos compuestos** (v1.36): los 14 multiarticulares de v1.27 no tienen tira de Wonder; se arman como títere con piezas de los fotogramas ya existentes (mismo personaje) y accesorios vectoriales. En `anim_config.json` llevan `"composed": true` y `build_anim.py` llama a `compose_anim.build(id, modelo)`. Los polígonos están en píxeles del fotograma de origen: si cambias un fotograma usado como fuente, revisa los compuestos. |
| `project/references/anim/` | Tiras originales de Wonder (`<f\|m>-<id>.jpg`), fuente de los fotogramas. |
| `project/tools/anim_config.json` | **Configuración por movimiento** (fotogramas, ancla, cortes por modelo, `pos`, `loop`, flechas manuales…). Dirige `build_anim.py`. |
| `project/tools/build_anim.py` | Recorta las tiras → `docs/img/anim/`, y genera `anim.js`, `arrows.js` y `list.json` (usa `strip_frames.py` y `arrows.py`). |
| `project/` | Contexto, investigación, decisiones de diseño, prompts de imágenes y material fuente (NO se publica como app, pero el repo es público). |

Lee también: `project/PROGRAM.md` (rutina original), `project/RESEARCH.md` (técnica de cada ejercicio),
`project/DESIGN.md` (sistema visual, HIG), `project/IMAGES.md` (cómo se generan y procesan las ilustraciones),
`project/ROADMAP.md` (pendientes).

## Modelo de datos

- **Movimiento** (`MOVES`): `id`, `name`, `category`, `group` (grupo muscular para filtrar), `level` (1-3), `met`, `sided`/`mirror`, `equipment[]`, `focus[]` (músculos en foco: naranja), `support[]` (apoyo: amarillo),
  `cue` (clave técnica corta), `setup?` (nota de preparación: se muestra bajo la clave técnica en el detalle y en el reproductor), `tips[]`, `positions[2]` con `{label, breath:'in'|'ex', verb, img}`, `dose` por defecto, `imageStatus` (`final` | `placeholder`).
  `breath` indica cómo respirar **para llegar** a esa posición (regla: exhala en el esfuerzo).
- **Dosis**: `{type:'time', secs, perSide?, note?}` | `{type:'reps', min, max, perSide?, alternating?, unit?}` |
  `{type:'phases', phases:[{label, secs, pos, perSide?}]}` (`pos` fija qué imagen se muestra).
- **Plan**: `{id, name, subtitle, goal, frequency, mode:'solo'|'duo', people?, sections:[{id, name, note, kind:'circuit'|'sequence', rounds, rest, gap?, items:[{move, dose?, b?}]}]}`.
  `gap?` (s) fija la pausa entre ejercicios de ese bloque (el motor usa el menor entre `gap` y Ajustes → Descanso entre ejercicios); sin `gap`, vale Ajustes. `rest` solo actúa en circuitos (entre rondas).
  **Plan en pareja** (`mode:'duo'`): cada item agrega `b: {move, dose}` para la persona 2; `people: [{name, model:'f'|'m'}, …]`.
  Un solo ritmo para ambas: `settings.duoGovern` = `'time'` (reps → segundos con `secsPerRep`, se usa el más largo) o `'reps'` (espera "Hecho" de las dos).
  En el reproductor: persona 1 arriba, controles al centro, persona 2 abajo.
- **Animación (v1.3)**: cada movimiento es una secuencia de 3-5 **fotogramas** del mismo personaje, generados con Wonder
  como una "tira" (todas las poses en una sola imagen, así el personaje sale idéntico) y recortados/alineados por
  `project/tools/build_anim.py`. `ANIM[id]` en `docs/data/anim.js`: `n` fotogramas, `pos` (fotograma de cada posición),
  `loop` (ciclo en vez de ida y vuelta). `FrameAnimator` recorre los fotogramas con fundidos y se detiene en cada posición;
  con una posición fija (fases, `dose.phases[].pos`) muestra ese fotograma quieto. Las miniaturas usan el fotograma de la posición.
  El borde de la imagen (`.glow`) se tiñe de azul (inhala) o rojo (exhala) según la posición hacia la que va.
  Movimientos sin entrada en `ANIM` usan el modelo vectorial de `docs/js/rig/` (v1.2) como respaldo.
- **Modelos**: `settings.model` ('f' | 'm') o `plan.people[i].model` en planes en pareja → carpeta `img/anim/f` o `img/anim/m`.
  Mujer: hoja `project/references/character-sheet.jpg`; hombre: `character-sheet-male.jpg`.
  Los planes referencian movimientos por id: **galería y planes están desacoplados**.
- **Historial (v1.6)**: cada sesión guarda `profiles`, `kcal:{perfil:n}`, `kcalApprox` (perfiles que usaron datos por defecto), `moveSecs:{perfil:{movimiento:segundos}}`, `secs`, `planId`, `blocks`. Las sesiones anteriores no tienen kcal. Perfil: `weights:[{date,kg,cm?}]`, `weeklyGoal`, `milestones:{id:fecha}`.
- **Destacados y rotación (v1.16, `state.version` 8)**: `plan.starred` (bool) + `state.starOrder` (ids, orden de la rotación; `store.starred()`, `store.setStar()`). Por defecto ★ Orión, Polaris (id `andromeda`), Vía Láctea; los planes propios nacen destacados. Inicio: tarjeta grande = siguiente destacado tras la última sesión completa (no parcial, no actividad) de un plan destacado; debajo los otros destacados; «Archivo» plegado con el resto. `store.migrateNames` renombra las copias guardadas solo si el nombre sigue siendo el original. `restoreBuiltin` conserva `starred`.
- **Actividades (v1.16)**: entrada de historial `{id, type:'activity', activity:'bici'|'caminata'|'correr'|'natacion'|'yoga'|'otra', date, secs, km?, intensity:'suave'|'moderada'|'intensa', profiles:[pid], kcal:{pid:n}, kcalApprox?}` (sin `planId`/`moveSecs`). Cuenta para la meta semanal, calendario, totales y kcal (`calories.js`: `activityKcal`, MET en `ACTIVITIES`; bicicleta por velocidad si hay km); no entra en la rotación, en el mapa muscular ni en el hito «sesiones». Se edita/elimina desde Historial.
- **Ajuste al terminar (v1.16)**: el reproductor anota por paso de trabajo si se saltó y, en repeticiones manuales, el tiempo hasta «Hecho» frente a reps máx × `secsPerRep` (`P.adj`, `analyze`, `suggest`). Una sola tarjeta en el cierre (solo planes individuales): «costó hoy» (saltado, o > 1,8× en ≥ 2 rondas) → [Cambiar por Y] / [Quitar] / [Dejar]; si no, progresión (+2 reps, +5 s) o «mancuerna más pesada» (reps máx ≥ 20 dos sesiones seguidas, `history.easy:{move:maxReps}`). Se aplica a la copia guardada del plan. Lo descartado se guarda en `state.adjust.dismissed[clave]` y no se repite.
- **Escalera (v1.27)**: dosis `{type:'ladder', from, to, rest}` (p. ej. hip thrust 3→7 con 15 s entre peldaños); `buildSteps` intercala pasos `rest` «Respira» entre peldaños; no la toca la rotación.
- **Rotación y cierre en dos pantallas (v1.27, `state.version` 10)**: `state.rotation = {cur:{planId:propuesta}, rejected:{'a>b':n}, tried:{move:fecha}, last:{planId:{move:fecha}}}`. La propuesta se ve en Inicio y en el plan (⇄ otra / ✕ hoy sin cambios); el reproductor la aplica solo a esa sesión (badge «Nuevo»). Cierre: pantalla 1 «cómo te fue» (XP, caritas, ¿te la quedas?, ajuste) → pantalla 2 póster con «Finaliza con una selfie 📸» y «Terminar». Si se la queda, se escribe en la copia guardada del plan; la entrada de historial lleva `novelty:{from,to,kept}`. `store.migratePlansV10` actualiza solo los planes incluidos sin cambios (por huella `FP_V126`); los editados reciben `updateAvailable` y un aviso «Usar la nueva / Mantener la mía».
- **Desafíos de alimentación (v1.29)**: `profile.food = {queue, prog:{id:[días]}, done:[{id,date,round}], skips:{id:n}, last, round, noGluten}` (se crea al primer uso con `foodOf`, sin migración); el actual es `queue[0]`, un toque por día. XP: +5 por día, +30 por desafío, +50 si es receta (sumados en `ledgerOf`); el `profile.habit` de v1.28 se conserva y sigue sumando. Logros de alimentación vía `statsOf(…, foodStats(perfil))`. `settings.foodTips` oculta la tarjeta; `settings.recipePack` = resumen del recetario importado.
- **Inicio (v1.29)**: nivel como insignia de rango (v1.34: escudo con 1-3 galones, uno cada 6 niveles, que se llena con el XP; números de rango y racha en `.chip-n`, mismo tamaño y altura) con número a la izquierda de la racha (abre la hoja de nivel); la semana son solo 7 círculos con la letra del día; luego el desafío de alimentación y el plan que toca. «Registrar actividad» está en Historial y en la hoja de la racha.
- **Recetas en Movimientos (v1.30)**: botón arriba a la derecha alterna Movimientos ↔ Recetas (`ui.movesMode`, recordado en `localStorage` `ptw.movesMode`; la pestaña inferior pasa a llamarse «Recetas»). Desde v1.31 la portada muestra solo dos tarjetas de libro (`.rb-card`, acción `recBook`); al tocarlas se abre la vista `recBook` con su guía, secciones y búsqueda propia (`ui.rbq`). La búsqueda de la portada busca en ambos libros por nombre o ingrediente; chip «Solo sin gluten». Vistas `recBook`, `recipe` y `recGuide` en la pila de la pestaña, que se conserva al cambiar de pestaña.
- **Navegación (v1.33)**: al volver (botón, gesto o `render('swipe')`) la vista recupera su scroll (`_sc` en la entrada de la pila). Tocar la pestaña activa: en la raíz sube al principio; más adentro, vuelve a la raíz.
- **Pop-up de efectos (v1.35)**: al marcar un desafío (cada día o al cumplirlo) `foodPop` muestra en `#food-pop` el alimento entrando al cuerpo y sus zonas (`benefitsOf`) de a una; avanza solo o al tocar, y al final quedan todas para releer. Reemplaza al toast; desmarcar no lo abre.
- **Desafíos futuros (v1.30)**: en «El camino» se abre cualquier desafío y se puede marcar «Hecho» (`tick(f, now, id)`): suma XP y, al cumplirse, sale de la fila sin cambiar el orden; «Deshacer» lo devuelve a su lugar (`last.pos`).
- **Mapa muscular**: `muscleLoad(plan)` / `muscleLoadFromMoves(...)` → carga 0..1 por músculo canónico (foco 1, apoyo 0,5, por tiempo de trabajo). Tarjetas «Qué trabaja» en el detalle del plan (con selector de persona en pareja) y del movimiento, mapa semanal/mensual en Historial → Actividad (a partir de `moveSecs`), mapa de la sesión en su detalle (desde v1.27 el cierre del reproductor ya no lo muestra). Los nombres de `focus`/`support` se reconocen con los alias de `muscles.js` (`canonicalMuscles`); la búsqueda y el filtro «Músculo específico» del catálogo usan lo mismo.
- **Recordatorios y Salud (v1.8)**: `profile.reminders = {on, days:[0-6 (0=domingo)], time:'HH:MM', seq}`; `settings.healthShortcut` (¿instalado el Atajo?), `settings.healthLog` (guardar entrenamientos en Salud), `settings.reminderOffer` (oferta de recordatorio descartada). Pesos importados de Salud llevan `source:'salud'`. El puente con iOS es solo un Atajo (`project/SHORTCUT.md`): ni notificaciones locales ni HealthKit son posibles en una PWA.
- **Aro (v1.12, `state.version` 7)**: seis posiciones QUIETAS, una por foto de referencia (ids `ring-squeeze` tumbada, `ring-adductor-lift` sobre antebrazos, `ring-legs-45`, `ring-legs-up`, `ring-side-low`, `ring-legs-side`; los dos laterales `sided`+`mirror`, `perSide`). El cuerpo no se mueve: la tira son 3 fotogramas de la misma pose con el aro suelto → un poco apretado (o `still: true` en `anim_config.json` si el aro de perfil no se ve comprimirse: 2 fotogramas idénticos). Posiciones `[Suelta (inhala), Aprieta (exhala)]`, dosis de tiempo (20 s, `note` «aprieta y suelta al ritmo de la respiración»). Flechas manuales por pares hacia el aro: hacia adentro al apretar, hacia afuera al soltar; `padR` en la config agrega margen de papel a la derecha para que quepan. `store.migrateRing6` reemplaza los cuatro items por defecto del bloque B3 de «Dynamic Reset 3×3» por los seis solo si siguen idénticos (y pone 2 rondas si el bloque seguía por defecto); si la usuaria lo editó, no se toca.
- Los planes incluidos se copian al estado local al primer uso. Las ediciones de la usuaria nunca se sobrescriben;
  "Restaurar plan original" vuelve a copiar desde `plans.js`. Los planes nuevos de `plans.js` se agregan solos.

## Reglas al cambiar cosas

1. **Nunca romper datos guardados**: si cambias la forma del estado, migra en `store.load()` (no cambies `KEY` sin migración).
2. Movimiento nuevo: entrada en `project/catalog_v2/moves.json` (y `python3 project/tools/gen_moves2.py` → `docs/data/moves2.js`) o en `MOVES` de `catalog.js`;
   tiras de Wonder para mujer y hombre (`project/prompts/PROMPTS_v5_wonder_strips.md`) guardadas en `project/references/anim/<f|m>-<id>.jpg`;
   su entrada en `project/tools/anim_config.json` (fotogramas, ancla, cortes, `pos`, `loop`, flechas) y `python3 project/tools/build_anim.py <id>`,
   que genera los fotogramas, `docs/data/anim.js`, `docs/data/arrows.js` y `docs/img/anim/list.json` (ya no hay que editar `ANIM` ni `STRIPS` a mano).
   Revisa la tira (biomecánica, lados, aro/banda), los fotogramas recortados y las flechas (`docs/dev/anim.html`) antes de publicar.
   Sube `CACHE_VERSION` en `docs/sw.js`; si el movimiento usa archivos JS nuevos, agrégalos a `CORE`.
3. Cambios de UI: respeta `project/DESIGN.md`: un solo color de acento (rosa `#E0457B` / `#FF6E9C` en oscuro),
   fuente del sistema, listas agrupadas, zonas táctiles ≥ 44 px, modo claro/oscuro, `prefers-reduced-motion`.
4. iOS: el audio solo se activa tras un toque (`unlockAudio()` al iniciar la sesión). El temporizador usa
   timestamps (`endsAt`) para seguir correcto si la pantalla se bloquea. La pantalla se mantiene encendida con Wake Lock.
   Cada paso tiene `key` estable: los ajustes cambiados durante una sesión (botón ⚙︎ del reproductor) reconstruyen los pasos
   (`P.rebuild`) sin perder la posición.
   Datos: `localStorage` + `navigator.storage.persist()`. En iOS la app instalada en inicio NO caduca; en Safari sin instalar,
   ITP puede borrar los datos tras 7 días sin uso. Safari y la app instalada tienen almacenamientos separados.
5. Las imágenes de una misma persona/estilo deben ser coherentes (ver `project/IMAGES.md`). Nunca subas fotos reales
   de Anita ni imágenes de terceros con copyright a este repo público.
6. Verifica en un viewport de iPhone antes de publicar (Playwright: `devices['iPhone 13']`, claro y oscuro), sirviendo
   `docs/` con `python3 -m http.server`.

## Publicación

GitHub → Settings → Pages → *Deploy from a branch* → `main` / `/docs`.
URL esperada: `https://santiago-larrain.github.io/pt-homeworkouts/`.
