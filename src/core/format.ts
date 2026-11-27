/** Mise en forme des durées, dates et pourcentages, en français. */
import type { CardState } from './types';
import { MINUTE } from './time';

const NNBSP = ' '; // espace fine insécable (typographie française : « 87 % »)

const fmt1 = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Délai court : « 1 min », « 10 min », « 2 h », puis en jours. */
export function formatDelay(ms: number): string {
  const min = ms / MINUTE;
  if (Math.round(min) < 1) return '< 1 min';
  if (Math.round(min) < 60) return `${Math.round(min)} min`;
  const h = min / 60;
  if (Math.round(h) < 24) return `${Math.round(h)} h`;
  return formatDays(h / 24);
}

/** Intervalle en jours : « 3 j », « 1,5 mois », « 1 an ». */
export function formatDays(days: number): string {
  if (days < 30) return `${Math.max(1, Math.round(days))} j`;
  if (days < 365) return `${fmt1(days / 30)} mois`;
  const years = days / 365;
  return `${fmt1(years)} an${years >= 2 ? 's' : ''}`;
}

/** Ce qu'il faudra attendre avant de revoir la carte, à afficher sous un bouton de note. */
export function describeNext(state: CardState, now: number): string {
  if (state.queue === 'learning' || state.queue === 'relearning') {
    return formatDelay(state.due - now);
  }
  return formatDays(state.interval);
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return '—';
  return `${Math.round(ratio * 100)}${NNBSP}%`;
}

/** Durée d'une séance : « 45 s », « 12 min », « 1 h 05 ». */
export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatShortDay(ts: number): string {
  return new Date(ts).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
}

/** « 1 carte », « 3 cartes ». */
export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? pluralForm : singular}`;
}
