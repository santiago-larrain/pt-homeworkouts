# Efecto del entrenamiento (v1.18)

Dos puntajes de 0,0 a 5,0 por sesión, inspirados en el «Training Effect» de los relojes deportivos (Firstbeat/Garmin), pero
calculados **sin pulso**, solo con datos del ejercicio. Código: `docs/js/effect.js` (funciones puras). Es una escala **relativa y
orientativa**: sirve para comparar tus sesiones entre sí, no es una medida fisiológica.

## Qué mide cada barra
- **Fuerza (anaeróbico)**: trabajo de resistencia.
  `X = Σ (segundos de trabajo × peso_fuerza(MET, grupo)) / 60 × densidad × (1 + 0,2 × cercanía al fallo) × factor_esfuerzo`
  - `peso_fuerza = clamp((MET − 2) / 2,5, 0, 1)`; movilidad y elongación pesan 0; cardio pesa 0,6.
  - `densidad = trabajo / (trabajo + descanso)` (mínimo 0,3).
  - `cercanía al fallo` (0–1): promedio por serie de `(máx − reps reales) / (máx − mín + 2)`, acotado. Usa las repeticiones reales anotadas con la tira ±1/±2; sin datos vale 0.
  - `puntaje = 5 × (1 − e^(−X / 10))`.
- **Cardio (aeróbico)**: trabajo continuo de intensidad moderada o más.
  `A = Σ (segundos × peso_aeróbico(MET, grupo)) / 60 × densidad × factor_esfuerzo`
  - `peso_aeróbico = clamp((MET − 2) / 5, 0, 1,3)` (7 MET = peso 1, el umbral vigoroso del ACSM); grupo cardio ×1,25, movilidad/elongación ×0,2.
  - `puntaje = 5 × (1 − e^(−A / 24))`.
- **Esfuerzo percibido** (opcional, 1–5): multiplica ambos por `1 + 0,075 × (e − 3)` → ±15 %. Si es ≥ 4, ese día no se propone subir repeticiones.
- **Actividades** (bici, caminata…): `MET` de `calories.js` (por intensidad o velocidad). Cardio con `peso_aeróbico × minutos`; fuerza casi nula (`ACT_STR`: bici 0,04, caminata 0,02, correr 0,05, natación 0,08, yoga 0,1, otra 0,05 × multiplicador de intensidad 0,7/1/1,3).
- **Resumen semanal** (Historial → Actividad): la sesión más exigente cuenta completa y las demás suman un 15 % de su valor, máx. 5,0.

## Etiquetas
0–0,9 Sin efecto · 1–1,9 Recuperación · 2–2,9 Mantiene · 3–3,9 Mejora · 4–4,9 Mejora mucho · 5 Exigente (redondeo a 1 decimal; 5,0 solo se alcanza con sesiones muy largas y duras).

## Calibración (valores de referencia, repeticiones al objetivo, sin esfuerzo anotado, 3 s por repetición)
| Sesión | Fuerza | Cardio |
|---|---|---|
| Andrómeda (36 min) | 3,3 Mejora | 1,0 Recuperación |
| Vía Láctea (27 min) | 3,3 Mejora | 1,0 Recuperación |
| Orión (41 min) | 2,9 Mantiene | 0,8 |
| Cuerpo completo 20 | 2,2 | 0,6 |
| Movilidad 10 | 0,1 | 0,0 |
| Bici 45 min suave / moderada / intensa | 0,6 / 0,8 / 1,0 | 2,6 / 4,2 / 4,5 |
| Caminata 45 min moderada | 0,4 | 2,9 |
| Correr 30 min moderada | 0,7 | 3,6 |

Las constantes (`STR_X0 = 10`, `AER_X0 = 24`, pesos, +20 % por fallo, ±15 % por esfuerzo, 15 % semanal) son **heurísticas propias**
elegidas para que estos casos queden en rangos razonables; no están ajustadas con datos medidos.

## Límites honestos
- Sin frecuencia cardíaca: el MET del catálogo es un promedio por movimiento, no la respuesta real de la persona.
- Las repeticiones reales son lo que ella anota (opcional); sin anotar se asume el objetivo.
- «Cerca del fallo» es una aproximación (menos repeticiones que el objetivo), no una medición de fatiga.
- Las sesiones antiguas sin `effect` se recalculan al mostrarlas con `moveSecs` y tiempo total (sin repeticiones ni esfuerzo).
- Sesiones en pareja: se calcula para la persona activa.

## Referencias (no verificadas desde el entorno de desarrollo)
- Firstbeat Technologies, *Training Effect* (white paper) y la escala 0–5 de Garmin: etiquetas y rangos. **No verificado**, de memoria.
- ACSM, *Guidelines for Exercise Testing and Prescription* (intensidad moderada 3–5,9 MET, vigorosa ≥ 6 MET). **De memoria.**
- Ainsworth et al., Compendio de Actividad Física 2011 (MET): ver `RESEARCH_CALORIES.md`.
- Ratamess et al., ACSM Position Stand 2009 (progresión en entrenamiento de fuerza, repeticiones cercanas al fallo). **De memoria.**

## Datos que se guardan (entrada del historial, sin cambiar `state.version`: campos opcionales)
`effect: {str, aer}`, `effort: 1..5`, `reps: {perfil: {movimiento: [reps por ronda y lado]}}`, `photo: true` (la imagen vive solo en IndexedDB `ptw.photos`, no en el respaldo JSON).
