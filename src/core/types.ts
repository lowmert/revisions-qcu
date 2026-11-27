/**
 * Types partagés par toute l'application.
 * Ce fichier ne contient aucune logique : seulement la forme des données.
 */

/** Note donnée à une réponse (même codage qu'Anki : 1 = À revoir … 4 = Facile). */
export type Rating = 1 | 2 | 3 | 4;
export const AGAIN = 1 as const;
export const HARD = 2 as const;
export const GOOD = 3 as const;
export const EASY = 4 as const;
export const RATINGS: readonly Rating[] = [AGAIN, HARD, GOOD, EASY];

/**
 * File dans laquelle se trouve une carte :
 * - new : jamais vue ;
 * - learning : en cours d'apprentissage (étapes en minutes) ;
 * - review : en révision (intervalle en jours) ;
 * - relearning : oubliée, en réapprentissage avant de repartir en révision.
 */
export type Queue = 'new' | 'learning' | 'review' | 'relearning';

/** Identifiant d'un planificateur (FSRS pourra s'ajouter ici plus tard). */
export type SchedulerKind = 'sm2' | 'j';

/** État de planification d'une carte. Le contenu de la carte n'y figure pas. */
export interface CardState {
  queue: Queue;
  /** Horodatage (ms) à partir duquel la carte est due. 0 pour une carte nouvelle. */
  due: number;
  /** Intervalle courant en jours (0 tant que la carte n'a jamais été en révision). */
  interval: number;
  /** Facilité (2.5 = 250 %). 0 = pas encore fixée (carte jamais sortie de l'apprentissage). */
  ease: number;
  /** Étape d'apprentissage ou de réapprentissage en cours (indice dans la liste des étapes). */
  step: number;
  /** Nombre total de réponses notées. */
  reps: number;
  /** Nombre d'échecs sur une carte en révision. */
  lapses: number;
  /** Carte « sangsue » : ratée trop souvent, à reformuler ou à retravailler. */
  leech: boolean;
  /** Horodatage de la dernière réponse notée. */
  lastReview: number | null;
  /** Méthode des J : indice du palier (J1, J3…) visé par la prochaine révision. */
  jStep?: number;
}

/** Contenu d'une carte, tel qu'il figure dans un paquet importé. */
export interface CardContent {
  id: string;
  matiere: string;
  cours: string;
  question: string;
  /** Exactement 4 propositions. */
  options: string[];
  /** Indice (0 à 3) de la bonne réponse dans `options`. */
  bonne: number;
  explication: string;
  tags: string[];
}

/** Carte telle qu'elle est stockée sur le téléphone. */
export interface CardRecord extends CardContent {
  /** Ordre d'arrivée (sert à présenter les nouvelles cartes dans l'ordre du paquet). */
  order: number;
  createdAt: number;
  updatedAt: number;
  suspended: boolean;
  flagged: boolean;
  sched: CardState;
}

/** Une réponse notée (sert aux limites quotidiennes et aux statistiques). */
export interface ReviewLog {
  id?: number;
  cardId: string;
  matiere: string;
  cours: string;
  /** Horodatage de la réponse. */
  ts: number;
  /** Jour d'étude (« 2026-11-27 »), qui change à 4 h du matin. */
  day: string;
  rating: Rating;
  /** La réponse au QCU était-elle juste ? */
  correct: boolean;
  queueBefore: Queue;
  intervalBefore: number;
  intervalAfter: number;
  easeAfter: number;
  /** Temps passé sur la carte (plafonné à 2 min). */
  durationMs: number;
  scheduler: SchedulerKind;
}

/** Réglages du planificateur. Les durées d'étapes sont en minutes, les intervalles en jours. */
export interface SchedulerSettings {
  learningSteps: number[];
  relearningSteps: number[];
  graduatingInterval: number;
  easyInterval: number;
  startingEase: number;
  minimumEase: number;
  /** Baisse de facilité sur « À revoir » (0.2 = −20 points). */
  easeAgain: number;
  /** Baisse de facilité sur « Difficile ». */
  easeHard: number;
  /** Hausse de facilité sur « Facile ». */
  easeEasy: number;
  /** Multiplicateur d'intervalle sur « Difficile ». */
  hardFactor: number;
  /** Bonus supplémentaire sur « Facile ». */
  easyBonus: number;
  /** Intervalle de reprise après un oubli. */
  lapseInterval: number;
  maximumInterval: number;
  /** Aléa sur les intervalles de plus de 2 jours (0.05 = ±5 %, 0 = désactivé). */
  fuzzFactor: number;
  /** Nombre d'échecs à partir duquel une carte devient « sangsue ». */
  leechThreshold: number;
  /** Heure (locale) à laquelle la journée d'étude change. */
  dayStartHour: number;
  /** Paliers de la méthode des J, comptés depuis le jour où la carte est vue (J0). */
  jDays: number[];
}

export interface AppSettings {
  sched: SchedulerSettings;
  newPerDay: number;
  reviewsPerDay: number;
  /** Afficher la question seule avant les propositions. */
  activeRecall: boolean;
  /** Vibration à la réponse (Android). */
  vibration: boolean;
  /** Matières révisées avec la méthode des J au lieu de SM-2. */
  jModeSubjects: string[];
  /** Quand il ne reste plus rien, montrer en avance les cartes en apprentissage dues dans ce délai (min). */
  learnAheadMinutes: number;
}
