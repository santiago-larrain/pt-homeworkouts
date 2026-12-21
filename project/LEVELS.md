# Niveles, XP, retos y equipo (v1.27)

Todo se calcula **desde el historial** (`docs/js/levels.js`, funciones puras): editar o borrar una sesión
recalcula el nivel, nunca queda «roto». No se guarda XP en el estado.

## XP por entrada (`XP_RULES`)
| Qué | XP |
|---|---|
| Sesión completa | 40 + 3 por minuto (máx. 50 min) |
| Sesión parcial | 15 + 3 por minuto |
| Anotar el esfuerzo (caritas) | +5 |
| Probar la novedad de la rotación | +10 |
| Primera sesión de la semana | +20 |
| Cumplir la meta semanal (la sesión que la completa) | +30 |
| Reto semanal cumplido | +60 |
| Actividad (bici, caminata…) | 1,5 / 2 / 2,5 por minuto según intensidad (máx. 90 min) |

**La racha multiplica**: cada semana seguida con ejercicio antes de esa entrada suma +5 % (máx. +50 %, 10 semanas).

## Niveles (18, nombres del cielo)
Umbral del nivel n: `round(250·(n−1)^1.55 / 10)·10` → 0, 250, 730, 1370, 2140, 3030… 20 190 (Infinito).
Con 2 sesiones de ~40 min por semana más una salida en bici (~350 XP/semana con racha) se sube aprox.
un nivel cada 2–3 semanas al principio y cada 5–6 al final.

## Reto semanal
Uno por semana, elegido con una semilla de la fecha (`challengeFor`): meta semanal, 100 minutos, probar 2 novedades,
fuerza + actividad, una sesión «dura», 3 días distintos, 500 kcal.

## Equipo recomendado por nivel (`GEAR`)
Mancuernas 5 kg (nv 3) · mini bandas de varias resistencias (5) · kettlebell 8 kg (6) · mancuernas 8 kg (8) ·
banda fuerte (10) · kettlebell 12 kg (12) · mancuernas ajustables (14). «Ya lo tengo» → `profile.gear[id]`.
La rotación solo propone movimientos con implementos de casa o marcados como propios.
