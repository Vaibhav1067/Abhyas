import type { Equipment, ExerciseType, Muscle } from '../../domain/exercises';
import type { exercises } from '../schema';

/** Fixed ids so templates, backups and re-seeds always point at the same row. */
export const seedExerciseId = (slug: string) => `seed-ex-${slug}`;

type Row = [
  slug: string,
  name: string,
  primary: Muscle,
  secondary: Muscle[],
  equipment: Equipment,
  type?: ExerciseType,
];

/** The bundled library: common gym lifts, ~10 per muscle. `type` defaults to weight × reps. */
const ROWS: Row[] = [
  // chest
  ['barbell-bench-press', 'Barbell bench press', 'chest', ['triceps', 'shoulders'], 'barbell'],
  [
    'incline-barbell-bench-press',
    'Incline barbell bench press',
    'chest',
    ['shoulders', 'triceps'],
    'barbell',
  ],
  ['dumbbell-bench-press', 'Dumbbell bench press', 'chest', ['triceps', 'shoulders'], 'dumbbell'],
  [
    'incline-dumbbell-press',
    'Incline dumbbell press',
    'chest',
    ['shoulders', 'triceps'],
    'dumbbell',
  ],
  ['dumbbell-fly', 'Dumbbell fly', 'chest', ['shoulders'], 'dumbbell'],
  ['cable-crossover', 'Cable crossover', 'chest', ['shoulders'], 'cable'],
  ['machine-chest-press', 'Machine chest press', 'chest', ['triceps', 'shoulders'], 'machine'],
  ['pec-deck', 'Pec deck', 'chest', [], 'machine'],
  [
    'push-up',
    'Push-up',
    'chest',
    ['triceps', 'shoulders', 'core'],
    'bodyweight',
    'bodyweight_reps',
  ],
  ['chest-dip', 'Chest dip', 'chest', ['triceps', 'shoulders'], 'bodyweight', 'bodyweight_reps'],
  // back
  ['deadlift', 'Deadlift', 'back', ['hamstrings', 'glutes', 'forearms'], 'barbell'],
  ['barbell-row', 'Barbell row', 'back', ['biceps', 'forearms'], 'barbell'],
  ['pull-up', 'Pull-up', 'back', ['biceps', 'forearms'], 'bodyweight', 'bodyweight_reps'],
  ['chin-up', 'Chin-up', 'back', ['biceps'], 'bodyweight', 'bodyweight_reps'],
  ['lat-pulldown', 'Lat pulldown', 'back', ['biceps'], 'cable'],
  ['close-grip-lat-pulldown', 'Close-grip lat pulldown', 'back', ['biceps'], 'cable'],
  ['seated-cable-row', 'Seated cable row', 'back', ['biceps'], 'cable'],
  ['one-arm-dumbbell-row', 'One-arm dumbbell row', 'back', ['biceps'], 'dumbbell'],
  ['t-bar-row', 'T-bar row', 'back', ['biceps'], 'barbell'],
  ['chest-supported-row', 'Chest-supported row', 'back', ['biceps'], 'machine'],
  ['straight-arm-pulldown', 'Straight-arm pulldown', 'back', [], 'cable'],
  ['inverted-row', 'Inverted row', 'back', ['biceps'], 'bodyweight', 'bodyweight_reps'],
  [
    'back-extension',
    'Back extension',
    'back',
    ['glutes', 'hamstrings'],
    'bodyweight',
    'bodyweight_reps',
  ],
  ['barbell-shrug', 'Barbell shrug', 'back', ['forearms'], 'barbell'],
  ['dumbbell-shrug', 'Dumbbell shrug', 'back', ['forearms'], 'dumbbell'],
  // shoulders
  ['overhead-press', 'Overhead press', 'shoulders', ['triceps'], 'barbell'],
  ['seated-dumbbell-press', 'Seated dumbbell press', 'shoulders', ['triceps'], 'dumbbell'],
  ['arnold-press', 'Arnold press', 'shoulders', ['triceps'], 'dumbbell'],
  ['machine-shoulder-press', 'Machine shoulder press', 'shoulders', ['triceps'], 'machine'],
  ['lateral-raise', 'Lateral raise', 'shoulders', [], 'dumbbell'],
  ['cable-lateral-raise', 'Cable lateral raise', 'shoulders', [], 'cable'],
  ['front-raise', 'Front raise', 'shoulders', [], 'dumbbell'],
  ['rear-delt-fly', 'Rear delt fly', 'shoulders', ['back'], 'dumbbell'],
  ['reverse-pec-deck', 'Reverse pec deck', 'shoulders', ['back'], 'machine'],
  ['face-pull', 'Face pull', 'shoulders', ['back'], 'cable'],
  ['upright-row', 'Upright row', 'shoulders', ['back'], 'barbell'],
  ['band-pull-apart', 'Band pull-apart', 'shoulders', ['back'], 'band'],
  // biceps
  ['barbell-curl', 'Barbell curl', 'biceps', ['forearms'], 'barbell'],
  ['ez-bar-curl', 'EZ-bar curl', 'biceps', ['forearms'], 'barbell'],
  ['dumbbell-curl', 'Dumbbell curl', 'biceps', ['forearms'], 'dumbbell'],
  ['hammer-curl', 'Hammer curl', 'biceps', ['forearms'], 'dumbbell'],
  ['incline-dumbbell-curl', 'Incline dumbbell curl', 'biceps', [], 'dumbbell'],
  ['preacher-curl', 'Preacher curl', 'biceps', [], 'machine'],
  ['cable-curl', 'Cable curl', 'biceps', ['forearms'], 'cable'],
  ['concentration-curl', 'Concentration curl', 'biceps', [], 'dumbbell'],
  // triceps
  [
    'close-grip-bench-press',
    'Close-grip bench press',
    'triceps',
    ['chest', 'shoulders'],
    'barbell',
  ],
  ['skull-crusher', 'Skull crusher', 'triceps', [], 'barbell'],
  ['triceps-pushdown', 'Triceps pushdown', 'triceps', [], 'cable'],
  ['rope-pushdown', 'Rope pushdown', 'triceps', [], 'cable'],
  ['overhead-triceps-extension', 'Overhead triceps extension', 'triceps', [], 'dumbbell'],
  ['cable-overhead-extension', 'Cable overhead extension', 'triceps', [], 'cable'],
  ['bench-dip', 'Bench dip', 'triceps', ['chest'], 'bodyweight', 'bodyweight_reps'],
  ['triceps-kickback', 'Triceps kickback', 'triceps', [], 'dumbbell'],
  // forearms
  ['wrist-curl', 'Wrist curl', 'forearms', [], 'dumbbell'],
  ['farmers-walk', 'Farmer’s walk', 'forearms', ['back', 'core'], 'dumbbell', 'duration'],
  ['dead-hang', 'Dead hang', 'forearms', ['back'], 'bodyweight', 'duration'],
  // quads
  ['back-squat', 'Back squat', 'quads', ['glutes', 'hamstrings', 'core'], 'barbell'],
  ['front-squat', 'Front squat', 'quads', ['glutes', 'core'], 'barbell'],
  ['leg-press', 'Leg press', 'quads', ['glutes', 'hamstrings'], 'machine'],
  ['hack-squat', 'Hack squat', 'quads', ['glutes'], 'machine'],
  ['goblet-squat', 'Goblet squat', 'quads', ['glutes', 'core'], 'dumbbell'],
  ['bulgarian-split-squat', 'Bulgarian split squat', 'quads', ['glutes', 'hamstrings'], 'dumbbell'],
  ['walking-lunge', 'Walking lunge', 'quads', ['glutes', 'hamstrings'], 'dumbbell'],
  ['leg-extension', 'Leg extension', 'quads', [], 'machine'],
  ['step-up', 'Step-up', 'quads', ['glutes'], 'dumbbell'],
  ['smith-machine-squat', 'Smith machine squat', 'quads', ['glutes'], 'machine'],
  // hamstrings
  ['romanian-deadlift', 'Romanian deadlift', 'hamstrings', ['glutes', 'back'], 'barbell'],
  [
    'dumbbell-romanian-deadlift',
    'Dumbbell Romanian deadlift',
    'hamstrings',
    ['glutes', 'back'],
    'dumbbell',
  ],
  ['lying-leg-curl', 'Lying leg curl', 'hamstrings', ['calves'], 'machine'],
  ['seated-leg-curl', 'Seated leg curl', 'hamstrings', [], 'machine'],
  ['good-morning', 'Good morning', 'hamstrings', ['glutes', 'back'], 'barbell'],
  ['nordic-curl', 'Nordic curl', 'hamstrings', [], 'bodyweight', 'bodyweight_reps'],
  // glutes
  ['hip-thrust', 'Hip thrust', 'glutes', ['hamstrings'], 'barbell'],
  ['glute-bridge', 'Glute bridge', 'glutes', ['hamstrings'], 'bodyweight', 'bodyweight_reps'],
  ['cable-kickback', 'Cable kickback', 'glutes', [], 'cable'],
  ['sumo-deadlift', 'Sumo deadlift', 'glutes', ['quads', 'hamstrings', 'back'], 'barbell'],
  ['kettlebell-swing', 'Kettlebell swing', 'glutes', ['hamstrings', 'core'], 'kettlebell'],
  // calves
  ['standing-calf-raise', 'Standing calf raise', 'calves', [], 'machine'],
  ['seated-calf-raise', 'Seated calf raise', 'calves', [], 'machine'],
  ['leg-press-calf-raise', 'Leg press calf raise', 'calves', [], 'machine'],
  // core
  ['plank', 'Plank', 'core', ['shoulders'], 'bodyweight', 'duration'],
  ['side-plank', 'Side plank', 'core', [], 'bodyweight', 'duration'],
  ['hanging-leg-raise', 'Hanging leg raise', 'core', ['forearms'], 'bodyweight', 'bodyweight_reps'],
  ['cable-crunch', 'Cable crunch', 'core', [], 'cable'],
  ['ab-wheel-rollout', 'Ab wheel rollout', 'core', ['shoulders'], 'bodyweight', 'bodyweight_reps'],
  ['crunch', 'Crunch', 'core', [], 'bodyweight', 'bodyweight_reps'],
  ['russian-twist', 'Russian twist', 'core', [], 'bodyweight', 'bodyweight_reps'],
  // cardio
  ['treadmill-run', 'Treadmill run', 'cardio', ['quads', 'calves'], 'machine', 'distance_duration'],
  ['rowing-machine', 'Rowing machine', 'cardio', ['back', 'quads'], 'machine', 'distance_duration'],
  ['stationary-bike', 'Stationary bike', 'cardio', ['quads'], 'machine', 'distance_duration'],
];

/** Bundled exercise library (seed step 3). */
export const exerciseSeeds: (typeof exercises.$inferInsert)[] = ROWS.map(
  ([slug, name, primaryMuscle, secondaryMuscles, equipment, type = 'weight_reps']) => ({
    id: seedExerciseId(slug),
    name,
    primaryMuscle,
    secondaryMuscles,
    equipment,
    type,
    isCustom: false,
  }),
);
