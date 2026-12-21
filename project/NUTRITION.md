# Desafíos de alimentación (v1.29)

**Idea**: igual que los ejercicios de un plan, metas pequeñas y concretas, **una a la vez y en orden**.
Se cumple una antes de pasar a la siguiente («Come un kiwi», «Un vaso de agua al despertar 3 días», «Prepara la Vinagreta de la Casa»…).
Se puede **saltar**: el desafío vuelve al final de la fila y no da XP. Nada de contar calorías ni dietas.
Reemplaza al hábito «1 % mejor» de v1.28 (su XP y sus días se conservan: ver más abajo).

- Datos: `docs/data/food.js`
  - `ZONES` (13 zonas del cuerpo con emoji y coordenadas sobre la vista de frente del mapa muscular: x −100..100, y 0..420),
  - `FOODS` (alimentos con `b: {zona: qué hace}` en frases cortas y prudentes),
  - `CHALLENGES` (61, en orden: `id, e, title, why, target, foods[], how[3]`, `t:'recipe'` + `recipe`/`pair`/`guide` para recetas),
  - `RECIPE_NAMES` (solo el nombre de las recetas que usan los desafíos: el contenido está en el recetario privado).
- Lógica pura: `docs/js/food.js` (`foodOf`, `tick`, `undo`, `skip`, `restart`, `pathOf`, `benefitsOf`, `foodXP`, `foodEvents`, `foodStats`, `proteinG`).
- Estado por perfil (se crea al primer uso, sin migración):
  `profile.food = { queue, prog: {id: [días]}, done: [{id, date, round}], skips: {id: n}, last: {id, date}, round, noGluten }`.
  El actual es `queue[0]`; un toque por día suma un día; al llegar a `target` se cumple, pasa al siguiente y se puede «Deshacer» ese mismo día.
- UI
  - **Inicio**: tarjeta bajo los círculos de la semana (emoji, «Desafío N de 61», título, la oración, puntos si son varios días y un botón ✓ redondo).
  - **Hoja** (pila de vistas con «Atrás»): el desafío, «Saltar por ahora», la receta y su aderezo, «Cómo hacerlo»,
    **«Qué hace en tu cuerpo»** (el cuerpo de frente con un pin por zona; tocar un pin resalta su explicación), «El camino» y el recetario.
  - **Adelantar desafíos (v1.30)**: tocar uno del camino muestra su detalle con «Hecho» (+XP); al cumplirlo sale de la fila sin mover a los demás.
  - **Movimientos → Recetas (v1.30)**: el recetario completo como página, un bloque por libro, con búsqueda y filtro sin gluten.
  - **Historial → Actividad**: tarjeta «Alimentación» (desafíos, días marcados, recetas, XP y la lista de cumplidos).
  - **Ajustes → Alimentación**: mostrar en Inicio (`settings.foodTips`), «Sin gluten» por perfil, importar / eliminar el recetario.
- XP (`ledgerOf` y la tendencia de XP): +5 por día marcado, +30 por desafío cumplido, +50 si es una receta.
  El hábito de v1.28 (`profile.habit`) sigue sumando +5 por día y +40 por hábito hecho tuyo, y sus días cuentan para los logros.
- Logros (`progress.js`, con `statsOf(…, extra = foodStats(perfil))`): Primer bocado, 7 y 30 días, 5/10/25 desafíos,
  primera receta, 5 recetas y «Todo el camino». Al deshacer, se retiran los de hoy que ya no se cumplen.

## Sin gluten
Anita come de todo, pero el gluten le da dolor de guata y estreñimiento. Todos los desafíos son sin gluten por diseño
(avena solo certificada, carbohidratos: arroz, papa, quinoa, camote). «Sin gluten» (por perfil; activado por defecto si el
perfil se llama Anita) filtra el recetario a las recetas marcadas SG. La hoja recuerda descartar celiaquía con el médico
**antes** de dejar el gluten del todo (el examen requiere estar comiéndolo).
Para el estreñimiento: kiwi (2 al día: Chey et al., Am J Gastroenterol 2021), chía/linaza, legumbres, agua y verduras aparecen temprano.

## Recetario privado (no está en este repo)
Los dos libros que compartió Anita («50 Deliciosas Ensaladas en Frasco» y «35 Aderezos Caseros») tienen derechos de autor,
así que **nunca** se suben a este repositorio público (regla 5 de CLAUDE.md; `.gitignore` bloquea `recetario*.json`).
- Se extrajeron al pie de la letra (texto + foto de cada receta, guías y aviso legal) a un archivo JSON
  (`format: 'ptw-recetario'`, `books[]`, `recipes[]` con `id` e01–e60 / a01–a35, `section`, `name`, `tags`, `nutrition`, `meta`,
  `ingHead`, `ingredients[]`, `howHead`, `how`, `note?`, `img` data-URI webp). ~6,6 MB.
- Se envía al teléfono y se importa una vez (Ajustes → Alimentación → Importar recetario, o desde la hoja del desafío).
  Vive solo en IndexedDB de ese dispositivo (`docs/js/recipes.js`); el estado guarda solo un resumen (`settings.recipePack`).
- Los desafíos de receta funcionan sin el archivo (muestran el nombre y piden importarlo para ver la receta).

## Orden (resumen)
Fáciles primero (kiwi, agua, huevos, frutillas de temporada, palta, yogur griego), luego proteína y fibra, y una receta
cada 3–4 desafíos (Ranch de Yogur Griego, César con Pollo, Vinagreta de la Casa, Niçoise de Atún…), terminando con
meal prep, plato equilibrado 5 días, almuerzo casero y «una semana de frascos».

## Fuentes
Guías Alimentarias para Chile (MINSAL); Harvard T.H. Chan «Healthy Eating Plate»; ISSN Position Stand: protein and exercise (2017,
1,6 g/kg); Morton et al., Br J Sports Med 2018; Chey et al., Am J Gastroenterol 2021 (kiwi); EFSA (agua, 2010);
Leidy et al. 2013 (proteína al desayuno); Hall et al., Cell Metab 2019 (ultraprocesados); Robinson et al. 2013 (comer sin pantalla).
Son metas generales; la hoja sugiere un nutricionista ante condiciones de salud.
