/**
 * Affichage d'un QCU, partagé par la séance de révision et l'entraînement libre.
 * Trois phases : question seule (rappel actif) → propositions → réponse corrigée + explication.
 */
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './components';
import { shuffle } from '../core/queue';
import type { CardRecord } from '../core/types';

export type Phase = 'question' | 'options' | 'answered';

export interface QcuState {
  id: string;
  /** Ordre d'affichage : perm[position] = indice d'origine de la proposition. */
  perm: number[];
  phase: Phase;
  /** Indice d'origine de la proposition choisie. */
  chosen: number | null;
  shownAt: number;
}

/** Nouvel affichage d'une carte : propositions mélangées à chaque passage. */
export function freshQcu(id: string, activeRecall: boolean): QcuState {
  return { id, perm: shuffle([0, 1, 2, 3]), phase: activeRecall ? 'question' : 'options', chosen: null, shownAt: Date.now() };
}

const LETTERS = ['A', 'B', 'C', 'D'];

export function QcuView({
  card,
  state,
  onChoose,
}: {
  card: CardRecord;
  state: QcuState;
  onChoose: (original: number) => void;
}) {
  const explanationRef = useRef<HTMLDivElement>(null);
  const answered = state.phase === 'answered';
  const right = answered && state.chosen === card.bonne;

  useEffect(() => {
    if (answered) explanationRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [answered]);

  return (
    <article class="qcu">
      <p class="qcu-meta muted">
        {card.matiere} · {card.cours}
        {card.flagged && (
          <span class="badge flag" title="Carte marquée">
            <Icon name="flag" size={14} /> marquée
          </span>
        )}
      </p>
      <h2 class="qcu-question">{card.question}</h2>

      {state.phase === 'question' ? (
        <p class="recall-hint muted">Cherche la réponse dans ta tête, puis affiche les propositions.</p>
      ) : (
        <ol class="options">
          {state.perm.map((orig, pos) => {
            let cls = '';
            if (answered) cls = orig === card.bonne ? 'correct' : orig === state.chosen ? 'wrong' : 'dim';
            return (
              <li key={orig}>
                <button
                  class={`option ${cls}`}
                  aria-disabled={answered}
                  onClick={() => !answered && onChoose(orig)}
                >
                  <span class="letter" aria-hidden="true">
                    {cls === 'correct' ? <Icon name="check" size={18} /> : cls === 'wrong' ? <Icon name="cross" size={18} /> : LETTERS[pos]}
                  </span>
                  <span class="option-text">
                    {card.options[orig]}
                    {cls === 'correct' && <span class="sr-only"> (bonne réponse)</span>}
                    {cls === 'wrong' && <span class="sr-only"> (ta réponse)</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {answered && (
        <div ref={explanationRef} class={`explanation ${right ? 'ok' : 'ko'}`}>
          <strong>{right ? 'Bonne réponse' : 'Mauvaise réponse'}</strong>
          <p>{card.explication || 'Pas d’explication pour cette carte.'}</p>
        </div>
      )}
    </article>
  );
}
