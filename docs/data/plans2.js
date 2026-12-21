// v1.27: calentamientos de 2 min, finales que queman, multiarticulares (Casiopea), los 5 básicos de piernas (Pléyades) y
// hip thrust en escalera (Polaris). Ver project/PLANS_ANITA.md.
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
    subtitle: 'Cuerpo completo multiarticular · 4 rondas',
    goal: 'Ejercicios que mueven varios grupos musculares a la vez (los que más energía gastan): sentadilla con press, zancada, remo y puente, con un final de cardio. Para transpirar y ganar músculo en menos de 40 minutos.',
    frequency: '2× por semana',
    builtin: true,
    starred: true,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Calentamiento', note: '2 minutos: sube el pulso y suelta articulaciones.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('march-in-place', 30), time('shoulder-circles', 25), time('bodyweight-squat', 30), time('good-morning', 25)],
      },
      {
        id: 'B', name: 'Multiarticular', note: 'Cada ejercicio mueve piernas y brazos o tronco a la vez. Sin pausa entre ejercicios; elige un peso que cueste en las últimas repeticiones.',
        kind: 'circuit', rounds: 4, rest: 45, gap: 5,
        items: [
          reps('db-thruster', 10, 12),
          reps('reverse-lunge', 8, 10, { perSide: true, note: 'con una mancuerna en cada mano' }),
          reps('bent-over-row', 10, 12),
          reps('hip-thrust', 12, 15),
          time('mountain-climber-slow', 30, { note: 'ritmo rápido, cadera estable' }),
        ],
      },
      {
        id: 'F', name: 'Final que quema', note: 'Dos vueltas a todo lo que des.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 5,
        items: [time('low-impact-skater', 30), time('bodyweight-squat', 30, { note: 'rápido, hasta paralela' })],
      },
      {
        id: 'C', name: 'Core', note: 'Abdomen firme, sin arquear la espalda.',
        kind: 'circuit', rounds: 2, rest: 20, gap: 5,
        items: [time('plank', 30), reps('dead-bug', 10, 12, { alternating: true })],
      },
      {
        id: 'D', name: 'Vuelta a la calma', note: 'Respira lento y suelta.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('figure-4', 25, side), time('standing-quad-stretch', 25, side)],
      },
    ],
  },
  {
    id: 'gluteos-piernas-bandas',
    name: 'Pléyades',
    subtitle: 'Piernas y glúteos · los 5 básicos + bandas',
    goal: 'Los cinco básicos que más cambian las piernas: sentadilla hasta paralela, zancada, peso muerto, hip thrust y gemelos; 3 series con un peso que cueste. Después, glúteo medio con mini banda.',
    frequency: '2× por semana',
    builtin: true,
    starred: false,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Activación', note: '2 minutos: despierta los glúteos antes de cargar.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('march-in-place', 25), time('glute-bridge', 30), time('clamshell', 20, side), time('good-morning', 20)],
      },
      {
        id: 'B', name: 'Los 5 básicos', note: '3 series de 10–12 con peso que cueste. Sentadilla hasta paralela y controlando; baja lento (3 s) si el peso se queda corto.',
        kind: 'circuit', rounds: 3, rest: 60, gap: 8,
        items: [
          reps('goblet-squat', 10, 12, { note: 'hasta paralela, bajando en 3 s' }),
          reps('reverse-lunge', 10, 10, { perSide: true, note: 'con una mancuerna en cada mano' }),
          reps('b-stance-rdl', 10, 10, side),
          reps('hip-thrust', 10, 12, { note: 'pausa 1 s arriba' }),
          reps('calf-raise', 12, 15, { note: 'con mancuernas; baja lento' }),
        ],
      },
      {
        id: 'C', name: 'Mini banda', note: 'Mini banda sobre las rodillas: glúteo medio, el que da forma a la cadera.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 5,
        items: [reps('banded-bridge', 15, 20), reps('monster-walk', 10, 10, { perSide: true, unit: 'pasos' }), reps('side-lying-leg-raise', 12, 12, side)],
      },
      {
        id: 'D', name: 'Estiramiento', note: 'Cadera, glúteo y muslo.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('kneeling-hip-flexor', 25, side), time('figure-4', 25, side)],
      },
    ],
  },
  {
    id: 'tren-superior-mancuernas',
    name: 'Bellatrix',
    subtitle: 'Tren superior con mancuernas · final que quema',
    goal: 'Espalda, pecho, hombros y brazos con mancuernas: hombros más fuertes y estables. Cierra con un final de cuerpo completo para transpirar.',
    frequency: '1-2× por semana',
    builtin: true,
    starred: false,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Movilidad', note: '2 minutos: hombros y columna listos.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('shoulder-circles', 30), time('wall-angel', 30), time('cat-cow', 30)],
      },
      {
        id: 'B1', name: 'Tri-set A', note: 'Empuje, tirón y press sin pausa entre ejercicios.',
        kind: 'circuit', rounds: 3, rest: 45, gap: 5,
        items: [reps('floor-press', 10, 12), reps('bent-over-row', 10, 12), reps('db-shoulder-press', 8, 10)],
      },
      {
        id: 'B2', name: 'Brazos y hombro posterior', note: 'Peso ligero, técnica limpia.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 5,
        items: [reps('biceps-curl', 12), reps('overhead-triceps-ext', 10, 12), reps('reverse-fly', 12), reps('lateral-raise', 10)],
      },
      {
        id: 'F', name: 'Final que quema', note: 'Dos vueltas a buen ritmo.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 5,
        items: [time('db-thruster', 30), time('mountain-climber-slow', 30, { note: 'ritmo rápido, cadera estable' })],
      },
      {
        id: 'C', name: 'Estiramiento', note: 'Pecho, espalda y costados.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('doorway-pec', 25, side), time('standing-side-bend', 20, side)],
      },
    ],
  },
  {
    id: 'core-postura',
    name: 'Andrómeda',
    subtitle: 'Core y postura · final que quema',
    goal: 'Abdomen profundo, cintura y espalda alta: estabilidad de core y activación postural con banda, y un final corto para subir el pulso.',
    frequency: '2-3× por semana',
    builtin: true,
    starred: false,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Entrada', note: '2 minutos: columna móvil antes del core.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('cat-cow', 30), reps('thoracic-open-book', 6, 6, side), time('sphinx', 25)],
      },
      {
        id: 'B1', name: 'Circuito de core', note: 'Lento y controlado, la espalda baja pegada al suelo.',
        kind: 'circuit', rounds: 3, rest: 30, gap: 5,
        items: [
          reps('dead-bug', 10, 12, { alternating: true }),
          reps('bird-dog', 8, 10, { alternating: true }),
          reps('side-plank-hip-dip', 8, 10, side),
          reps('plank-hip-dip', 10, 14, { alternating: true }),
          reps('reverse-crunch', 10, 12),
        ],
      },
      {
        id: 'B2', name: 'Postura', note: 'Escápulas atrás y abajo.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 5,
        items: [reps('band-pull-apart', 12, 15), reps('face-pull', 12), reps('band-external-rotation', 10, 10, side)],
      },
      {
        id: 'F', name: 'Final que quema', note: 'Dos vueltas: pulso arriba, abdomen firme.',
        kind: 'circuit', rounds: 2, rest: 20, gap: 5,
        items: [time('mountain-climber-slow', 30, { note: 'ritmo rápido, cadera estable' }), time('low-impact-skater', 30)],
      },
      {
        id: 'C', name: 'Cierre', note: 'Pecho y espalda baja.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('doorway-pec', 25, side), { move: 'child-pose-lateral' }],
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
    subtitle: 'Glúteos en escalera, pecho y cintura',
    goal: 'Todo el cuerpo con más volumen en glúteos, pecho y oblicuos. Empieza con el hip thrust en escalera (3, 4, 5, 6, 7 repeticiones con 15 s de descanso): con descansos tan cortos el glúteo no alcanza a recuperarse y cada serie exige más. Termina con un final que quema.',
    frequency: '2× por semana',
    builtin: true,
    starred: true,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Calentamiento', note: '2 minutos: suelta columna y hombros y despierta los glúteos.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('march-in-place', 25), time('cat-cow', 25), time('shoulder-circles', 25), time('glute-bridge', 30)],
      },
      {
        id: 'B1', name: 'Escalera de glúteos', note: 'Peso con el que harías unas 10 repeticiones. 3 → 7 repeticiones con 15 s entre series; descansa 2 min 30 s y repite.',
        kind: 'circuit', rounds: 2, rest: 150, gap: 5,
        items: [{ move: 'hip-thrust', dose: { type: 'ladder', from: 3, to: 7, rest: 15 } }],
      },
      {
        id: 'B2', name: 'Piernas y espalda', note: 'Peso muerto, zancada y remo sin pausa entre ejercicios.',
        kind: 'circuit', rounds: 3, rest: 45, gap: 5,
        items: [reps('b-stance-rdl', 10, 10, side), reps('reverse-lunge', 8, 10, { perSide: true, note: 'con una mancuerna en cada mano' }), reps('band-row', 12, 15)],
      },
      {
        id: 'B3', name: 'Pecho y cintura', note: 'Rangos cómodos; controla el giro de la cadera, abdomen firme.',
        kind: 'circuit', rounds: 3, rest: 30, gap: 5,
        items: [reps('floor-press', 12, 15), reps('incline-pushup', 8, 12), reps('side-plank-hip-dip', 8, 10, side), reps('plank-hip-dip', 10, 14, { alternating: true })],
      },
      {
        id: 'F', name: 'Final que quema', note: 'Dos vueltas a buen ritmo: aquí se transpira.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 5,
        items: [time('db-thruster', 30), time('mountain-climber-slow', 30, { note: 'ritmo rápido, cadera estable' }), time('low-impact-skater', 30)],
      },
    ],
  },
  {
    id: 'via-lactea',
    name: 'Vía Láctea',
    subtitle: '4 ejercicios al límite · 4 rondas',
    goal: 'Pocas variantes, muchas repeticiones y todo el cuerpo: sentadilla con press, puente, flexión y cintura. Cada serie termina a 1–2 repeticiones del fallo; en la última ronda, da todo lo que puedas.',
    frequency: '1-2× por semana',
    builtin: true,
    starred: true,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Calentamiento', note: '2 minutos: solo para entrar en calor.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [time('march-in-place', 30), time('shoulder-circles', 25), time('bodyweight-squat', 30), time('glute-bridge', 25)],
      },
      {
        id: 'B', name: 'Al límite', note: 'Termina a 1–2 repeticiones del fallo · última ronda: al máximo.',
        kind: 'circuit', rounds: 4, rest: 60, gap: 5,
        items: [
          reps('db-thruster', 12, 15, LIM),
          reps('banded-bridge', 20, 25, LIM),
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
    id: 'titan', name: 'Calisto', subtitle: 'Cardio y fuerza sin implementos · 12 min',
    goal: 'Piernas, empuje, core y cardio en tres vueltas, solo con tu peso corporal. Para transpirar en poco tiempo.',
    frequency: '2-3× por semana', builtin: true, quick: true, starred: false, mode: 'solo',
    sections: [
      { id: 'A', name: 'Entrada en calor', note: 'Sube el pulso poco a poco.', kind: 'sequence', rounds: 1, rest: 0, gap: 3, items: [time('march-in-place', 40), time('good-morning', 25)] },
      {
        id: 'B', name: 'Circuito', note: 'Sin pausa entre ejercicios. Si la flexión cuesta, hazla con las rodillas.',
        kind: 'circuit', rounds: 3, rest: 30, gap: 3,
        items: [time('low-impact-skater', 30), reps('bodyweight-squat', 15, 15), reps('knee-pushup', 8, 10), reps('reverse-lunge', 8, 8, side), time('mountain-climber-slow', 30, { note: 'ritmo rápido, cadera estable' })],
      },
    ],
  },
];
