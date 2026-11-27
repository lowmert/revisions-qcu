/**
 * Planificateurs de répétition espacée — module pur (aucun accès au navigateur ni à la base).
 *
 * Deux implémentations partagent l'interface `Scheduler` :
 * - `Sm2Scheduler` : l'algorithme d'Anki (SM-2 modifié) ;
 * - `JScheduler` : la « méthode des J » (paliers fixes J1, J3, J7, J14, J30).
 * Un futur planificateur FSRS n'aura qu'à implémenter la même interface.
 */
import {
  AGAIN,
  EASY,
  GOOD,
  HARD,
  type AppSettings,
  type CardState,
  type Rating,
  type SchedulerKind,
  type SchedulerSettings,
} from './types';
import { MINUTE, dueInDays } from './time';

export interface Scheduler {
  readonly kind: SchedulerKind;
  /**
   * Applique une note à une carte et renvoie son nouvel état.
   * Fonction pure : `state` n'est pas modifié.
   * `random` (entre 0 et 1) sert à l'aléa des intervalles ; 0.5 = aucun aléa.
   */
  answer(state: CardState, rating: Rating, now: number, random?: () => number): CardState;
}

/** État d'une carte jamais vue. */
export function newCardState(): CardState {
  return {
    queue: 'new',
    due: 0,
    interval: 0,
    ease: 0,
    step: 0,
    reps: 0,
    lapses: 0,
    leech: false,
    lastReview: null,
  };
}

export function createScheduler(kind: SchedulerKind, settings: SchedulerSettings): Scheduler {
  return kind === 'j' ? new JScheduler(settings) : new Sm2Scheduler(settings);
}

/** Planificateur à utiliser pour une matière (méthode des J si activée pour elle). */
export function schedulerFor(matiere: string, settings: AppSettings): Scheduler {
  const kind: SchedulerKind = settings.jModeSubjects.includes(matiere) ? 'j' : 'sm2';
  return createScheduler(kind, settings.sched);
}

/** Résultat de chaque note, sans aléa : c'est ce qui s'affiche sous les boutons. */
export function previewRatings(
  scheduler: Scheduler,
  state: CardState,
  now: number,
): Record<Rating, CardState> {
  const noFuzz = () => 0.5;
  return {
    1: scheduler.answer(state, AGAIN, now, noFuzz),
    2: scheduler.answer(state, HARD, now, noFuzz),
    3: scheduler.answer(state, GOOD, now, noFuzz),
    4: scheduler.answer(state, EASY, now, noFuzz),
  };
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------------------------------ */
/*  SM-2 modifié (Anki)                                                                        */
/* ------------------------------------------------------------------------------------------ */

export class Sm2Scheduler implements Scheduler {
  readonly kind: SchedulerKind = 'sm2';

  constructor(private readonly s: SchedulerSettings) {}

  answer(prev: CardState, rating: Rating, now: number, random: () => number = Math.random): CardState {
    const st: CardState = { ...prev, reps: prev.reps + 1, lastReview: now };
    delete st.jStep; // le palier de la méthode des J n'a plus de sens après une note SM-2
    switch (prev.queue) {
      case 'new':
      case 'learning':
        return this.learn(st, rating, now, false, random);
      case 'relearning':
        return this.learn(st, rating, now, true, random);
      case 'review':
        return this.review(st, rating, now, random);
    }
  }

  /** Carte nouvelle, en apprentissage ou en réapprentissage : étapes en minutes. */
  private learn(
    st: CardState,
    rating: Rating,
    now: number,
    relearning: boolean,
    random: () => number,
  ): CardState {
    const s = this.s;
    const steps = relearning ? s.relearningSteps : s.learningSteps;
    const queue = relearning ? 'relearning' : 'learning';
    // Intervalle (en jours) donné à la sortie de l'apprentissage.
    // Réapprentissage : on repart avec l'intervalle fixé lors de l'oubli (1 jour par défaut).
    const exitGood = relearning ? Math.max(1, st.interval || s.lapseInterval) : s.graduatingInterval;
    const exitEasy = relearning ? exitGood + 1 : s.easyInterval;

    if (steps.length === 0) {
      return this.graduate(st, rating === EASY ? exitEasy : exitGood, now, random);
    }
    // Si les étapes ont été modifiées entre-temps, on se recale sur la dernière étape existante.
    const step = st.queue === 'new' ? 0 : Math.min(Math.max(0, st.step), steps.length - 1);

    switch (rating) {
      case AGAIN:
        return { ...st, queue, step: 0, due: now + steps[0] * MINUTE };
      case HARD:
        return { ...st, queue, step, due: now + hardDelay(steps, step) * MINUTE };
      case GOOD:
        if (step + 1 < steps.length) {
          return { ...st, queue, step: step + 1, due: now + steps[step + 1] * MINUTE };
        }
        return this.graduate(st, exitGood, now, random);
      case EASY:
        return this.graduate(st, exitEasy, now, random);
    }
  }

  /** Carte en révision : intervalle en jours. */
  private review(st: CardState, rating: Rating, now: number, random: () => number): CardState {
    const s = this.s;
    const ease = st.ease || s.startingEase;
    const ivl = Math.max(1, st.interval);

    if (rating === AGAIN) {
      // Oubli : facilité −20 points, réapprentissage (10 min), puis reprise à 1 jour.
      const lapses = st.lapses + 1;
      const lapsed: CardState = {
        ...st,
        lapses,
        ease: Math.max(s.minimumEase, round2(ease - s.easeAgain)),
        leech: st.leech || lapses >= s.leechThreshold,
        interval: Math.min(s.maximumInterval, Math.max(1, s.lapseInterval)),
      };
      if (s.relearningSteps.length === 0) return this.graduate(lapsed, lapsed.interval, now, random);
      return { ...lapsed, queue: 'relearning', step: 0, due: now + s.relearningSteps[0] * MINUTE };
    }

    // Chaque note donne au moins un jour de plus que la précédente (Difficile < Correct < Facile).
    const hard = this.nextInterval(ivl * s.hardFactor, s.hardFactor > 1 ? ivl : 0, random);
    if (rating === HARD) return this.toReview(st, hard, ease - s.easeHard, now);

    const good = this.nextInterval(ivl * ease, hard, random);
    if (rating === GOOD) return this.toReview(st, good, ease, now);

    const easy = this.nextInterval(ivl * ease * s.easyBonus, good, random);
    return this.toReview(st, easy, ease + s.easeEasy, now);
  }

  /** Sortie de l'apprentissage vers la révision. La facilité initiale est fixée à ce moment-là. */
  private graduate(st: CardState, days: number, now: number, random: () => number): CardState {
    const s = this.s;
    const interval = Math.min(s.maximumInterval, this.fuzz(Math.max(1, Math.round(days)), random));
    return {
      ...st,
      queue: 'review',
      step: 0,
      interval,
      ease: st.ease || s.startingEase,
      due: dueInDays(now, interval, s.dayStartHour),
    };
  }

  private toReview(st: CardState, interval: number, ease: number, now: number): CardState {
    const s = this.s;
    return {
      ...st,
      queue: 'review',
      step: 0,
      interval,
      ease: Math.max(s.minimumEase, round2(ease)),
      due: dueInDays(now, interval, s.dayStartHour),
    };
  }

  /** Arrondit, applique l'aléa, garantit au moins `above + 1` jour, puis plafonne. */
  private nextInterval(raw: number, above: number, random: () => number): number {
    const ivl = Math.max(this.fuzz(Math.round(raw), random), above + 1, 1);
    return Math.min(ivl, this.s.maximumInterval);
  }

  /** Léger aléa (±5 % par défaut) sur les intervalles de plus de 2 jours, pour étaler la charge. */
  private fuzz(ivl: number, random: () => number): number {
    const f = this.s.fuzzFactor;
    if (f <= 0 || ivl <= 2) return ivl;
    return Math.max(1, Math.round(ivl * (1 + (random() * 2 - 1) * f)));
  }
}

/** « Difficile » en apprentissage répète l'étape ; à la 1re étape, moyenne des deux premières (Anki). */
function hardDelay(steps: number[], step: number): number {
  if (step === 0 && steps.length > 1) return (steps[0] + steps[1]) / 2;
  if (step === 0) return Math.min(steps[0] * 1.5, steps[0] + 24 * 60);
  return steps[step];
}

/* ------------------------------------------------------------------------------------------ */
/*  Méthode des J                                                                              */
/* ------------------------------------------------------------------------------------------ */

/**
 * Paliers fixes comptés depuis J0 (le jour où la carte est vue pour la première fois) :
 * J1, J3, J7, J14, J30, puis une révision tous les 30 jours.
 * Toute réponse juste fait passer au palier suivant ; une erreur fait repartir à J1 (demain).
 * Les écarts sont comptés depuis la révision effective : une révision faite en retard
 * décale les suivantes au lieu de les tasser.
 */
export class JScheduler implements Scheduler {
  readonly kind: SchedulerKind = 'j';

  constructor(private readonly s: SchedulerSettings) {}

  answer(prev: CardState, rating: Rating, now: number): CardState {
    const days = jDays(this.s);
    const st: CardState = { ...prev, reps: prev.reps + 1, lastReview: now, step: 0 };

    if (rating === AGAIN) {
      // Un échec ne compte comme « oubli » que pour une carte déjà en révision (comme dans Anki).
      const lapses = prev.queue === 'review' ? prev.lapses + 1 : prev.lapses;
      const leech = prev.leech || lapses >= this.s.leechThreshold;
      return this.schedule({ ...st, lapses, leech }, 0, days, now);
    }
    // J0 réussi → J1. Sinon palier suivant (déduit de l'intervalle si la carte vient de SM-2).
    const target =
      prev.queue === 'review' ? (prev.jStep ?? inferJStep(prev.interval, days)) + 1 : 0;
    return this.schedule(st, target, days, now);
  }

  private schedule(st: CardState, target: number, days: number[], now: number): CardState {
    const interval = Math.min(this.s.maximumInterval, jGap(target, days));
    return {
      ...st,
      queue: 'review',
      jStep: Math.min(target, days.length),
      interval,
      due: dueInDays(now, interval, this.s.dayStartHour),
    };
  }
}

/** Paliers valides (entiers positifs, triés, sans doublon). */
export function jDays(s: SchedulerSettings): number[] {
  const d = [...new Set(s.jDays.filter((x) => Number.isFinite(x) && x > 0).map(Math.round))];
  d.sort((a, b) => a - b);
  return d.length ? d : [1];
}

/** Écart en jours pour atteindre le palier `k` depuis le précédent (au-delà du dernier : le dernier palier). */
export function jGap(k: number, days: number[]): number {
  if (k <= 0) return days[0];
  if (k < days.length) return days[k] - days[k - 1];
  return days[days.length - 1];
}

/** Carte venant de SM-2 : on la place au palier le plus haut qui ne dépasse pas son intervalle. */
export function inferJStep(interval: number, days: number[]): number {
  let k = 0;
  for (let i = 0; i < days.length; i++) if (days[i] <= interval) k = i;
  return k;
}

/** Libellé du palier visé (« J3 », ou « J30+ » une fois le dernier palier passé). */
export function jLabel(jStep: number | undefined, s: SchedulerSettings): string {
  const days = jDays(s);
  const k = jStep ?? 0;
  return k < days.length ? `J${days[k]}` : `J${days[days.length - 1]}+`;
}
