/**
 * Construction d'une séance : quelles cartes, dans quel ordre, dans la limite du jour.
 * Ordre : cartes en (ré)apprentissage d'abord, puis révisions, puis nouvelles,
 * mélangées entre les cours (entrelacement).
 */
import type { AppSettings, CardRecord, ReviewLog } from './types';
import { MINUTE, addDays, studyDayStart } from './time';

/** Mélange de Fisher-Yates (renvoie une copie). */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Comparaison « naturelle » : « Cours 2 » avant « Cours 10 ». */
export const naturalCompare = (a: string, b: string) =>
  a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' });

export interface Scope {
  matiere?: string;
  cours?: string;
}

export const inScope = (scope: Scope) => (c: CardRecord) =>
  (!scope.matiere || c.matiere === scope.matiere) && (!scope.cours || c.cours === scope.cours);

const isLearning = (c: CardRecord) => c.sched.queue === 'learning' || c.sched.queue === 'relearning';

/** Ce qui a déjà été fait aujourd'hui (pour les limites quotidiennes). */
export interface DayCounts {
  newDone: number;
  reviewsDone: number;
}

export function countToday(todayLogs: readonly ReviewLog[]): DayCounts {
  const newIds = new Set<string>();
  let reviewsDone = 0;
  for (const l of todayLogs) {
    if (l.queueBefore === 'new') newIds.add(l.cardId);
    else if (l.queueBefore === 'review') reviewsDone++;
  }
  return { newDone: newIds.size, reviewsDone };
}

export function remainingLimits(settings: AppSettings, done: DayCounts) {
  return {
    newLeft: Math.max(0, settings.newPerDay - done.newDone),
    reviewsLeft: Math.max(0, settings.reviewsPerDay - done.reviewsDone),
  };
}

export interface DueCounts {
  new: number;
  learning: number;
  review: number;
}

/** Cartes disponibles aujourd'hui, avant application des limites quotidiennes. */
export function rawDueCounts(cards: readonly CardRecord[], now: number, dayStartHour: number): DueCounts {
  const endOfDay = addDays(studyDayStart(now, dayStartHour), 1);
  const counts: DueCounts = { new: 0, learning: 0, review: 0 };
  for (const c of cards) {
    if (c.suspended) continue;
    if (c.sched.queue === 'new') counts.new++;
    else if (isLearning(c)) {
      if (c.sched.due < endOfDay) counts.learning++;
    } else if (c.sched.due <= now) counts.review++;
  }
  return counts;
}

export interface CourseSummary {
  cours: string;
  counts: DueCounts;
  total: number;
}

export interface SubjectSummary {
  matiere: string;
  counts: DueCounts;
  total: number;
  courses: CourseSummary[];
}

export interface DueSummary {
  total: DueCounts;
  subjects: SubjectSummary[];
}

/**
 * Résumé pour l'accueil : cartes dues par matière et par cours, limites du jour appliquées.
 * (Les limites sont globales : chaque ligne affiche ce qui est faisable dans la limite restante.)
 */
export function dueSummary(
  cards: readonly CardRecord[],
  now: number,
  settings: AppSettings,
  done: DayCounts,
): DueSummary {
  const { newLeft, reviewsLeft } = remainingLimits(settings, done);
  const hour = settings.sched.dayStartHour;
  const limit = (c: DueCounts): DueCounts => ({
    new: Math.min(c.new, newLeft),
    learning: c.learning,
    review: Math.min(c.review, reviewsLeft),
  });

  const bySubject = new Map<string, Map<string, CardRecord[]>>();
  for (const c of cards) {
    const courses = bySubject.get(c.matiere) ?? new Map<string, CardRecord[]>();
    const list = courses.get(c.cours) ?? [];
    list.push(c);
    courses.set(c.cours, list);
    bySubject.set(c.matiere, courses);
  }

  const subjects: SubjectSummary[] = [...bySubject.entries()]
    .sort(([a], [b]) => naturalCompare(a, b))
    .map(([matiere, courses]) => {
      const all = [...courses.values()].flat();
      return {
        matiere,
        total: all.length,
        counts: limit(rawDueCounts(all, now, hour)),
        courses: [...courses.entries()]
          .sort(([a], [b]) => naturalCompare(a, b))
          .map(([cours, list]) => ({
            cours,
            total: list.length,
            counts: limit(rawDueCounts(list, now, hour)),
          })),
      };
    });

  return { total: limit(rawDueCounts(cards, now, hour)), subjects };
}

/**
 * Choisit les nouvelles cartes du jour en alternant entre les cours (tourniquet),
 * dans l'ordre du paquet à l'intérieur de chaque cours, puis les mélange.
 */
export function pickNewCards(
  candidates: readonly CardRecord[],
  limit: number,
  random: () => number = Math.random,
): string[] {
  const groups = new Map<string, CardRecord[]>();
  for (const c of [...candidates].sort((a, b) => a.order - b.order)) {
    const key = `${c.matiere}\u0000${c.cours}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const lists = [...groups.values()];
  const picked: string[] = [];
  for (let round = 0; picked.length < limit; round++) {
    let any = false;
    for (const list of lists) {
      if (round < list.length && picked.length < limit) {
        picked.push(list[round].id);
        any = true;
      }
    }
    if (!any) break;
  }
  return shuffle(picked, random);
}

/** Files d'une séance. Les cartes en apprentissage ne sont pas listées : on les lit en direct. */
export interface SessionQueues {
  reviews: string[];
  news: string[];
}

export function buildSession(
  cards: readonly CardRecord[],
  now: number,
  settings: AppSettings,
  done: DayCounts,
  random: () => number = Math.random,
): SessionQueues {
  const { newLeft, reviewsLeft } = remainingLimits(settings, done);
  const active = cards.filter((c) => !c.suspended);
  const dueReviews = active.filter((c) => c.sched.queue === 'review' && c.sched.due <= now);
  return {
    reviews: shuffle(dueReviews, random)
      .slice(0, reviewsLeft)
      .map((c) => c.id),
    news: pickNewCards(
      active.filter((c) => c.sched.queue === 'new'),
      newLeft,
      random,
    ),
  };
}

export type CardSource = 'learning' | 'review' | 'new';

/**
 * Carte suivante :
 * 1. une carte en (ré)apprentissage déjà due (en évitant de reposer tout de suite la même) ;
 * 2. sinon une révision ; 3. sinon une nouvelle ;
 * 4. sinon, une carte en apprentissage due dans les prochaines minutes (« apprendre en avance »).
 */
export function pickNext(
  cards: ReadonlyMap<string, CardRecord>,
  queues: SessionQueues,
  now: number,
  learnAheadMinutes: number,
  lastId?: string,
): { id: string; source: CardSource } | null {
  const learning = [...cards.values()]
    .filter((c) => !c.suspended && isLearning(c))
    .sort((a, b) => a.sched.due - b.sched.due);
  const othersLeft = queues.reviews.length + queues.news.length > 0;

  const dueNow = learning.filter((c) => c.sched.due <= now);
  const first = dueNow.find((c) => c.id !== lastId) ?? (othersLeft ? undefined : dueNow[0]);
  if (first) return { id: first.id, source: 'learning' };
  if (queues.reviews.length) return { id: queues.reviews[0], source: 'review' };
  if (queues.news.length) return { id: queues.news[0], source: 'new' };

  const ahead = learning.filter((c) => c.sched.due <= now + learnAheadMinutes * MINUTE);
  const soon = ahead.find((c) => c.id !== lastId) ?? ahead[0];
  return soon ? { id: soon.id, source: 'learning' } : null;
}

/** Cartes en apprentissage qui reviendront plus tard aujourd'hui (pour le message de fin). */
export function laterToday(cards: ReadonlyMap<string, CardRecord>, now: number, dayStartHour: number) {
  const endOfDay = addDays(studyDayStart(now, dayStartHour), 1);
  const later = [...cards.values()].filter(
    (c) => !c.suspended && isLearning(c) && c.sched.due > now && c.sched.due < endOfDay,
  );
  const next = later.length ? Math.min(...later.map((c) => c.sched.due)) : null;
  return { count: later.length, next };
}
