# Hábito de alimentación «1 % mejor» (v1.28)

**Idea**: igual que el resto de la app, un solo foco a la vez. Un hábito pequeño de alimentación,
se marca «Hoy lo hice» cada día y, cuando se vuelve automático (10 de los últimos 14 días),
la app ofrece sumar el siguiente. Nada de contar calorías ni dietas: cambios del 1 % que se acumulan.

- Datos: `docs/data/habits.js` (`HABITS`: emoji, título, una oración `why`, tres ideas `how`, fuente `src`).
- Lógica pura: `docs/js/habits.js` (`habitOf`, `toggleToday`, `mastery`, `moveTo`, `habitXP`, `proteinG`).
- Estado por perfil: `profile.habit = { cur, since, log: { 'AAAA-MM-DD': idHábito }, done: [{ id, date, mastered }] }`.
- UI: tarjeta en Inicio bajo «Te toca hoy» (emoji, «1 % mejor · hábito N de 12», título, la oración, 7 puntos y «Hoy lo hice»);
  hoja con cómo hacerlo fácil, avance de 14 días, «Sumar el siguiente» y el camino completo (se puede elegir otro).
  Se apaga en Ajustes → Alimentación (`settings.foodTips`).
- XP: +5 por día marcado, +40 cuando un hábito se vuelve tuyo (se suman en `ledgerOf`, fuera de `xpLedger`).

## Orden y evidencia (para mujer adulta que entrena fuerza, objetivo bajar grasa y ganar músculo)
| # | Hábito | Por qué | Fuente |
|---|---|---|---|
| 1 | 💧 Agua antes de cada comida | 500 ml antes de comer: ~2 kg más de pérdida en 12 semanas | Dennis et al., Obesity 2010 |
| 2 | 🍳 Proteína en el desayuno | Menos hambre y picoteo por la tarde | Leidy et al., Am J Clin Nutr 2013 |
| 3 | 🥗 Medio plato de verduras | Baja la densidad energética sin comer menos volumen | Rolls et al., J Am Diet Assoc 2004 |
| 4 | 🍗 Proteína en cada comida | ~1,6 g/kg/día maximiza la ganancia de masa magra con fuerza | Morton et al., Br J Sports Med 2018 |
| 5 | 🫖 Bebidas sin azúcar | Las calorías líquidas no se compensan con menos comida | Malik et al., Am J Clin Nutr 2013 |
| 6 | 🥜 Colación preparada | Planificar evita llegar con hambre extrema | Guías alimentarias para Chile |
| 7 | 🍓 Fruta de postre | Dulce con fibra y menos energía | Guías alimentarias para Chile |
| 8 | 🐢 Comer sin pantalla | Comer distraída aumenta lo que se come | Robinson et al., Am J Clin Nutr 2013 |
| 9 | 🫘 Legumbres 2×/semana | Proteína + fibra; pequeña baja de peso en meta-análisis | Kim et al., Am J Clin Nutr 2016 |
| 10 | 😴 Dormir 7–8 h | Con 5,5 h, al hacer dieta se pierde más masa magra y menos grasa | Nedeltcheva et al., Ann Intern Med 2010 |
| 11 | 🍲 Menos ultraprocesados | +~500 kcal/día sin notarlo con dieta ultraprocesada | Hall et al., Cell Metab 2019 |
| 12 | 🍽️ Plato equilibrado | Regla visual que integra todo lo anterior | Guías alimentarias para Chile |

Formación de hábitos: la mediana para que algo sea automático son ~66 días (Lally et al., Eur J Soc Psychol 2010);
10 de 14 días es la señal para *sumar* el siguiente, no para dejar el anterior.
Son consejos generales; la hoja lo dice y sugiere un nutricionista ante condiciones de salud.
