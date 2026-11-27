/**
 * Séance de révision (avec effet sur la planification).
 * Mauvaise réponse → « À revoir » automatiquement ; bonne réponse → Difficile / Correct / Facile.
 * Chaque note est enregistrée tout de suite : quitter la séance ne fait rien perdre.
 */
import { useEffect, useState } from 'preact/hooks';
import { db } from '../../data/db';
import { getSettings, recordAnswer, todayLogs, undoAnswer } from '../../data/repo';
import { vibrate } from '../../data/device';
import {
  buildSession,
  countToday,
  inScope,
  laterToday,
  pickNext,
  type CardSource,
  type DueCounts,
  type SessionQueues,
} from '../../core/queue';
import { jLabel, previewRatings, schedulerFor } from '../../core/scheduler';
import { describeNext, formatDelay, formatDuration, formatPercent, plural } from '../../core/format';
import { addDays, studyDayKey, studyDayStart } from '../../core/time';
import {
  AGAIN,
  EASY,
  GOOD,
  HARD,
  type AppSettings,
  type CardRecord,
  type CardState,
  type Rating,
  type ReviewLog,
} from '../../core/types';
import { Counts, Icon, Loading } from '../components';
import { QcuView, freshQcu, type QcuState } from '../Qcu';
import { go, href, toast } from '../lib';

/** Temps maximal compté par carte (si on laisse l'app ouverte sans rien faire). */
const MAX_CARD_TIME = 120_000;

interface Current extends QcuState {
  source: CardSource;
}

interface SessionStats {
  answers: number;
  correct: number;
  seen: string[];
  timeMs: number;
  leeches: string[];
}

interface UndoEntry {
  before: CardRecord;
  logId: number;
  queues: SessionQueues;
  stats: SessionStats;
  lastId?: string;
  cur: Current;
}

interface Session {
  settings: AppSettings;
  /** Toutes les cartes de la portée (matière / cours), tenues à jour au fil des réponses. */
  cards: Map<string, CardRecord>;
  queues: SessionQueues;
  cur: Current | null;
  lastId?: string;
  stats: SessionStats;
  undo: UndoEntry[];
  startedEmpty: boolean;
}

const emptyStats = (): SessionStats => ({ answers: 0, correct: 0, seen: [], timeMs: 0, leeches: [] });

/** Passe à la carte suivante (ou termine la séance). */
function advance(s: Session, now: number): Session {
  const pick = pickNext(s.cards, s.queues, now, s.settings.learnAheadMinutes, s.lastId);
  if (!pick) return { ...s, cur: null };
  return {
    ...s,
    queues: {
      reviews: s.queues.reviews.filter((id) => id !== pick.id),
      news: s.queues.news.filter((id) => id !== pick.id),
    },
    cur: { ...freshQcu(pick.id, s.settings.activeRecall), source: pick.source },
  };
}

export function Review({ params }: { params: URLSearchParams }) {
  const matiere = params.get('m') || undefined;
  const cours = params.get('c') || undefined;
  const [s, setS] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const settings = await getSettings();
      const now = Date.now();
      const cards = (await db.cards.toArray()).filter(inScope({ matiere, cours }));
      const done = countToday(await todayLogs(now, settings.sched.dayStartHour));
      const base: Session = {
        settings,
        cards: new Map(cards.map((c) => [c.id, c])),
        queues: buildSession(cards, now, settings, done),
        cur: null,
        stats: emptyStats(),
        undo: [],
        startedEmpty: false,
      };
      const first = advance(base, now);
      if (!cancelled) setS({ ...first, startedEmpty: first.cur === null });
    })();
    return () => {
      cancelled = true;
    };
  }, [matiere, cours]);

  if (!s) return <Loading />;
  if (!s.cur) {
    const resume = () => {
      const next = advance(s, Date.now());
      if (!next.cur) toast('Pas encore : reviens dans quelques minutes.');
      setS(next);
    };
    return <SessionEnd s={s} onContinue={resume} scope={{ matiere, cours }} />;
  }

  const cur = s.cur;
  const card = s.cards.get(cur.id)!;
  const scheduler = schedulerFor(card.matiere, s.settings);
  const initialPhase = s.settings.activeRecall ? 'question' : 'options';

  function choose(orig: number) {
    if (!s || !s.cur || s.cur.phase === 'answered') return;
    if (s.settings.vibration) vibrate(orig === card.bonne ? 20 : [40, 60, 40]);
    setS({ ...s, cur: { ...s.cur, phase: 'answered', chosen: orig } });
  }

  async function rate(rating: Rating) {
    if (!s || !s.cur || busy) return;
    setBusy(true);
    try {
      const now = Date.now();
      const sched = scheduler.answer(card.sched, rating, now);
      const updated: CardRecord = { ...card, sched };
      const correct = cur.chosen === card.bonne;
      const durationMs = Math.min(MAX_CARD_TIME, now - cur.shownAt);
      const log: ReviewLog = {
        cardId: card.id,
        matiere: card.matiere,
        cours: card.cours,
        ts: now,
        day: studyDayKey(now, s.settings.sched.dayStartHour),
        rating,
        correct,
        queueBefore: card.sched.queue,
        intervalBefore: card.sched.interval,
        intervalAfter: sched.interval,
        easeAfter: sched.ease,
        durationMs,
        scheduler: scheduler.kind,
      };
      const logId = await recordAnswer(updated, log);

      const becameLeech = sched.leech && !card.sched.leech;
      if (becameLeech) {
        toast(
          `Carte « sangsue » : ratée ${sched.lapses} fois. Reformule-la ou retravaille ce point du cours.`,
          { tone: 'warn', duration: 8000 },
        );
      }
      const stats: SessionStats = {
        answers: s.stats.answers + 1,
        correct: s.stats.correct + (correct ? 1 : 0),
        seen: s.stats.seen.includes(card.id) ? s.stats.seen : [...s.stats.seen, card.id],
        timeMs: s.stats.timeMs + durationMs,
        leeches: becameLeech ? [...s.stats.leeches, card.id] : s.stats.leeches,
      };
      const entry: UndoEntry = { before: card, logId, queues: s.queues, stats: s.stats, lastId: s.lastId, cur };
      const cards = new Map(s.cards).set(card.id, updated);
      setS(advance({ ...s, cards, stats, lastId: card.id, undo: [...s.undo.slice(-49), entry] }, now));
    } catch (e) {
      console.error(e);
      toast('Impossible d’enregistrer la réponse. Réessaie.', { tone: 'warn' });
    } finally {
      setBusy(false);
    }
  }

  /** Annuler : d'abord le choix affiché à l'écran, sinon la dernière réponse notée. */
  async function undo() {
    if (!s || busy) return;
    if (s.cur && s.cur.phase === 'answered') {
      setS({ ...s, cur: { ...s.cur, phase: initialPhase, chosen: null } });
      return;
    }
    const entry = s.undo.at(-1);
    if (!entry) return;
    setBusy(true);
    try {
      await undoAnswer(entry.before, entry.logId);
      setS({
        ...s,
        cards: new Map(s.cards).set(entry.before.id, entry.before),
        queues: entry.queues,
        stats: entry.stats,
        lastId: entry.lastId,
        undo: s.undo.slice(0, -1),
        cur: { ...entry.cur, phase: initialPhase, chosen: null, shownAt: Date.now() },
      });
      toast('Dernière réponse annulée.');
    } finally {
      setBusy(false);
    }
  }

  const renderNow = Date.now();
  const canUndo = cur.phase === 'answered' || s.undo.length > 0;
  const remaining = remainingCounts(s);
  const answered = cur.phase === 'answered';
  const right = answered && cur.chosen === card.bonne;

  return (
    <div class="session">
      <div class="session-top">
        <button class="icon-btn" aria-label="Quitter la séance" onClick={() => go('/')}>
          <Icon name="close" />
        </button>
        <Counts counts={remaining} />
        <button class="icon-btn" aria-label="Annuler la dernière réponse" disabled={!canUndo || busy} onClick={undo}>
          <Icon name="undo" />
        </button>
      </div>

      <div class="session-body">
        <QcuView card={card} state={cur} onChoose={choose} />
      </div>

      <div class="session-bottom">
        {cur.phase === 'question' && (
          <button class="btn primary big" onClick={() => setS({ ...s, cur: { ...cur, phase: 'options' } })}>
            Voir les propositions
          </button>
        )}
        {cur.phase === 'options' && <p class="bottom-hint muted">Touche la proposition que tu penses juste.</p>}
        {answered && (
          <RatingBar
            right={right}
            now={renderNow}
            preview={previewRatings(scheduler, card.sched, renderNow)}
            jMode={scheduler.kind === 'j'}
            settings={s.settings}
            disabled={busy}
            onRate={rate}
          />
        )}
      </div>
    </div>
  );
}

/** Ce qu'il reste dans la séance (hors carte affichée). */
function remainingCounts(s: Session): DueCounts {
  const end = addDays(studyDayStart(Date.now(), s.settings.sched.dayStartHour), 1);
  let learning = 0;
  for (const c of s.cards.values()) {
    if (c.id === s.cur?.id || c.suspended) continue;
    if ((c.sched.queue === 'learning' || c.sched.queue === 'relearning') && c.sched.due < end) learning++;
  }
  return { new: s.queues.news.length, learning, review: s.queues.reviews.length };
}

/** Boutons de note, avec sous chacun le délai avant la prochaine révision (comme dans Anki). */
function RatingBar({
  right,
  now,
  preview,
  jMode,
  settings,
  disabled,
  onRate,
}: {
  right: boolean;
  /** Même instant que celui de l'aperçu, pour que « 10 min » ne s'affiche pas « 9 min ». */
  now: number;
  preview: Record<Rating, CardState>;
  jMode: boolean;
  settings: AppSettings;
  disabled: boolean;
  onRate: (r: Rating) => void;
}) {
  const when = (r: Rating) => describeNext(preview[r], now);

  if (jMode) {
    const r = right ? GOOD : AGAIN;
    return (
      <div class="ratings one">
        <button class={`rate ${right ? 'good' : 'again'}`} disabled={disabled} onClick={() => onRate(r)}>
          <span class="rate-label">Continuer</span>
          <span class="rate-when">
            Méthode des J : {jLabel(preview[r].jStep, settings.sched)} · {when(r)}
          </span>
        </button>
      </div>
    );
  }

  if (!right) {
    return (
      <div class="ratings one">
        <button class="rate again" disabled={disabled} onClick={() => onRate(AGAIN)}>
          <span class="rate-label">Continuer</span>
          <span class="rate-when">À revoir · {when(AGAIN)}</span>
        </button>
      </div>
    );
  }

  const buttons: { r: Rating; cls: string; label: string; hint: string }[] = [
    { r: HARD, cls: 'hard', label: 'Difficile', hint: 'j’ai hésité' },
    { r: GOOD, cls: 'good', label: 'Correct', hint: 'je savais' },
    { r: EASY, cls: 'easy', label: 'Facile', hint: 'évident' },
  ];
  return (
    <div class="ratings three">
      {buttons.map((b) => (
        <button key={b.r} class={`rate ${b.cls}`} disabled={disabled} onClick={() => onRate(b.r)}>
          <span class="rate-label">{b.label}</span>
          <span class="rate-hint">{b.hint}</span>
          <span class="rate-when">{when(b.r)}</span>
        </button>
      ))}
    </div>
  );
}

/** Écran de fin : cartes vues, taux de réussite, temps passé, sangsues détectées. */
function SessionEnd({
  s,
  onContinue,
  scope,
}: {
  s: Session;
  onContinue: () => void;
  scope: { matiere?: string; cours?: string };
}) {
  const now = Date.now();
  const later = laterToday(s.cards, now, s.settings.sched.dayStartHour);
  const scopeLabel = [scope.matiere, scope.cours].filter(Boolean).join(' · ');
  const newLeft = [...s.cards.values()].filter((c) => !c.suspended && c.sched.queue === 'new').length;

  return (
    <div class="page session-end">
      <div class="end-top">
        <button class="icon-btn" aria-label="Fermer" onClick={() => go('/')}>
          <Icon name="close" />
        </button>
      </div>

      {s.stats.answers === 0 ? (
        <div class="empty">
          <h2>Rien à réviser pour l’instant</h2>
          {scopeLabel && <p class="muted">{scopeLabel}</p>}
          <p class="muted">Toutes les cartes prévues aujourd’hui ont été vues.</p>
          {newLeft > 0 && (
            <p class="muted">
              {plural(newLeft, 'nouvelle carte attend', 'nouvelles cartes attendent')}, mais la limite de{' '}
              {plural(s.settings.newPerDay, 'nouvelle carte', 'nouvelles cartes')} par jour est atteinte. Tu peux la changer dans les
              réglages, ou t’entraîner librement.
            </p>
          )}
        </div>
      ) : (
        <>
          <h1 class="end-title">Séance terminée</h1>
          {scopeLabel && <p class="muted center">{scopeLabel}</p>}
          <div class="tiles">
            <div class="tile">
              <span class="tile-label">Cartes vues</span>
              <span class="tile-value">{s.stats.seen.length}</span>
            </div>
            <div class="tile">
              <span class="tile-label">Réussite</span>
              <span class="tile-value">{formatPercent(s.stats.correct / s.stats.answers)}</span>
              <span class="tile-sub muted">
                {s.stats.correct} / {plural(s.stats.answers, 'réponse')}
              </span>
            </div>
            <div class="tile">
              <span class="tile-label">Temps passé</span>
              <span class="tile-value">{formatDuration(s.stats.timeMs)}</span>
            </div>
          </div>

          <section class="section">
            <h2 class="section-title">Sangsues détectées</h2>
            {s.stats.leeches.length === 0 ? (
              <p class="muted">Aucune.</p>
            ) : (
              <ul class="list">
                {s.stats.leeches.map((id) => {
                  const c = s.cards.get(id);
                  return (
                    <li key={id}>
                      <a class="list-item" href={href('/carte', { id })}>
                        <Icon name="alert" />
                        <span class="list-text">
                          <span class="clamp-2">{c?.question ?? id}</span>
                          <small class="muted">À reformuler ou à retravailler dans le cours</small>
                        </span>
                        <Icon name="chevron" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {later.count > 0 && later.next && (
        <div class="notice">
          <p>
            {plural(later.count, 'carte')} en apprentissage
            {later.count > 1 ? ' reviendront' : ' reviendra'} dans {formatDelay(later.next - now)}.
          </p>
          <button class="btn secondary" onClick={onContinue}>
            Vérifier maintenant
          </button>
        </div>
      )}

      <div class="stack">
        <a class="btn primary big" href={href('/')}>
          Retour à l’accueil
        </a>
        <a class="btn secondary" href={href('/entrainement/seance', { mode: 'erreurs' })}>
          S’entraîner sur mes erreurs récentes
        </a>
      </div>
    </div>
  );
}
