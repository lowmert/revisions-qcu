import type { AppSettings, SchedulerSettings } from './types';

/** Réglages par défaut du planificateur (valeurs d'Anki, sauf mention contraire dans le README). */
export const DEFAULT_SCHED: SchedulerSettings = {
  learningSteps: [1, 10],
  relearningSteps: [10],
  graduatingInterval: 1,
  easyInterval: 4,
  startingEase: 2.5,
  minimumEase: 1.3,
  easeAgain: 0.2,
  easeHard: 0.15,
  easeEasy: 0.15,
  hardFactor: 1.2,
  easyBonus: 1.3,
  lapseInterval: 1,
  maximumInterval: 365,
  fuzzFactor: 0.05,
  leechThreshold: 8,
  dayStartHour: 4,
  jDays: [1, 3, 7, 14, 30],
};

export const DEFAULT_SETTINGS: AppSettings = {
  sched: DEFAULT_SCHED,
  newPerDay: 20,
  reviewsPerDay: 200,
  activeRecall: true,
  vibration: true,
  jModeSubjects: [],
  learnAheadMinutes: 20,
};

/**
 * Complète des réglages partiels (par ex. venant d'une ancienne version ou d'une sauvegarde)
 * avec les valeurs par défaut, pour que l'app ne plante jamais sur un réglage manquant.
 */
export function normalizeSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppSettings>;
  const sched = { ...DEFAULT_SCHED, ...(r.sched ?? {}) };
  return {
    ...DEFAULT_SETTINGS,
    ...r,
    sched,
    jModeSubjects: Array.isArray(r.jModeSubjects) ? r.jModeSubjects : [],
  };
}
