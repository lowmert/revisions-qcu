/**
 * Entraînement libre : aucun effet sur la planification ni sur les statistiques.
 * Au choix : un cours, une matière, mes erreurs récentes ou mes cartes marquées.
 */
import { useEffect, useState } from 'preact/hooks';
import { db } from '../../data/db';
import { getSettings, recentErrorIds } from '../../data/repo';
import { vibrate } from '../../data/device';
import { naturalCompare, shuffle } from '../../core/queue';
import { formatPercent, plural } from '../../core/format';
import type { AppSettings, CardRecord } from '../../core/types';
import { Empty, Header, Icon, Loading, Section } from '../components';
import { QcuView, freshQcu, type QcuState } from '../Qcu';
import { go, href, useLive } from '../lib';

/* --------------------------------------- choix du thème --------------------------------------- */

export function PracticeSetup() {
  const data = useLive(async () => {
    const cards = (await db.cards.toArray()).filter((c) => !c.suspended);
    const errors = await recentErrorIds(Date.now());
    const bySubject = new Map<string, Map<string, number>>();
    for (const c of cards) {
      const m = bySubject.get(c.matiere) ?? new Map<string, number>();
      m.set(c.cours, (m.get(c.cours) ?? 0) + 1);
      bySubject.set(c.matiere, m);
    }
    return {
      total: cards.length,
      errors: cards.filter((c) => errors.has(c.id)).length,
      flagged: cards.filter((c) => c.flagged).length,
      subjects: [...bySubject.entries()]
        .sort(([a], [b]) => naturalCompare(a, b))
        .map(([matiere, courses]) => ({
          matiere,
          total: [...courses.values()].reduce((s, n) => s + n, 0),
          courses: [...courses.entries()].sort(([a], [b]) => naturalCompare(a, b)),
        })),
    };
  });

  if (!data) return <Loading />;

  return (
    <div class="page">
      <Header title="S’entraîner" subtitle="Sans effet sur la planification de tes révisions." />
      {data.total === 0 ? (
        <Empty title="Aucune carte">
          <a class="btn primary" href={href('/importer')}>
            Importer un paquet
          </a>
        </Empty>
      ) : (
        <>
          <Section title="Ciblé">
            <ul class="list">
              <li>
                <a
                  class={`list-item${data.errors ? '' : ' idle'}`}
                  href={href('/entrainement/seance', { mode: 'erreurs' })}
                >
                  <Icon name="alert" />
                  <span class="list-text">
                    <span>Mes erreurs récentes</span>
                    <small class="muted">{plural(data.errors, 'carte')} ratée(s) ces 14 derniers jours</small>
                  </span>
                  <Icon name="chevron" />
                </a>
              </li>
              <li>
                <a
                  class={`list-item${data.flagged ? '' : ' idle'}`}
                  href={href('/entrainement/seance', { mode: 'marquees' })}
                >
                  <Icon name="flag" />
                  <span class="list-text">
                    <span>Cartes marquées</span>
                    <small class="muted">{plural(data.flagged, 'carte')}</small>
                  </span>
                  <Icon name="chevron" />
                </a>
              </li>
            </ul>
          </Section>

          {data.subjects.map((s) => (
            <Section title={s.matiere} key={s.matiere}>
              <ul class="list">
                <li>
                  <a class="list-item" href={href('/entrainement/seance', { m: s.matiere })}>
                    <span class="list-text">
                      <strong>Toute la matière</strong>
                      <small class="muted">{plural(s.total, 'carte')}</small>
                    </span>
                    <Icon name="chevron" />
                  </a>
                </li>
                {s.courses.map(([cours, n]) => (
                  <li key={cours}>
                    <a class="list-item" href={href('/entrainement/seance', { m: s.matiere, c: cours })}>
                      <span class="list-text">
                        <span>{cours}</span>
                        <small class="muted">{plural(n, 'carte')}</small>
                      </span>
                      <Icon name="chevron" />
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
          ))}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------ séance ------------------------------------------ */

interface PracticeState {
  settings: AppSettings;
  cards: Map<string, CardRecord>;
  order: string[];
  index: number;
  cur: QcuState | null;
  correct: number;
  mistakes: string[];
}

export function Practice({ params }: { params: URLSearchParams }) {
  const matiere = params.get('m') || undefined;
  const cours = params.get('c') || undefined;
  const mode = params.get('mode') || undefined;
  const [s, setS] = useState<PracticeState | null>(null);

  useEffect(() => {
    (async () => {
      const settings = await getSettings();
      let cards = (await db.cards.toArray()).filter((c) => !c.suspended);
      if (mode === 'erreurs') {
        const errors = await recentErrorIds(Date.now());
        cards = cards.filter((c) => errors.has(c.id));
      } else if (mode === 'marquees') {
        cards = cards.filter((c) => c.flagged);
      } else {
        cards = cards.filter((c) => (!matiere || c.matiere === matiere) && (!cours || c.cours === cours));
      }
      setS(start(settings, new Map(cards.map((c) => [c.id, c])), [...cards.map((c) => c.id)]));
    })();
  }, [matiere, cours, mode]);

  const title =
    mode === 'erreurs' ? 'Mes erreurs récentes' : mode === 'marquees' ? 'Cartes marquées' : cours ?? matiere ?? 'Entraînement';

  if (!s) return <Loading />;
  if (s.order.length === 0) {
    return (
      <div class="page">
        <Header title={title} back="/entrainement" />
        <Empty title="Aucune carte à travailler ici">
          <a class="btn secondary" href={href('/entrainement')}>
            Choisir autre chose
          </a>
        </Empty>
      </div>
    );
  }

  if (!s.cur) {
    const total = s.order.length;
    return (
      <div class="page session-end">
        <div class="end-top">
          <button class="icon-btn" aria-label="Fermer" onClick={() => go('/entrainement')}>
            <Icon name="close" />
          </button>
        </div>
        <h1 class="end-title">Entraînement terminé</h1>
        <p class="muted center">{title}</p>
        <div class="tiles">
          <div class="tile">
            <span class="tile-label">Score</span>
            <span class="tile-value">
              {s.correct} / {total}
            </span>
          </div>
          <div class="tile">
            <span class="tile-label">Réussite</span>
            <span class="tile-value">{formatPercent(s.correct / total)}</span>
          </div>
        </div>
        <div class="stack">
          {s.mistakes.length > 0 && (
            <button class="btn primary big" onClick={() => setS(start(s.settings, s.cards, s.mistakes))}>
              Recommencer mes {plural(s.mistakes.length, 'erreur')}
            </button>
          )}
          <button class="btn secondary" onClick={() => setS(start(s.settings, s.cards, s.order))}>
            Tout recommencer
          </button>
          <a class="btn secondary" href={href('/entrainement')}>
            Terminer
          </a>
        </div>
      </div>
    );
  }

  const cur = s.cur;
  const card = s.cards.get(cur.id)!;

  function choose(orig: number) {
    if (!s || !s.cur || s.cur.phase === 'answered') return;
    const right = orig === card.bonne;
    if (s.settings.vibration) vibrate(right ? 20 : [40, 60, 40]);
    setS({
      ...s,
      cur: { ...s.cur, phase: 'answered', chosen: orig },
      correct: s.correct + (right ? 1 : 0),
      mistakes: right ? s.mistakes : [...s.mistakes, card.id],
    });
  }

  function next() {
    if (!s) return;
    const index = s.index + 1;
    setS({
      ...s,
      index,
      cur: index < s.order.length ? freshQcu(s.order[index], s.settings.activeRecall) : null,
    });
  }

  return (
    <div class="session">
      <div class="session-top">
        <button class="icon-btn" aria-label="Quitter l’entraînement" onClick={() => go('/entrainement')}>
          <Icon name="close" />
        </button>
        <span class="progress-text">
          {s.index + 1} / {s.order.length}
          <small class="muted"> · entraînement libre</small>
        </span>
        <span class="icon-btn-spacer" />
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
        {cur.phase === 'answered' && (
          <button class="btn primary big" onClick={next}>
            {s.index + 1 < s.order.length ? 'Suivante' : 'Voir le score'}
          </button>
        )}
      </div>
    </div>
  );
}

function start(settings: AppSettings, cards: Map<string, CardRecord>, ids: string[]): PracticeState {
  const order = shuffle(ids);
  return {
    settings,
    cards,
    order,
    index: 0,
    cur: order.length ? freshQcu(order[0], settings.activeRecall) : null,
    correct: 0,
    mistakes: [],
  };
}
