/** Tests de la file de séance et des statistiques. */
import { describe, expect, it } from 'vitest';
import { buildSession, countToday, dueSummary, pickNewCards, pickNext } from './queue';
import { newCardState } from './scheduler';
import { DEFAULT_SETTINGS } from './settings';
import { activity, forecast, mastery, retention } from './stats';
import { MINUTE } from './time';
import type { CardRecord, CardState, ReviewLog } from './types';

const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const NOW = at(2026, 11, 27, 14);

let order = 0;
const mk = (id: string, cours: string, sched: Partial<CardState> = {}, extra: Partial<CardRecord> = {}): CardRecord => ({
  id,
  matiere: 'Droit',
  cours,
  question: id,
  options: ['a', 'b', 'c', 'd'],
  bonne: 0,
  explication: '',
  tags: [],
  order: order++,
  createdAt: 0,
  updatedAt: 0,
  suspended: false,
  flagged: false,
  sched: { ...newCardState(), ...sched },
  ...extra,
});

const log = (cardId: string, queueBefore: ReviewLog['queueBefore'], extra: Partial<ReviewLog> = {}): ReviewLog => ({
  cardId,
  matiere: 'Droit',
  cours: 'Cours 1',
  ts: NOW,
  day: '2026-11-27',
  rating: 3,
  correct: true,
  queueBefore,
  intervalBefore: 0,
  intervalAfter: 1,
  easeAfter: 2.5,
  durationMs: 1000,
  scheduler: 'sm2',
  ...extra,
});

describe('limites quotidiennes', () => {
  it('compte les nouvelles cartes (une fois chacune) et les révisions du jour', () => {
    const done = countToday([log('a', 'new'), log('a', 'learning'), log('b', 'new'), log('c', 'review')]);
    expect(done).toEqual({ newDone: 2, reviewsDone: 1 });
  });

  it('applique 20 nouvelles et 200 révisions par jour', () => {
    const cards = [
      ...Array.from({ length: 30 }, (_, i) => mk(`n${i}`, 'Cours 1')),
      ...Array.from({ length: 250 }, (_, i) => mk(`r${i}`, 'Cours 1', { queue: 'review', interval: 3, due: NOW - 1 })),
    ];
    const s = buildSession(cards, NOW, DEFAULT_SETTINGS, { newDone: 5, reviewsDone: 0 });
    expect(s.news).toHaveLength(15);
    expect(s.reviews).toHaveLength(200);
    const summary = dueSummary(cards, NOW, DEFAULT_SETTINGS, { newDone: 5, reviewsDone: 190 });
    expect(summary.total).toEqual({ new: 15, learning: 0, review: 10 });
  });

  it('ignore les cartes suspendues et celles qui ne sont pas encore dues', () => {
    const cards = [
      mk('s', 'Cours 1', {}, { suspended: true }),
      mk('later', 'Cours 1', { queue: 'review', interval: 3, due: NOW + 1 }),
      mk('due', 'Cours 1', { queue: 'review', interval: 3, due: NOW }),
    ];
    const s = buildSession(cards, NOW, DEFAULT_SETTINGS, { newDone: 0, reviewsDone: 0 });
    expect(s).toEqual({ reviews: ['due'], news: [] });
  });
});

describe('ordre de la séance', () => {
  it('alterne les cours pour les nouvelles cartes, dans l’ordre du paquet', () => {
    const cards = [
      ...['a1', 'a2', 'a3', 'a4'].map((id) => mk(id, 'Cours 1')),
      ...['b1', 'b2'].map((id) => mk(id, 'Cours 2')),
      mk('c1', 'Cours 3'),
    ];
    const picked = pickNewCards(cards, 5, () => 0.999999); // presque aucun mélange
    expect(new Set(picked)).toEqual(new Set(['a1', 'b1', 'c1', 'a2', 'b2']));
  });

  it('apprentissage d’abord, puis révisions, puis nouvelles', () => {
    const cards = new Map(
      [
        mk('new', 'Cours 1'),
        mk('rev', 'Cours 2', { queue: 'review', interval: 2, due: NOW - 1 }),
        mk('learn', 'Cours 3', { queue: 'learning', step: 1, due: NOW - MINUTE }),
      ].map((c) => [c.id, c]),
    );
    const queues = { reviews: ['rev'], news: ['new'] };
    expect(pickNext(cards, queues, NOW, 20)?.id).toBe('learn');
    expect(pickNext(cards, queues, NOW, 20, 'learn')?.id).toBe('rev');
    expect(pickNext(cards, { reviews: [], news: ['new'] }, NOW, 20, 'learn')?.id).toBe('new');
  });

  it('montre en avance une carte en apprentissage quand il ne reste rien d’autre', () => {
    const cards = new Map([mk('l', 'Cours 1', { queue: 'learning', due: NOW + 10 * MINUTE })].map((c) => [c.id, c]));
    expect(pickNext(cards, { reviews: [], news: [] }, NOW, 20)?.id).toBe('l');
    expect(pickNext(cards, { reviews: [], news: [] }, NOW, 5)).toBeNull();
  });
});

describe('statistiques', () => {
  it('rétention sur 30 jours : seules les révisions comptent', () => {
    const logs = [
      log('a', 'review', { correct: true }),
      log('b', 'review', { correct: false }),
      log('c', 'review', { correct: true }),
      log('d', 'new', { correct: false }),
      log('e', 'review', { correct: false, ts: NOW - 31 * 86_400_000 }),
    ];
    const r = retention(logs, NOW);
    expect(r.total).toBe(3);
    expect(r.rate).toBeCloseTo(2 / 3);
  });

  it('prévision sur 14 jours (le retard compte pour aujourd’hui)', () => {
    const cards = [
      mk('late', 'Cours 1', { queue: 'review', due: at(2026, 11, 20, 4) }),
      mk('today', 'Cours 1', { queue: 'review', due: at(2026, 11, 27, 4) }),
      mk('tomorrow', 'Cours 1', { queue: 'review', due: at(2026, 11, 28, 4) }),
      mk('far', 'Cours 1', { queue: 'review', due: at(2027, 1, 30, 4) }),
      mk('new', 'Cours 1'),
    ];
    const f = forecast(cards, NOW, 4);
    expect(f).toHaveLength(14);
    expect(f[0].count).toBe(2);
    expect(f[1].count).toBe(1);
    expect(f.reduce((s, d) => s + d.count, 0)).toBe(3);
  });

  it('série de jours consécutifs', () => {
    const days = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-25', '2026-11-26'];
    const a = activity(days.map((day) => log('x', 'review', { day })), NOW, 4);
    expect(a.current).toBe(2); // pas encore révisé aujourd'hui : la série d'hier compte
    expect(a.best).toBe(3);
    expect(a.days).toHaveLength(18 * 7);
    expect(a.days.at(-1)!.date.getDay()).toBe(0); // la grille finit un dimanche
  });

  it('maîtrise : part des cartes à 21 jours d’intervalle ou plus', () => {
    const m = mastery([
      mk('a', 'Cours 1', { queue: 'review', interval: 21 }),
      mk('b', 'Cours 1', { queue: 'review', interval: 20 }),
      mk('c', 'Cours 2'),
      mk('d', 'Cours 2', {}, { suspended: true }),
    ]);
    expect(m[0].courses).toEqual([
      { cours: 'Cours 1', total: 2, mature: 1, ratio: 0.5 },
      { cours: 'Cours 2', total: 1, mature: 0, ratio: 0 },
    ]);
  });
});
