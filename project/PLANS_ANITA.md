# Planes de Anita: recomposición y "al límite" (v1.16)

Pedido (dic 2026): dos planes nuevos para Anita (1,73 m, 65 kg, poco músculo y más grasa de la que quisiera; hombro aún
sensible): uno para fortalecer pecho, glúteos y cintura, y otro de pocas variantes y muchas repeticiones. Entrena 2 días de
fuerza + 1 día de bicicleta. Tiene mancuernas de 3 kg, banda larga de brazos y mini banda. Rondas cortas para no aburrirse.

## Lo que dice la evidencia (y cómo lo usamos)
- **No se quema grasa de una zona elegida**: trabajar el abdomen no quita más grasa del abdomen que otro ejercicio; cambia la
  composición total. Un ECA pequeño de 2023 en hombres sugiere un efecto local, pero es discutido.
  [ECA 2023](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10680576/) · [Resumen](https://en.wikipedia.org/wiki/Spot_reduction) ·
  [U. de Sídney](https://sydney.edu.au/news-opinion/news/2023/11/07/spot-reduction--why-targeting-weight-loss-to-a-specific-area-is-.html)
  → El plan trabaja todo el cuerpo y pone más volumen en glúteos, pecho y oblicuos; el texto nunca promete "quemar" una zona.
- **Las mamas no tienen músculo**: no se tensan con ejercicio, pero un pectoral más fuerte y una espalda alta que sostiene la
  postura mejoran el aspecto del pecho (efecto modesto). [Healthline](https://www.healthline.com/health/saggy-breasts) ·
  [LiveStrong](https://livestrong.com/article/106238-exercises-tone-saggy-breasts)
  → Pecho amigable con el hombro (floor press, flexión inclinada) + remo/face-pull para la postura.
- **Glúteos**: hip thrust y puentes tienen la mayor activación; sentadilla y hip thrust dan hipertrofia similar.
  [Contreras 2015](https://pubmed.ncbi.nlm.nih.gov/26214739/) · [Plotkin 2022](https://pubmed.ncbi.nlm.nih.gov/35586943/)
- **Dosis**: cada grupo ≥ 2 veces por semana; ~10+ series duras por músculo a la semana.
  [ACSM 2026](https://acsm.org/wp-content/uploads/2026/03/Pronouncement-ppt-deck_resistance-training-ps.pdf) ·
  [ACSM 2009](https://pubmed.ncbi.nlm.nih.gov/19204579/)
- **Cargas livianas con muchas repeticiones** dan hipertrofia similar si las series terminan cerca del fallo (clave con
  mancuernas de 3 kg). [Schoenfeld 2017](https://pubmed.ncbi.nlm.nih.gov/28834797/) ·
  [Lasevicius 2022](https://pubmed.ncbi.nlm.nih.gov/31895290/)
- **Proteína**: ~1,6 g/kg/día maximiza la ganancia de masa magra con entrenamiento (~105 g/día para ella).
  [Morton 2018](https://pubmed.ncbi.nlm.nih.gov/28698222/) (solo como dato informativo; la app no da dietas).
- Tono de la app: neutro y positivo; nombres de planes "espaciales" para no poner etiquetas sobre el cuerpo.

## Nombres (todos los planes) y estrellas
> v1.20: la inicial indica el foco: **A** abdomen, **B** brazos, **P** piernas/glúteos, **C** cuerpo completo, **M** movilidad
> (idea de Anita). Orión y Vía Láctea se mantienen. Andrómeda ↔ Polaris se intercambian; Lyra → Bellatrix; lunas: Fobos → Mimas,
> Luna → Miranda, Deimos → Pandora, Europa → Ariel, Ío → Bianca, Titán → Calisto. Los ids no cambian (`andromeda` = plan Polaris).

| id (no cambia) | Nombre nuevo | Subtítulo | ★ por defecto |
|---|---|---|---|
| `dynamic-reset-3x3` | Orión | Dynamic Reset 3×3 · postura y hombro | ★ |
| `andromeda` (nuevo) | Andrómeda | Glúteos, pecho y cintura · 3 rondas | ★ |
| `via-lactea` (nuevo) | Vía Láctea | 4 ejercicios al límite · 4 rondas | ★ |
| `cuerpo-completo-20` | Casiopea | Cuerpo completo 20 min | |
| `gluteos-piernas-bandas` | Pléyades | Glúteos y piernas con bandas | |
| `tren-superior-mancuernas` | Lyra | Tren superior con mancuernas | |
| `core-postura` | Polaris | Core y postura | |
| `movilidad-10` | Luna | Movilidad 10 min | |

Migración: renombrar las copias guardadas solo si la usuaria no cambió el nombre. Planes sin estrella van al "Archivo".

## Andrómeda (≈ 35 min, hombro protegido; mancuernas 3 kg, banda, mini banda, mat, silla)
- Calentamiento (secuencia, 1 ronda): gato-camello 40 s · círculos de hombros 30 s · puente de glúteos 12.
- Glúteos (circuito, 3 rondas, 45 s): hip thrust en silla con mancuerna 12–15 · peso muerto B-stance 10/lado · clamshell con mini banda 15/lado.
- Pecho y postura (circuito, 3 rondas, 45 s): floor press 12–15 · flexión inclinada en silla 8–12 · remo con banda 12–15.
- Cintura (circuito, 3 rondas, 30 s): hip dips lateral 8–10/lado · hip dips frontal 10–14 · dead bug 10–12.
- Cierre (1 ronda): postura del niño lateral.

## Vía Láctea (≈ 25 min; 4 ejercicios × 4 rondas, 60–75 s entre rondas)
Puente con mini banda 20–25 · sentadilla goblet 15–20 · flexión inclinada 10–15 · hip dips lateral 10–15/lado.
Cada serie termina a 1–2 repeticiones del fallo; última ronda al máximo. Calentamiento breve de 1 ronda.

## Funciones nuevas
1. **Estrellas y rotación**: ★ en cada plan; Inicio muestra en grande el siguiente plan destacado tras el último hecho
   (A → B → C → A); los demás destacados debajo; "Archivo" plegado con el resto.
2. **Registrar actividad** (bicicleta, caminata, correr, natación, yoga, otro): fecha, duración, distancia opcional,
   intensidad; kcal por MET (bicicleta según velocidad, Compendio); cuenta para la meta semanal, el calendario y el historial.
3. **Ajuste al terminar (1–2 toques)**: si un ejercicio se saltó o tomó mucho más de lo esperado → proponer alternativa
   más fácil / quitar / dejar. Si todo fue normal → sugerencia de progresión (+reps o subir peso). Una sola sugerencia por sesión.
4. **Hip thrust** (nuevo movimiento con animación mujer/hombre).

## v1.27: más sudor, más músculo y rotación (diciembre 2026)

**Lo pedido**: que no se aburra; terminar cansada y sudada en ≤ 45–50 min (le gustó Force Performance, tipo crossfit);
prioridad perder grasa y ganar músculo (no «verse musculosa»); el hombro está recuperado (3 años): press sobre la cabeza permitido;
saltos sí; calentamientos de ≤ 2 min; la escalera de hip thrust del reel; circuitos multiarticulares dentro de los planes existentes
(no planes nuevos que queden abandonados).

**Evidencia usada**
- Entrenamiento en circuito de fuerza: −4,3 % masa grasa y +1,9 % masa muscular frente a control (meta-análisis, PubMed 33924785).
- Fuerza + cardio en la misma semana (entrenamiento concurrente) no frena la hipertrofia en principiantes (revisión PMC12107660).
- Fuerza en adultos sanos y en mujeres: PubMed 34536199, 37388207.
- **Escalera 3-4-5-6-7 de hip thrust** («estudio belga de 12 semanas» del reel): no lo encontramos publicado. Lo más cercano: las series en
  *cluster* (pausas cortas dentro de la serie) dan hipertrofia similar a las series tradicionales (EJAP 2025). La incluimos en Polaris
  por variedad y porque permite más peso con buena técnica; no por ser superior.

**Cambios en los planes** (solo movimientos con fotogramas; duración estimada)
- Orión 41 min: activación de 2 min, bloque F «Final que quema» (thruster, escalador rápido, patinador) y descompresión más corta.
- Casiopea 30 min (★ nueva estrella): multiarticular 4 rondas (thruster, zancada con mancuernas, remo, hip thrust, escalador) + final + core.
- Pléyades 29 min: «los 5 básicos» del reel (sentadilla a paralelo, zancada, peso muerto, hip thrust, gemelos) 3 × 10 + mini banda.
- Polaris 38 min: escalera de hip thrust 3→7 (15 s, 2 rondas, 2,5 min entre rondas) + piernas/espalda + pecho/cintura + final.
- Bellatrix y Andrómeda: + final que quema. Vía Láctea: thruster, puente con banda, flexión inclinada y plancha lateral al límite.
- Estrellas por defecto: Orión, Polaris, Casiopea, Vía Láctea.

**Rotación dinámica**: cada sesión de un plan propone UN cambio (patrón compatible, mismo foco, nunca más fácil ni sin carga si el original
la tiene). Al terminar: «¿Te quedas con X?». Ver `docs/js/rotation.js`.

**Gamificación**: niveles con nombres del cielo, XP con multiplicador de racha, reto semanal, equipo recomendado por nivel
(«la app le va exigiendo mejores herramientas») y 35 logros con los bloqueados visibles. Ver `project/LEVELS.md`.

**Pendiente**: 14 movimientos multiarticulares nuevos (peso muerto rumano, zancada + curl, puente + press, swing, burpee, step-up,
salto con sentadilla, leñador…) ya están en el catálogo pero ocultos hasta generar sus tiras en Wonder (la cuenta pidió renovar el plan).
Al tener fotogramas, la rotación los empieza a proponer sola.
