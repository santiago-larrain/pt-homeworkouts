# Pendientes e ideas

## Hecho en v1.1
- Ajustes de tiempo aplicados en vivo (también durante una sesión, botón ⚙︎) y "Descanso entre rondas" global.
- Protección de datos: `storage.persist()`, avisos de Safari vs app instalada y recordatorio de respaldo.
- Borde de respiración (azul/rojo), fotogramas intermedios, planes en pareja (dúo), soporte de modelo masculino.
- 4 movimientos redibujados con la paleta del personaje (`project/renderer`).

## Hecho en v1.2
- Modelo animado único para los 17 ejercicios (interpolación en vivo), versión mujer y hombre, mejor volumen y sombreado.
  (Reemplazado en v1.3 por fotogramas; las "skins" de los prompts v4 ya no son necesarias.)

## Hecho en v1.3
- Animaciones por fotogramas generadas con Wonder (mismo personaje en todos los ejercicios, mujer y hombre, con músculos
  en foco/apoyo), biomecánica revisada fotograma a fotograma; reemplazan al modelo vectorial (que queda de respaldo).
  Incluye los 4 que antes eran vectoriales (dead bug con brazo y pierna opuestos, rotación externa, pectoral en marco,
  postura del niño lateral) y vistas nuevas (monster walk de espalda, rotación externa en 3/4, postura del niño desde arriba).
- Herramientas: `project/tools/strip_frames.py` y `build_anim.py`; prompts en `project/prompts/PROMPTS_v5_wonder_strips.md`.

## Hecho en v1.7 (rama v2)
- Catálogo de 71 movimientos (17 + 54) con filtros por grupo, músculo específico, implemento y nivel; búsqueda con alias de músculos; nota de preparación (`setup`).
- 5 planes nuevos incluidos (los usuarios existentes los reciben solos); `gap` por bloque para la pausa entre ejercicios (Movilidad 10: 5 s).
- Mapa muscular: «Qué trabaja» en plan y movimiento, semanal/mensual en Historial, de la sesión en su detalle y «Hoy trabajaste» en el cierre (si cabe); rampa oscura corregida (más carga = más intenso).
- Flechas de movimiento verificadas en el reproductor real; service worker más liviano (núcleo + miniaturas al instalar; fotogramas de tus planes por mensaje; el resto al verlos).

## Hecho en v1.8 (rama v2)
- Recordatorios por perfil (días, hora, on/off): archivo `.ics` para Calendario (sin Atajo) y, con el Atajo «Entrena» instalado, creación/edición/apagado desde la app.
- Conexión con Apple Salud vía Atajo: importar peso y estatura (`?health=`) y guardar entrenamientos completados. Guía en `project/SHORTCUT.md`.

## Hecho en v1.16 (rama v2)
- Planes Andrómeda (≈ 34 min) y Vía Láctea (≈ 24 min) para Anita; todos los planes incluidos con nombres espaciales; ★ por plan, rotación en Inicio y «Archivo».
- Registrar actividad (bici, caminata, correr, natación, yoga, otra) con kcal por MET; cuenta para la meta semanal, calendario e historial.
- Ajuste al terminar: una sugerencia (alternativa más fácil / quitar, o progresión) aplicable con un toque.
- Pendiente: verificar en línea los MET de natación/yoga/«otra» (ver `RESEARCH_CALORIES.md`); ajuste al terminar en planes en pareja; reps reales por ejercicio en lugar del supuesto «terminó el máximo».

## Pendiente inmediato
- [x] Los 14 multiarticulares de v1.27 ya tienen animación (v1.36), compuesta con piezas de los fotogramas existentes (`project/tools/compose_anim.py`).
- [ ] **Con Wonder** (`generate_image` pide un plan de pago activo): ilustraciones propias de los alimentos y desafíos (hoy son emoji) y, opcional, tiras propias de los 14 compuestos (`project/catalog_v2/gen`).
- [ ] Construir y firmar el Atajo «Entrena» en un iPhone (`project/SHORTCUT.md`), compartirlo por iCloud y pegar el enlace en `docs/js/health.js` (`installURL`).
- [ ] Probar en el iPhone: el retorno `?health=` abre Safari (no la app instalada); «Pegar datos del atajo» es el camino fiable.
- [ ] Revisar en el iPhone la fluidez de los fundidos y la velocidad (Ajustes → Velocidad de la animación).
- [ ] Detalle menor: en el gato-camello del hombre queda un contorno muy tenue de la calceta vecina junto a las manos.
- [ ] Probar en el iPhone de Anita: sonido con el interruptor de silencio, voz guía en español, Wake Lock y "Agregar a inicio".

## Ideas futuras
- Más movimientos en el catálogo (con imágenes del mismo estilo) y más planes incluidos.
- Movimientos personalizados creados por la usuaria (nombre, foto opcional, dosis).
- Registro de peso o banda por ejercicio y gráfico de progreso.
- Modo "solo un bloque" en la pantalla de inicio y plan de calentamiento rápido.
- Sincronización opcional entre dispositivos (hoy solo exportar/importar JSON).
