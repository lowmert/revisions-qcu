/**
 * Tests du planificateur. Les dates sont construites en heure locale (new Date(a, m, j, h, min)),
 * donc les tests passent quel que soit le fuseau horaire de la machine.
 */
import { describe, expect, it } from 'vitest';
import {
  JScheduler,
  Sm2Scheduler,
  jLabel,
  newCardState,
  previewRatings,
} from './scheduler';
import { DEFAULT_SCHED } from './settings';
import { MINUTE, dayOffset, studyDayKey, studyDayStart } from './time';
import { AGAIN, EASY, GOOD, HARD, type CardState } from './types';
import { describeNext } from './format';

/** Date locale (mois de 1 à 12 pour la lisibilité). */
const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

const T0 = at(2026, 11, 27, 14, 0); // vendredi 27 novembre 2026, 14 h
const noFuzz = { ...DEFAULT_SCHED, fuzzFactor: 0 };
const sm2 = new Sm2Scheduler(noFuzz);

/** Carte en révision avec un intervalle et une facilité donnés. */
const reviewCard = (interval: number, ease = 2.5, extra: Partial<CardState> = {}): CardState => ({
  ...newCardState(),
  queue: 'review',
  interval,
  ease,
  reps: 5,
  due: T0,
  lastReview: T0 - interval * 86_400_000,
  ...extra,
});

describe('SM-2 — nouvelles cartes', () => {
  it('nouvelle carte notée Correct deux fois de suite : 10 min, puis 1 jour', () => {
    const s1 = sm2.answer(newCardState(), GOOD, T0);
    expect(s1.queue).toBe('learning');
    expect(s1.step).toBe(1);
    expect(s1.due).toBe(T0 + 10 * MINUTE);

    const t1 = T0 + 10 * MINUTE;
    const s2 = sm2.answer(s1, GOOD, t1);
    expect(s2.queue).toBe('review');
    expect(s2.interval).toBe(1);
    expect(s2.ease).toBe(2.5);
    expect(s2.due).toBe(at(2026, 11, 28, 4)); // demain, à 4 h
    expect(s2.reps).toBe(2);
    expect(s2.lapses).toBe(0);
  });

  it('À revoir sur une carte nouvelle : étape de 1 min, pas compté comme oubli', () => {
    const s = sm2.answer(newCardState(), AGAIN, T0);
    expect(s.queue).toBe('learning');
    expect(s.step).toBe(0);
    expect(s.due).toBe(T0 + MINUTE);
    expect(s.lapses).toBe(0);
  });

  it('Difficile à la première étape : moyenne des deux premières étapes (5,5 min)', () => {
    const s = sm2.answer(newCardState(), HARD, T0);
    expect(s.queue).toBe('learning');
    expect(s.due).toBe(T0 + 5.5 * MINUTE);
    expect(describeNext(s, T0)).toBe('6 min');
  });

  it('Facile sur une carte nouvelle : 4 jours directement', () => {
    const s = sm2.answer(newCardState(), EASY, T0);
    expect(s.queue).toBe('review');
    expect(s.interval).toBe(4);
    expect(s.ease).toBe(2.5);
    expect(s.due).toBe(at(2026, 12, 1, 4));
  });
});

describe('SM-2 — cartes en révision', () => {
  it('Correct : intervalle × facilité', () => {
    const s = sm2.answer(reviewCard(10), GOOD, T0);
    expect(s.interval).toBe(25);
    expect(s.ease).toBe(2.5);
  });

  it('Difficile : intervalle × 1,2 et facilité −15 %', () => {
    const s = sm2.answer(reviewCard(10), HARD, T0);
    expect(s.interval).toBe(12);
    expect(s.ease).toBe(2.35);
  });

  it('Facile : intervalle × facilité × 1,3 et facilité +15 %', () => {
    const s = sm2.answer(reviewCard(10), EASY, T0);
    expect(s.interval).toBe(33); // 10 × 2,5 × 1,3 = 32,5 → 33
    expect(s.ease).toBe(2.65);
  });

  it('échec après trois révisions réussies', () => {
    // Apprentissage : Correct, Correct → révision à 1 jour.
    let s = sm2.answer(newCardState(), GOOD, T0);
    s = sm2.answer(s, GOOD, T0 + 10 * MINUTE);
    expect(s.interval).toBe(1);

    // Trois révisions réussies, chacune faite le jour où la carte est due.
    const intervals: number[] = [];
    for (let i = 0; i < 3; i++) {
      s = sm2.answer(s, GOOD, s.due + 6 * 3_600_000);
      intervals.push(s.interval);
    }
    expect(intervals).toEqual([3, 8, 20]); // 1×2,5 → 3 ; 3×2,5 → 8 ; 8×2,5 → 20

    // Oubli : facilité −20 %, réapprentissage de 10 min, compteur d'échecs +1.
    const tFail = s.due + 6 * 3_600_000;
    const failed = sm2.answer(s, AGAIN, tFail);
    expect(failed.queue).toBe('relearning');
    expect(failed.step).toBe(0);
    expect(failed.due).toBe(tFail + 10 * MINUTE);
    expect(failed.ease).toBe(2.3);
    expect(failed.lapses).toBe(1);
    expect(failed.leech).toBe(false);

    // Réapprentissage réussi : la carte repart avec un intervalle de 1 jour.
    const relearned = sm2.answer(failed, GOOD, tFail + 10 * MINUTE);
    expect(relearned.queue).toBe('review');
    expect(relearned.interval).toBe(1);
    expect(relearned.ease).toBe(2.3);
    expect(dayOffset(relearned.due, tFail, 4)).toBe(1);
  });

  it('À revoir pendant le réapprentissage : retour à la première étape, sans nouvel échec compté', () => {
    const failed = sm2.answer(reviewCard(20), AGAIN, T0);
    const again = sm2.answer(failed, AGAIN, T0 + 10 * MINUTE);
    expect(again.queue).toBe('relearning');
    expect(again.lapses).toBe(1);
    expect(again.ease).toBe(2.3);
  });

  it('la facilité ne descend jamais sous 130 %', () => {
    expect(sm2.answer(reviewCard(10, 1.35), AGAIN, T0).ease).toBe(1.3);
    expect(sm2.answer(reviewCard(10, 1.3), HARD, T0).ease).toBe(1.3);
  });

  it("plafond d'intervalle : 365 jours", () => {
    const card = reviewCard(300);
    expect(sm2.answer(card, HARD, T0).interval).toBe(360);
    expect(sm2.answer(card, GOOD, T0).interval).toBe(365);
    expect(sm2.answer(card, EASY, T0).interval).toBe(365);
    expect(sm2.answer(reviewCard(365), HARD, T0).interval).toBe(365);
  });

  it('Difficile < Correct < Facile, même sur de petits intervalles', () => {
    const p = previewRatings(sm2, reviewCard(1, 1.3), T0);
    expect(p[HARD].interval).toBe(2);
    expect(p[GOOD].interval).toBe(3);
    expect(p[EASY].interval).toBe(4);
  });

  it('carte sangsue au 8e échec', () => {
    const seventh = sm2.answer(reviewCard(5, 1.3, { lapses: 6 }), AGAIN, T0);
    expect(seventh.lapses).toBe(7);
    expect(seventh.leech).toBe(false);
    const eighth = sm2.answer(reviewCard(5, 1.3, { lapses: 7 }), AGAIN, T0);
    expect(eighth.lapses).toBe(8);
    expect(eighth.leech).toBe(true);
  });
});

describe('SM-2 — aléa sur les intervalles', () => {
  const fuzzy = new Sm2Scheduler(DEFAULT_SCHED);

  it('reste dans ±5 % au-delà de 2 jours', () => {
    const seen = new Set<number>();
    for (let i = 0; i <= 100; i++) {
      const r = i / 100;
      const s = fuzzy.answer(reviewCard(20), GOOD, T0, () => r); // 20 × 2,5 = 50 j
      expect(s.interval).toBeGreaterThanOrEqual(47);
      expect(s.interval).toBeLessThanOrEqual(53);
      seen.add(s.interval);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('ne touche pas les intervalles de 2 jours ou moins', () => {
    const learning: CardState = { ...newCardState(), queue: 'learning', step: 1 };
    expect(fuzzy.answer(learning, GOOD, T0, () => 0).interval).toBe(1);
    expect(fuzzy.answer(reviewCard(1, 1.3), HARD, T0, () => 1).interval).toBe(2);
  });

  it("l'aperçu sous les boutons correspond à la note sans aléa", () => {
    const card = reviewCard(20);
    const p = previewRatings(fuzzy, card, T0);
    expect(p[GOOD].interval).toBe(50);
    expect(describeNext(p[AGAIN], T0)).toBe('10 min');
    expect(describeNext(p[GOOD], T0)).toBe('1,7 mois');
  });
});

describe('Changement de jour à 4 h du matin', () => {
  it('avant 4 h, on est encore la veille', () => {
    expect(studyDayKey(at(2026, 11, 28, 3, 59), 4)).toBe('2026-11-27');
    expect(studyDayKey(at(2026, 11, 28, 4, 0), 4)).toBe('2026-11-28');
    expect(studyDayKey(at(2026, 11, 28, 0, 30), 4)).toBe('2026-11-27');
    expect(studyDayStart(at(2026, 11, 28, 2), 4)).toBe(at(2026, 11, 27, 4));
  });

  it("une carte à 1 jour révisée à 23 h 30 ou à 2 h 30 (même jour d'étude) est due le lendemain à 4 h", () => {
    const learning: CardState = { ...newCardState(), queue: 'learning', step: 1 };
    const late = sm2.answer(learning, GOOD, at(2026, 11, 27, 23, 30));
    const night = sm2.answer(learning, GOOD, at(2026, 11, 28, 2, 30));
    expect(late.due).toBe(at(2026, 11, 28, 4));
    expect(night.due).toBe(at(2026, 11, 28, 4));
    // Pas encore due à 3 h 59, due à 4 h.
    expect(late.due <= at(2026, 11, 28, 3, 59)).toBe(false);
    expect(late.due <= at(2026, 11, 28, 4, 0)).toBe(true);
  });

  it("respecte l'heure locale lors du passage à l'heure d'été", () => {
    const learning: CardState = { ...newCardState(), queue: 'learning', step: 1 };
    const s = sm2.answer(learning, GOOD, at(2027, 3, 27, 10));
    expect(s.due).toBe(at(2027, 3, 28, 4));
    expect(dayOffset(s.due, at(2027, 3, 27, 10), 4)).toBe(1);
  });
});

describe('Méthode des J', () => {
  const j = new JScheduler(DEFAULT_SCHED);

  it('enchaîne J1, J3, J7, J14, J30 puis tous les 30 jours', () => {
    const j0 = at(2026, 11, 27, 14);
    let s = j.answer(newCardState(), GOOD, j0);
    const milestones: number[] = [];
    const labels: string[] = [];
    for (let i = 0; i < 6; i++) {
      milestones.push(dayOffset(s.due, j0, 4));
      labels.push(jLabel(s.jStep, DEFAULT_SCHED));
      s = j.answer(s, GOOD, s.due + 6 * 3_600_000); // révision faite le jour prévu
    }
    expect(milestones).toEqual([1, 3, 7, 14, 30, 60]);
    expect(labels).toEqual(['J1', 'J3', 'J7', 'J14', 'J30', 'J30+']);
  });

  it('une erreur fait repartir la carte à J1', () => {
    const j0 = at(2026, 11, 27, 14);
    let s = j.answer(newCardState(), GOOD, j0); // → J1
    s = j.answer(s, GOOD, s.due + 3_600_000); // → J3
    s = j.answer(s, GOOD, s.due + 3_600_000); // → J7
    expect(jLabel(s.jStep, DEFAULT_SCHED)).toBe('J7');

    const tFail = s.due + 3_600_000;
    const failed = j.answer(s, AGAIN, tFail);
    expect(failed.queue).toBe('review');
    expect(jLabel(failed.jStep, DEFAULT_SCHED)).toBe('J1');
    expect(failed.interval).toBe(1);
    expect(dayOffset(failed.due, tFail, 4)).toBe(1);
    expect(failed.lapses).toBe(1);

    const next = j.answer(failed, GOOD, failed.due + 3_600_000);
    expect(jLabel(next.jStep, DEFAULT_SCHED)).toBe('J3');
    expect(next.interval).toBe(2);
  });

  it('Difficile, Correct et Facile donnent le même palier, sans toucher à la facilité', () => {
    const card: CardState = { ...reviewCard(2, 2.5), jStep: 1 };
    const p = previewRatings(j, card, T0);
    expect(p[HARD]).toEqual(p[GOOD]);
    expect(p[EASY]).toEqual(p[GOOD]);
    expect(p[GOOD].interval).toBe(4); // J3 → J7
    expect(p[GOOD].ease).toBe(2.5);
  });

  it('une carte nouvelle ratée part aussi à J1, sans compter un échec', () => {
    const s = j.answer(newCardState(), AGAIN, T0);
    expect(s.interval).toBe(1);
    expect(s.lapses).toBe(0);
  });

  it("une carte venant de SM-2 est placée au palier correspondant à son intervalle", () => {
    const s = j.answer(reviewCard(10), GOOD, T0); // 10 j ≥ J7 → prochain palier J14 (+7 j)
    expect(jLabel(s.jStep, DEFAULT_SCHED)).toBe('J14');
    expect(s.interval).toBe(7);
  });

  it('signale aussi les sangsues', () => {
    const s = j.answer({ ...reviewCard(3), jStep: 2, lapses: 7 }, AGAIN, T0);
    expect(s.leech).toBe(true);
  });
});
