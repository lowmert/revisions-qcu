/**
 * Gestion du « jour d'étude ».
 * Comme dans Anki, la journée ne change pas à minuit mais à une heure choisie (4 h par défaut) :
 * réviser à 1 h du matin compte encore pour la veille.
 * Toutes les dates sont calculées en heure locale, ce qui reste juste lors des changements d'heure.
 */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Début (horodatage) du jour d'étude contenant `now`. */
export function studyDayStart(now: number, dayStartHour: number): number {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), dayStartHour, 0, 0, 0);
  if (d.getTime() < start.getTime()) start.setDate(start.getDate() - 1);
  return start.getTime();
}

/** Ajoute `n` jours calendaires (en heure locale) à un horodatage. */
export function addDays(ts: number, n: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

/** Clé texte du jour d'étude, par ex. « 2026-11-27 ». */
export function studyDayKey(now: number, dayStartHour: number): string {
  return dateKey(new Date(studyDayStart(now, dayStartHour)));
}

export function dateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Nombre de jours d'étude entre aujourd'hui et `ts` (0 = aujourd'hui, négatif = passé). */
export function dayOffset(ts: number, now: number, dayStartHour: number): number {
  const a = studyDayStart(now, dayStartHour);
  const b = studyDayStart(ts, dayStartHour);
  return Math.round((b - a) / DAY);
}

/** Horodatage à partir duquel une carte dont l'intervalle vaut `days` jours est due. */
export function dueInDays(now: number, days: number, dayStartHour: number): number {
  return addDays(studyDayStart(now, dayStartHour), days);
}
