/** Calculs des statistiques (fonctions pures). */
import type { CardRecord, ReviewLog } from './types';
import { DAY, addDays, dateKey, dayOffset, studyDayKey, studyDayStart } from './time';
import { naturalCompare } from './queue';

/** Seuil de « maîtrise » : intervalle de 21 jours ou plus (comme les cartes « mûres » d'Anki). */
export const MATURE_DAYS = 21;

/** Taux de rétention : part des révisions (cartes déjà apprises) réussies sur la période. */
export function retention(logs: readonly ReviewLog[], now: number, days = 30) {
  const since = now - days * DAY;
  let total = 0;
  let correct = 0;
  for (const l of logs) {
    if (l.ts < since || l.queueBefore !== 'review') continue;
    total++;
    if (l.correct) correct++;
  }
  return { total, correct, rate: total ? correct / total : NaN };
}

/** Révisions prévues pour chacun des prochains jours (le jour 0 inclut le retard). */
export function forecast(cards: readonly CardRecord[], now: number, dayStartHour: number, days = 14) {
  const start = studyDayStart(now, dayStartHour);
  const out = Array.from({ length: days }, (_, i) => ({ dayStart: addDays(start, i), count: 0 }));
  for (const c of cards) {
    if (c.suspended || c.sched.queue === 'new') continue;
    const offset = Math.max(0, dayOffset(c.sched.due, now, dayStartHour));
    if (offset < days) out[offset].count++;
  }
  return out;
}

const keyToDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const nextKey = (key: string) => dateKey(new Date(addDays(keyToDate(key).getTime(), 1)));
const prevKey = (key: string) => dateKey(new Date(addDays(keyToDate(key).getTime(), -1)));

export interface ActivityDay {
  key: string;
  date: Date;
  count: number;
}

/**
 * Régularité : nombre de réponses par jour d'étude, série en cours et meilleure série.
 * La série en cours n'est pas cassée tant qu'on n'a pas encore révisé aujourd'hui.
 */
export function activity(logs: readonly ReviewLog[], now: number, dayStartHour: number, weeks = 18) {
  const byDay = new Map<string, number>();
  for (const l of logs) byDay.set(l.day, (byDay.get(l.day) ?? 0) + 1);

  const today = studyDayKey(now, dayStartHour);
  let current = 0;
  let k = byDay.has(today) ? today : prevKey(today);
  while (byDay.has(k)) {
    current++;
    k = prevKey(k);
  }

  let best = 0;
  let run = 0;
  let prev = '';
  for (const key of [...byDay.keys()].sort()) {
    run = prev && nextKey(prev) === key ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }

  // Grille du calendrier : `weeks` semaines complètes, du lundi au dimanche, finissant cette semaine.
  const todayDate = keyToDate(today);
  const mondayOffset = (todayDate.getDay() + 6) % 7;
  const first = addDays(todayDate.getTime(), -mondayOffset - (weeks - 1) * 7);
  const days: ActivityDay[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const date = new Date(addDays(first, i));
    const key = dateKey(date);
    days.push({ key, date, count: key > today ? -1 : (byDay.get(key) ?? 0) });
  }
  return { current, best, days, activeDays: byDay.size };
}

export interface CourseMastery {
  cours: string;
  total: number;
  mature: number;
  ratio: number;
}

/** Maîtrise par cours : part des cartes (non suspendues) dont l'intervalle atteint 21 jours. */
export function mastery(cards: readonly CardRecord[]) {
  const map = new Map<string, Map<string, { total: number; mature: number }>>();
  for (const c of cards) {
    if (c.suspended) continue;
    const courses = map.get(c.matiere) ?? new Map();
    const m = courses.get(c.cours) ?? { total: 0, mature: 0 };
    m.total++;
    if (c.sched.queue === 'review' && c.sched.interval >= MATURE_DAYS) m.mature++;
    courses.set(c.cours, m);
    map.set(c.matiere, courses);
  }
  return [...map.entries()]
    .sort(([a], [b]) => naturalCompare(a, b))
    .map(([matiere, courses]) => {
      const list: CourseMastery[] = [...courses.entries()]
        .sort(([a], [b]) => naturalCompare(a, b))
        .map(([cours, m]) => ({ cours, ...m, ratio: m.total ? m.mature / m.total : 0 }));
      const total = list.reduce((s, c) => s + c.total, 0);
      const mature = list.reduce((s, c) => s + c.mature, 0);
      return { matiere, total, mature, ratio: total ? mature / total : 0, courses: list };
    });
}

/** Répartition des cartes par état. */
export function breakdown(cards: readonly CardRecord[]) {
  const b = { total: 0, new: 0, learning: 0, young: 0, mature: 0, suspended: 0, leeches: 0, flagged: 0 };
  for (const c of cards) {
    b.total++;
    if (c.flagged) b.flagged++;
    if (c.sched.leech) b.leeches++;
    if (c.suspended) {
      b.suspended++;
      continue;
    }
    if (c.sched.queue === 'new') b.new++;
    else if (c.sched.queue === 'review') {
      if (c.sched.interval >= MATURE_DAYS) b.mature++;
      else b.young++;
    } else b.learning++;
  }
  return b;
}
