// Planes incluidos nuevos (v2): 5 planes de project/catalog_v2/NOTES.md §5, en la forma de DEFAULT_PLANS (plans.js).
// Para integrar: agregar PLANS2 al final de DEFAULT_PLANS (los ids son estables; los planes nuevos se agregan solos al estado local).
// Usan solo ids de MOVES (catalog.js) y MOVES2 (moves2.js). Sin `dose` = dosis por defecto del movimiento (p. ej. child-pose-lateral por fases).
// Nota: `gap` (opcional, en segundos) fija la pausa entre ejercicios de ese bloque (Movilidad: 5 s); el motor usa el menor entre `gap` y Ajustes → Descanso entre ejercicios.

const reps = (move, min, max = min, extra = {}) => ({ move, dose: { type: 'reps', min, max, ...extra } });
const time = (move, secs, extra = {}) => ({ move, dose: { type: 'time', secs, ...extra } });
const side = { perSide: true };
const LIM = { note: 'termina a 1–2 repeticiones del fallo · última ronda: al máximo' };

export const PLANS2 = [
  {
    id: 'cuerpo-completo-20',
    name: 'Casiopea',
    subtitle: 'Cuerpo completo 20 min',
    goal: 'Fuerza general sin implementos: piernas, empuje, core y glúteos en un circuito corto.',
    frequency: '3× por semana',
    builtin: true,
    starred: false,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Calentamiento', note: 'Sube el pulso y suelta articulaciones.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [time('march-in-place', 45), time('cat-cow', 45), time('shoulder-circles', 30), time('good-morning', 40)],
      },
      {
        id: 'B', name: 'Circuito', note: 'Sin pausa entre ejercicios. Si la flexión inclinada cuesta, cámbiala por la de rodillas.',
        kind: 'circuit', rounds: 3, rest: 45,
        items: [
          reps('bodyweight-squat', 12, 15),
          reps('incline-pushup', 8, 12),
          reps('reverse-lunge', 8, 10, side),
          reps('bird-dog', 8, 10, { alternating: true }),
          reps('glute-bridge', 12, 15),
        ],
      },
      {
        id: 'C', name: 'Core', note: 'Abdomen profundo, sin arquear la espalda.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [time('plank', 25), reps('dead-bug', 10, 12, { alternating: true })],
      },
      {
        id: 'D', name: 'Vuelta a la calma', note: 'Respira lento y suelta.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [{ move: 'child-pose-lateral' }, time('figure-4', 30, side), time('standing-quad-stretch', 30, side)],
      },
    ],
  },
  {
    id: 'gluteos-piernas-bandas',
    name: 'Pléyades',
    subtitle: 'Glúteos y piernas con bandas',
    goal: 'Glúteo medio y mayor y piernas con mini banda; activación, dos tri-sets y estiramiento.',
    frequency: '2-3× por semana',
    builtin: true,
    starred: false,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Activación', note: 'Despierta los glúteos antes de cargar.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [reps('glute-bridge', 12), reps('fire-hydrant', 10, 10, side), reps('clamshell', 12, 12, side)],
      },
      {
        id: 'B1', name: 'Tri-set A', note: 'Mini banda sobre las rodillas. Goblet con ~3 kg.',
        kind: 'circuit', rounds: 3, rest: 50,
        items: [reps('banded-bridge', 15), reps('goblet-squat', 10, 12), reps('monster-walk', 10, 10, { perSide: true, unit: 'pasos' })],
      },
      {
        id: 'B2', name: 'Tri-set B', note: 'Un lado a la vez, control en la bajada.',
        kind: 'circuit', rounds: 2, rest: 45,
        items: [reps('single-leg-bridge', 8, 10, side), reps('side-lying-leg-raise', 12, 12, side), reps('donkey-kick', 12, 12, side)],
      },
      {
        id: 'C', name: 'Estiramiento', note: 'Cadera, glúteo y muslo.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [time('kneeling-hip-flexor', 30, side), time('figure-4', 30, side), time('standing-quad-stretch', 30, side)],
      },
    ],
  },
  {
    id: 'tren-superior-mancuernas',
    name: 'Bellatrix',
    subtitle: 'Tren superior con mancuernas',
    goal: 'Espalda, pecho, hombros y brazos con mancuernas, con rangos cómodos para el hombro.',
    frequency: '2× por semana',
    builtin: true,
    starred: false,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Movilidad', note: 'Hombros y columna listos.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [time('shoulder-circles', 30), time('wall-angel', 40), time('cat-cow', 30)],
      },
      {
        id: 'B1', name: 'Tri-set A', note: 'Empuje, tirón y press sin pausa entre ejercicios.',
        kind: 'circuit', rounds: 3, rest: 60,
        items: [reps('floor-press', 10, 12), reps('bent-over-row', 10, 12), reps('db-shoulder-press', 8, 10)],
      },
      {
        id: 'B2', name: 'Brazos y hombro posterior', note: 'Peso ligero, técnica limpia.',
        kind: 'circuit', rounds: 2, rest: 45,
        items: [reps('biceps-curl', 12), reps('overhead-triceps-ext', 10, 12), reps('reverse-fly', 12), reps('lateral-raise', 10)],
      },
      {
        id: 'C', name: 'Estiramiento', note: 'Pecho, espalda y costados.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [time('doorway-pec', 30, side), { move: 'child-pose-lateral' }, time('standing-side-bend', 20, side)],
      },
    ],
  },
  {
    id: 'core-postura',
    name: 'Andrómeda',
    subtitle: 'Core y postura',
    goal: 'Abdomen profundo y espalda alta: estabilidad de core y activación postural con banda.',
    frequency: '3-4× por semana',
    builtin: true,
    starred: false,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Entrada', note: 'Columna móvil antes del core.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [time('cat-cow', 45), reps('thoracic-open-book', 8, 8, side), time('sphinx', 30)],
      },
      {
        id: 'B1', name: 'Circuito de core', note: 'Lento y controlado, la espalda baja pegada al suelo.',
        kind: 'circuit', rounds: 3, rest: 30,
        items: [
          reps('dead-bug', 10, 12, { alternating: true }),
          reps('bird-dog', 8, 10, { alternating: true }),
          reps('curl-up', 10, 12),
          time('side-plank-knee', 20, side),
          reps('toe-taps', 10, 10, { alternating: true }),
        ],
      },
      {
        id: 'B2', name: 'Postura', note: 'Escápulas atrás y abajo.',
        kind: 'circuit', rounds: 2, rest: 30,
        items: [reps('band-pull-apart', 12, 15), reps('face-pull', 12), reps('band-external-rotation', 10, 10, side)],
      },
      {
        id: 'C', name: 'Cierre', note: 'Pecho y espalda baja.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [time('doorway-pec', 30, side), { move: 'child-pose-lateral' }],
      },
    ],
  },
  {
    id: 'movilidad-10',
    name: 'Miranda',
    subtitle: 'Movilidad 10 min',
    goal: 'Soltar caderas, columna y hombros; para cualquier día, sin esfuerzo.',
    frequency: 'Cualquier día',
    builtin: true,
    quick: true,
    starred: false,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Secuencia', note: 'Sin prisa; respira lento y no fuerces el rango.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 5,
        items: [
          time('cat-cow', 45),
          reps('thoracic-open-book', 6, 6, side),
          time('sphinx', 30),
          { move: 'child-pose-lateral' },
          time('shoulder-circles', 30),
          time('wall-angel', 40),
          time('good-morning', 30),
          time('kneeling-hip-flexor', 30, side),
          time('figure-4', 30, side),
          time('hamstring-stretch-supine', 30, side),
          time('standing-side-bend', 20, side),
          time('seated-twist-chair', 20, side),
        ],
      },
    ],
  },

  // ── v1.16 · planes para Anita (project/PLANS_ANITA.md). Mancuernas de 3 kg, banda de brazos, mini banda, mat y silla; pecho amigable con el hombro.
  {
    id: 'andromeda',
    name: 'Polaris',
    subtitle: 'Glúteos, pecho y cintura · 3 rondas',
    goal: 'Todo el cuerpo con más volumen en glúteos, pecho y oblicuos. Rondas cortas, hombro protegido y mancuernas livianas: termina cada serie con 1–2 repeticiones en reserva.',
    frequency: '2× por semana',
    builtin: true,
    starred: true,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Calentamiento', note: 'Suelta columna y hombros y despierta los glúteos.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 5,
        items: [time('cat-cow', 40), time('shoulder-circles', 30), reps('glute-bridge', 12)],
      },
      {
        id: 'B1', name: 'Glúteos', note: 'Mancuerna de 3 kg sobre la cadera; sube con fuerza y baja lento.',
        kind: 'circuit', rounds: 3, rest: 45, gap: 5,
        items: [reps('hip-thrust', 12, 15), reps('b-stance-rdl', 10, 10, side), reps('clamshell', 15, 15, side)],
      },
      {
        id: 'B2', name: 'Pecho y postura', note: 'Rangos cómodos para el hombro; el remo equilibra el empuje.',
        kind: 'circuit', rounds: 3, rest: 45, gap: 5,
        items: [reps('floor-press', 12, 15), reps('incline-pushup', 8, 12), reps('band-row', 12, 15)],
      },
      {
        id: 'B3', name: 'Cintura', note: 'Controla el giro de la cadera; abdomen firme, sin arquear la espalda.',
        kind: 'circuit', rounds: 3, rest: 30, gap: 5,
        items: [reps('side-plank-hip-dip', 8, 10, side), reps('plank-hip-dip', 10, 14, { alternating: true }), reps('dead-bug', 10, 12, { alternating: true })],
      },
      {
        id: 'C', name: 'Cierre', note: 'Respira lento y suelta costados y espalda.',
        kind: 'sequence', rounds: 1, rest: 0,
        items: [{ move: 'child-pose-lateral' }],
      },
    ],
  },
  {
    id: 'via-lactea',
    name: 'Vía Láctea',
    subtitle: '4 ejercicios al límite · 4 rondas',
    goal: 'Pocas variantes y muchas repeticiones. Cada serie termina a 1–2 repeticiones del fallo; en la última ronda, da todo lo que puedas.',
    frequency: '1-2× por semana',
    builtin: true,
    starred: true,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Calentamiento', note: 'Breve: solo para entrar en calor.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 5,
        items: [time('cat-cow', 40), time('shoulder-circles', 30), time('good-morning', 30), reps('glute-bridge', 12)],
      },
      {
        id: 'B', name: 'Al límite', note: 'Termina a 1–2 repeticiones del fallo · última ronda: al máximo.',
        kind: 'circuit', rounds: 4, rest: 75, gap: 5,
        items: [
          reps('banded-bridge', 20, 25, LIM),
          reps('goblet-squat', 15, 20, LIM),
          reps('incline-pushup', 10, 15, LIM),
          reps('side-plank-hip-dip', 10, 15, { perSide: true, ...LIM }),
        ],
      },
    ],
  },
  // ── Lunas: planes rápidos (5–12 min). `quick: true` → en Inicio salen en «Archivado → Rápidos · lunas» mientras no estén destacados.
  {
    id: 'fobos', name: 'Mimas', subtitle: 'Movilidad exprés · 5 min',
    goal: 'Despierta columna, hombros y caderas en pocos minutos. Ideal al levantarte o entre reuniones.',
    frequency: 'Cuando quieras', builtin: true, quick: true, starred: false, mode: 'solo',
    sections: [{
      id: 'A', name: 'Secuencia exprés', note: 'Sin prisa; respira lento y no fuerces el rango.',
      kind: 'sequence', rounds: 1, rest: 0, gap: 3,
      items: [time('cat-cow', 40), reps('thoracic-open-book', 5, 5, side), time('shoulder-circles', 25), time('good-morning', 25), time('sphinx', 25), time('kneeling-hip-flexor', 25, side), time('standing-side-bend', 15, side)],
    }],
  },
  {
    id: 'deimos', name: 'Pandora', subtitle: 'Glúteos con mini banda · 8 min',
    goal: 'Activación y trabajo de glúteo medio y mayor con la mini banda, en dos vueltas cortas.',
    frequency: '2-3× por semana', builtin: true, quick: true, starred: false, mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Glúteos', note: 'Mini banda sobre las rodillas. Controla la bajada.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 3,
        items: [reps('banded-bridge', 15), reps('clamshell', 12, 12, side), reps('monster-walk', 10, 10, { perSide: true, unit: 'pasos' })],
      },
      { id: 'B', name: 'Estiramiento', note: 'Suelta glúteo y cadera.', kind: 'sequence', rounds: 1, rest: 0, gap: 3, items: [time('figure-4', 25, side)] },
    ],
  },
  {
    id: 'europa', name: 'Ariel', subtitle: 'Core · 8 min',
    goal: 'Abdomen profundo y estabilidad en un circuito corto, con la espalda baja siempre pegada al suelo.',
    frequency: '3× por semana', builtin: true, quick: true, starred: false, mode: 'solo',
    sections: [{
      id: 'A', name: 'Circuito de core', note: 'Lento y controlado; si cansa la espalda, para y respira.',
      kind: 'circuit', rounds: 3, rest: 30, gap: 3,
      items: [reps('dead-bug', 8, 10, { alternating: true }), reps('bird-dog', 8, 8, { alternating: true }), reps('curl-up', 10, 12), time('side-plank-knee', 20, side)],
    }],
  },
  {
    id: 'io', name: 'Bianca', subtitle: 'Tren superior con banda · 10 min',
    goal: 'Empuje, tirón y hombro posterior en rangos cómodos para el hombro.',
    frequency: '2× por semana', builtin: true, quick: true, starred: false, mode: 'solo',
    sections: [
      { id: 'A', name: 'Hombros listos', note: 'Movilidad suave antes de cargar.', kind: 'sequence', rounds: 1, rest: 0, gap: 3, items: [time('shoulder-circles', 25), time('wall-angel', 30)] },
      {
        id: 'B', name: 'Circuito', note: 'Peso ligero y técnica limpia; el tirón equilibra el empuje.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 3,
        items: [reps('floor-press', 10, 12), reps('band-row', 12, 12), reps('reverse-fly', 10, 12), reps('band-pull-apart', 12, 15), reps('biceps-curl', 12, 12)],
      },
      { id: 'C', name: 'Cierre', note: 'Abre el pecho.', kind: 'sequence', rounds: 1, rest: 0, gap: 3, items: [time('doorway-pec', 25, side)] },
    ],
  },
  {
    id: 'titan', name: 'Calisto', subtitle: 'Cuerpo completo sin implementos · 12 min',
    goal: 'Piernas, empuje, core y cardio suave en tres vueltas, solo con tu peso corporal.',
    frequency: '2-3× por semana', builtin: true, quick: true, starred: false, mode: 'solo',
    sections: [
      { id: 'A', name: 'Entrada en calor', note: 'Sube el pulso poco a poco.', kind: 'sequence', rounds: 1, rest: 0, gap: 3, items: [time('march-in-place', 40), time('good-morning', 25)] },
      {
        id: 'B', name: 'Circuito', note: 'Sin pausa entre ejercicios. Si la flexión cuesta, hazla con las rodillas.',
        kind: 'circuit', rounds: 3, rest: 30, gap: 3,
        items: [reps('bodyweight-squat', 12, 15), reps('knee-pushup', 8, 10), reps('reverse-lunge', 8, 8, side), reps('glute-bridge', 12, 15)],
      },
    ],
  },
];
