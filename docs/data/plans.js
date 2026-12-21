// Planes que vienen con la app. La usuaria puede editarlos, duplicarlos o crear nuevos;
// sus cambios se guardan en el dispositivo (localStorage) y nunca pisan estos originales.
//
// section.kind: 'circuit' → se repiten todos los ejercicios `rounds` veces con `rest` s al final de cada ronda.
//               'sequence' → cada ejercicio una vez, en orden.
// item.dose: ver docs/data/catalog.js (time | reps | phases). Si se omite, usa la dosis del movimiento.

import { PLANS2 } from './plans2.js';

const PLANS1 = [
  {
    id: 'dynamic-reset-3x3',
    name: 'Orión',
    subtitle: 'Dynamic Reset 3×3 · postura, hombro y final que quema',
    goal: 'Recomposición corporal, salud postural, protección articular de hombro y alta adherencia.',
    frequency: '2× por semana',
    builtin: true,
    starred: true,
    mode: 'solo',
    sections: [
      {
        id: 'A', name: 'Activación', note: '2 minutos: lubrica articulaciones y activa glúteos.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [
          { move: 'cat-cow', dose: { type: 'time', secs: 30 } },
          { move: 'shoulder-circles', dose: { type: 'time', secs: 30 } },
          { move: 'good-morning', dose: { type: 'time', secs: 25 } },
          { move: 'glute-bridge-iso', dose: { type: 'time', secs: 25, note: 'sostén 3 s arriba' } },
        ],
      },
      {
        id: 'B1', name: 'Tren inferior', note: 'Glúteos y muslos. Tri-set sin pausa entre ejercicios.',
        kind: 'circuit', rounds: 3, rest: 45,
        items: [
          { move: 'goblet-squat', dose: { type: 'reps', min: 10, max: 12 } },
          { move: 'b-stance-rdl', dose: { type: 'reps', min: 10, max: 10, perSide: true } },
          { move: 'monster-walk', dose: { type: 'reps', min: 10, max: 10, perSide: true, unit: 'pasos' } },
        ],
      },
      {
        id: 'B2', name: 'Torso postural', note: 'Espalda, pecho y hombro protegido.',
        kind: 'circuit', rounds: 3, rest: 45,
        items: [
          { move: 'face-pull', dose: { type: 'reps', min: 12, max: 12 } },
          { move: 'floor-press', dose: { type: 'reps', min: 10, max: 12 } },
          { move: 'band-external-rotation', dose: { type: 'reps', min: 10, max: 10, perSide: true } },
        ],
      },
      {
        id: 'B3', name: 'Core y Pilates con aro', note: 'Estabilidad de core + las seis posiciones del aro (cada una: aprieta y suelta al ritmo de la respiración).',
        kind: 'circuit', rounds: 2, rest: 45, gap: 5,
        items: [
          { move: 'dead-bug', dose: { type: 'reps', min: 10, max: 12, alternating: true } },
          // las seis posiciones del aro, en el orden de las fotos de referencia (cada una: aprieta y suelta al ritmo de la respiración)
          { move: 'ring-squeeze', dose: { type: 'time', secs: 20, note: 'aprieta y suelta al ritmo de la respiración' } },
          { move: 'ring-adductor-lift', dose: { type: 'time', secs: 20, note: 'aprieta y suelta al ritmo de la respiración' } },
          { move: 'ring-legs-45', dose: { type: 'time', secs: 20, note: 'aprieta y suelta al ritmo de la respiración' } },
          { move: 'ring-legs-up', dose: { type: 'time', secs: 20, note: 'aprieta y suelta al ritmo de la respiración' } },
          { move: 'ring-side-low', dose: { type: 'time', secs: 20, perSide: true, note: 'aprieta y suelta al ritmo de la respiración' } },
          { move: 'ring-legs-side', dose: { type: 'time', secs: 20, perSide: true, note: 'aprieta y suelta al ritmo de la respiración' } },
        ],
      },
      {
        id: 'F', name: 'Final que quema', note: 'Dos vueltas a buen ritmo: aquí se transpira. Sentadilla con press arriba, escalador rápido y patinador.',
        kind: 'circuit', rounds: 2, rest: 30, gap: 5,
        items: [
          { move: 'db-thruster', dose: { type: 'time', secs: 30 } },
          { move: 'mountain-climber-slow', dose: { type: 'time', secs: 30, note: 'ritmo rápido, cadera estable' } },
          { move: 'low-impact-skater', dose: { type: 'time', secs: 30 } },
        ],
      },
      {
        id: 'C', name: 'Descompresión', note: 'Compensa las horas sentada estudiando.',
        kind: 'sequence', rounds: 1, rest: 0, gap: 3,
        items: [
          { move: 'doorway-pec', dose: { type: 'time', secs: 25, perSide: true } },
          { move: 'kneeling-hip-flexor', dose: { type: 'time', secs: 25, perSide: true } },
          { move: 'figure-4', dose: { type: 'time', secs: 25, perSide: true } },
        ],
      },
    ],
  },
];

// Planes incluidos (v1.7): Dynamic Reset 3×3 + los de plans2.js. v1.27: calentamientos de 2 min, finales que queman y
// ejercicios multiarticulares (project/PLANS_ANITA.md §v1.27). Los nuevos se agregan solos al estado local de quien ya usa la app.
export const DEFAULT_PLANS = [...PLANS1, ...PLANS2];
