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
