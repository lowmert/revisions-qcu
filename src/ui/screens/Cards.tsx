/** Cartes : recherche et filtres, fiche d'une carte (suspendre, marquer…), éditeur. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { db } from '../../data/db';
import { deleteCard, getSettings, importContents, newCardId, patchCard, resetCard } from '../../data/repo';
import { naturalCompare } from '../../core/queue';
import { jLabel } from '../../core/scheduler';
import { formatDate, formatDays, formatDelay, formatPercent, plural } from '../../core/format';
import { dayOffset } from '../../core/time';
import { MATURE_DAYS } from '../../core/stats';
import { validateCard } from '../../core/validate';
import type { CardRecord, CardState } from '../../core/types';
import { Empty, Header, Icon, Loading, Section } from '../components';
import { go, goBack, href, normalize, replaceRoute, toast, useLive } from '../lib';

/* ------------------------------------------ libellés ------------------------------------------ */

const QUEUE_LABEL: Record<CardState['queue'], string> = {
  new: 'Nouvelle',
  learning: 'En apprentissage',
  review: 'En révision',
  relearning: 'Réapprentissage',
};

/** « à revoir maintenant », « dans 10 min », « demain », « dans 12 j ». */
function dueText(s: CardState, now: number, hour: number): string {
  if (s.queue === 'new') return '';
  if (s.due <= now) return 'à revoir maintenant';
  if (s.queue !== 'review') return `dans ${formatDelay(s.due - now)}`;
  const d = dayOffset(s.due, now, hour);
  return d === 1 ? 'demain' : `dans ${d} j`;
}

const STATES = [
  ['', 'Tous les états'],
  ['nouvelle', 'Nouvelles'],
  ['apprentissage', 'En apprentissage'],
  ['revision', 'En révision'],
  ['maitrisee', `Maîtrisées (${MATURE_DAYS} j et +)`],
  ['suspendue', 'Suspendues'],
  ['marquee', 'Marquées'],
  ['sangsue', 'Sangsues'],
] as const;

function matchState(c: CardRecord, state: string): boolean {
  switch (state) {
    case 'nouvelle':
      return c.sched.queue === 'new';
    case 'apprentissage':
      return c.sched.queue === 'learning' || c.sched.queue === 'relearning';
    case 'revision':
      return c.sched.queue === 'review';
    case 'maitrisee':
      return c.sched.queue === 'review' && c.sched.interval >= MATURE_DAYS;
    case 'suspendue':
      return c.suspended;
    case 'marquee':
      return c.flagged;
    case 'sangsue':
      return c.sched.leech;
    default:
      return true;
  }
}

/* ------------------------------------------ liste ------------------------------------------ */

export function Browse({ params }: { params: URLSearchParams }) {
  const [q, setQ] = useState(params.get('q') ?? '');
  const [m, setM] = useState(params.get('m') ?? '');
  const [c, setC] = useState(params.get('c') ?? '');
  const [etat, setEtat] = useState(params.get('etat') ?? '');
  const [limit, setLimit] = useState(100);
  const data = useLive(async () => ({ cards: await db.cards.toArray(), settings: await getSettings() }));

  // Les filtres sont gardés dans l'adresse : en revenant d'une carte, on retrouve la même liste.
  useEffect(() => replaceRoute('/cartes', { q, m, c, etat }), [q, m, c, etat]);

  const subjects = useMemo(
    () => [...new Set((data?.cards ?? []).map((x) => x.matiere))].sort(naturalCompare),
    [data],
  );
  const courses = useMemo(
    () =>
      [...new Set((data?.cards ?? []).filter((x) => !m || x.matiere === m).map((x) => x.cours))].sort(
        naturalCompare,
      ),
    [data, m],
  );
  const results = useMemo(() => {
    const needle = normalize(q.trim());
    return (data?.cards ?? [])
      .filter((x) => (!m || x.matiere === m) && (!c || x.cours === c) && matchState(x, etat))
      .filter(
        (x) =>
          !needle ||
          normalize([x.id, x.question, ...x.options, x.explication, ...x.tags].join(' ')).includes(needle),
      )
      .sort((a, b) => naturalCompare(a.matiere, b.matiere) || naturalCompare(a.cours, b.cours) || a.order - b.order);
  }, [data, q, m, c, etat]);

  if (!data) return <Loading />;
  const now = Date.now();
  const hour = data.settings.sched.dayStartHour;

  return (
    <div class="page">
      <Header
        title="Cartes"
        subtitle={plural(data.cards.length, 'carte')}
        actions={
          <>
            <a class="icon-btn" href={href('/importer')} aria-label="Importer des cartes">
              <Icon name="upload" />
            </a>
            <a class="icon-btn" href={href('/editer', { m: m || undefined, c: c || undefined })} aria-label="Nouvelle carte">
              <Icon name="plus" />
            </a>
          </>
        }
      />

      {data.cards.length === 0 ? (
        <Empty title="Aucune carte pour l’instant">
          <a class="btn primary" href={href('/importer')}>
            Importer un paquet
          </a>
          <a class="btn secondary" href={href('/editer')}>
            Créer une carte
          </a>
        </Empty>
      ) : (
        <>
          <div class="filters">
            <label class="search">
              <Icon name="search" />
              <input
                type="search"
                placeholder="Rechercher (question, réponse, id…)"
                value={q}
                onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)}
                aria-label="Rechercher"
              />
            </label>
            <div class="filter-row">
              <select
                value={m}
                aria-label="Matière"
                onChange={(e) => {
                  setM((e.currentTarget as HTMLSelectElement).value);
                  setC('');
                }}
              >
                <option value="">Toutes les matières</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select value={c} aria-label="Cours" onChange={(e) => setC((e.currentTarget as HTMLSelectElement).value)}>
                <option value="">Tous les cours</option>
                {courses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={etat}
                aria-label="État"
                onChange={(e) => setEtat((e.currentTarget as HTMLSelectElement).value)}
              >
                {STATES.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p class="muted result-count">{plural(results.length, 'résultat')}</p>
          <ul class="list">
            {results.slice(0, limit).map((x) => (
              <li key={x.id}>
                <a class="list-item card-item" href={href('/carte', { id: x.id })}>
                  <span class="list-text">
                    <span class="clamp-2">{x.question}</span>
                    <small class="muted">
                      {x.cours} · {QUEUE_LABEL[x.sched.queue]}
                      {dueText(x.sched, now, hour) && ` · ${dueText(x.sched, now, hour)}`}
                    </small>
                    <CardBadges card={x} />
                  </span>
                  <Icon name="chevron" />
                </a>
              </li>
            ))}
          </ul>
          {results.length > limit && (
            <button class="btn secondary" onClick={() => setLimit(limit + 100)}>
              Afficher plus
            </button>
          )}
        </>
      )}
    </div>
  );
}

function CardBadges({ card }: { card: CardRecord }) {
  if (!card.suspended && !card.flagged && !card.sched.leech) return null;
  return (
    <span class="badges">
      {card.suspended && <span class="badge">suspendue</span>}
      {card.flagged && <span class="badge flag">marquée</span>}
      {card.sched.leech && <span class="badge warn">sangsue</span>}
    </span>
  );
}

/* ------------------------------------------ fiche ------------------------------------------ */

const RATING_LABEL = ['', 'À revoir', 'Difficile', 'Correct', 'Facile'];

export function CardDetail({ id }: { id: string }) {
  const data = useLive(
    async () => ({
      card: await db.cards.get(id),
      logs: await db.logs.where('cardId').equals(id).reverse().sortBy('ts'),
      settings: await getSettings(),
    }),
    [id],
  );

  if (!data) return <Loading />;
  const { card, logs, settings } = data;
  if (!card) {
    return (
      <div class="page">
        <Header title="Carte introuvable" back="/cartes" />
        <Empty title="Cette carte n’existe plus." />
      </div>
    );
  }
  const now = Date.now();
  const s = card.sched;
  const jMode = settings.jModeSubjects.includes(card.matiere);
  const success = logs.length ? logs.filter((l) => l.correct).length / logs.length : NaN;

  async function act(fn: () => Promise<void>, message: string) {
    await fn();
    toast(message);
  }

  return (
    <div class="page">
      <Header title="Carte" subtitle={`${card.matiere} · ${card.cours}`} back="/cartes" />
      <CardBadges card={card} />
      <article class="qcu static">
        <h2 class="qcu-question">{card.question}</h2>
        <ol class="options">
          {card.options.map((o, i) => (
            <li key={i}>
              <div class={`option${i === card.bonne ? ' correct' : ''}`}>
                <span class="letter">{i === card.bonne ? <Icon name="check" size={18} /> : 'ABCD'[i]}</span>
                <span class="option-text">{o}</span>
              </div>
            </li>
          ))}
        </ol>
        <div class="explanation ok">
          <strong>Explication</strong>
          <p>{card.explication || 'Pas d’explication.'}</p>
        </div>
      </article>

      <Section title="Planification">
        <dl class="facts">
          <div>
            <dt>État</dt>
            <dd>{card.suspended ? 'Suspendue' : QUEUE_LABEL[s.queue]}</dd>
          </div>
          <div>
            <dt>Prochaine révision</dt>
            <dd>{s.queue === 'new' ? '—' : dueText(s, now, settings.sched.dayStartHour) || formatDate(s.due)}</dd>
          </div>
          <div>
            <dt>Intervalle</dt>
            <dd>{s.interval ? formatDays(s.interval) : '—'}</dd>
          </div>
          <div>
            <dt>{jMode ? 'Palier' : 'Facilité'}</dt>
            <dd>{jMode ? (s.queue === 'review' ? jLabel(s.jStep, settings.sched) : 'J0') : s.ease ? formatPercent(s.ease) : '—'}</dd>
          </div>
          <div>
            <dt>Réponses</dt>
            <dd>
              {s.reps}
              {logs.length > 0 && <small class="muted"> · {formatPercent(success)} justes</small>}
            </dd>
          </div>
          <div>
            <dt>Échecs</dt>
            <dd>{s.lapses}</dd>
          </div>
        </dl>
        <p class="muted small">
          Id : {card.id} · ajoutée le {formatDate(card.createdAt)}
          {card.tags.length > 0 && ` · ${card.tags.join(', ')}`}
        </p>
      </Section>

      {s.leech && (
        <div class="banner warn">
          <Icon name="alert" />
          <span class="banner-text">
            <strong>Carte sangsue</strong>
            <span class="muted">
              Ratée {s.lapses} fois. Reformule-la (question ambiguë ? propositions trop proches ?) ou retravaille ce
              point dans le cours.
            </span>
          </span>
        </div>
      )}

      <Section title="Actions">
        <div class="actions-grid">
          <a class="btn secondary" href={href('/editer', { id: card.id })}>
            <Icon name="edit" /> Modifier
          </a>
          <button
            class="btn secondary"
            onClick={() =>
              act(
                () => patchCard(card.id, { suspended: !card.suspended }),
                card.suspended ? 'Carte réactivée.' : 'Carte suspendue : elle ne sera plus proposée.',
              )
            }
          >
            <Icon name="pause" /> {card.suspended ? 'Réactiver' : 'Suspendre'}
          </button>
          <button
            class="btn secondary"
            onClick={() =>
              act(() => patchCard(card.id, { flagged: !card.flagged }), card.flagged ? 'Marque retirée.' : 'Carte marquée.')
            }
          >
            <Icon name="flag" /> {card.flagged ? 'Retirer la marque' : 'Marquer'}
          </button>
          {s.leech && (
            <button
              class="btn secondary"
              onClick={() =>
                act(
                  () => patchCard(card.id, { sched: { ...s, leech: false, lapses: 0 } }),
                  'Statut sangsue retiré, compteur d’échecs remis à zéro.',
                )
              }
            >
              <Icon name="check" /> Ce n’est plus une sangsue
            </button>
          )}
          <button
            class="btn secondary"
            onClick={() => {
              if (confirm('Remettre cette carte à zéro ? Elle redeviendra « nouvelle ».')) {
                act(() => resetCard(card.id), 'Progression remise à zéro.');
              }
            }}
          >
            <Icon name="reset" /> Remettre à zéro
          </button>
          <button
            class="btn danger"
            onClick={async () => {
              if (confirm('Supprimer définitivement cette carte ?')) {
                await deleteCard(card.id);
                toast('Carte supprimée.');
                goBack('/cartes');
              }
            }}
          >
            <Icon name="trash" /> Supprimer
          </button>
        </div>
      </Section>

      {logs.length > 0 && (
        <Section title="Historique">
          <ul class="history">
            {logs.slice(0, 20).map((l) => (
              <li key={l.id}>
                <span class={l.correct ? 'ok' : 'ko'}>{l.correct ? '✓' : '✗'}</span>
                <span>{new Date(l.ts).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                <span class="muted">{l.scheduler === 'j' ? (l.correct ? 'juste' : 'erreur') : RATING_LABEL[l.rating]}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/* ------------------------------------------ éditeur ------------------------------------------ */

interface Form {
  matiere: string;
  cours: string;
  question: string;
  options: string[];
  bonne: number | null;
  explication: string;
  tags: string;
}

export function Editor({ id, params }: { id?: string; params: URLSearchParams }) {
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const all = useLive(() => db.cards.toArray());

  useEffect(() => {
    (async () => {
      const card = id ? await db.cards.get(id) : undefined;
      setForm(
        card
          ? {
              matiere: card.matiere,
              cours: card.cours,
              question: card.question,
              options: [...card.options],
              bonne: card.bonne,
              explication: card.explication,
              tags: card.tags.join(', '),
            }
          : {
              matiere: params.get('m') ?? '',
              cours: params.get('c') ?? '',
              question: '',
              options: ['', '', '', ''],
              bonne: null,
              explication: '',
              tags: '',
            },
      );
    })();
  }, [id]);

  if (!form) return <Loading />;
  const subjects = [...new Set((all ?? []).map((c) => c.matiere))].sort(naturalCompare);
  const courses = [...new Set((all ?? []).filter((c) => c.matiere === form.matiere).map((c) => c.cours))].sort(
    naturalCompare,
  );
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const text = (e: Event) => (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value;

  async function save() {
    if (!form) return;
    const matiere = form.matiere.trim();
    const problems: string[] = [];
    if (!matiere) problems.push('matière manquante');
    if (form.bonne === null) problems.push('choisis la bonne réponse');
    const cardId = id ?? newCardId(matiere);
    const res = validateCard(
      {
        id: cardId,
        cours: form.cours,
        question: form.question,
        options: form.options,
        bonne: form.bonne ?? -1,
        explication: form.explication,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      },
      matiere,
    );
    const issues = [...problems, ...res.errors.filter((e) => !(form.bonne === null && e.startsWith('index')))];
    if (issues.length || !res.card) {
      setErrors(issues);
      return;
    }
    if (id) {
      const content: Partial<CardRecord> = { ...res.card };
      delete content.id; // la clé ne change pas
      await patchCard(id, content);
      toast('Carte enregistrée.');
      goBack('/cartes');
    } else {
      await importContents([res.card]);
      toast('Carte créée. Elle apparaîtra dans les nouvelles cartes.');
      go('/carte', { id: cardId });
    }
  }

  return (
    <div class="page">
      <Header title={id ? 'Modifier la carte' : 'Nouvelle carte'} back="/cartes" />
      <form
        class="form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label class="field">
          <span>Matière</span>
          <input list="subjects" value={form.matiere} onInput={(e) => set({ matiere: text(e) })} required />
          <datalist id="subjects">
            {subjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label class="field">
          <span>Cours</span>
          <input list="courses" value={form.cours} placeholder="Cours 1" onInput={(e) => set({ cours: text(e) })} required />
          <datalist id="courses">
            {courses.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label class="field">
          <span>Question</span>
          <textarea rows={3} value={form.question} onInput={(e) => set({ question: text(e) })} required />
        </label>

        <fieldset class="field">
          <legend>Propositions (coche la bonne)</legend>
          {form.options.map((o, i) => (
            <div class="option-edit" key={i}>
              <label class="radio" aria-label={`Bonne réponse : proposition ${'ABCD'[i]}`}>
                <input
                  type="radio"
                  name="bonne"
                  checked={form.bonne === i}
                  onChange={() => set({ bonne: i })}
                />
                <span>{'ABCD'[i]}</span>
              </label>
              <textarea
                rows={2}
                value={o}
                aria-label={`Proposition ${'ABCD'[i]}`}
                onInput={(e) => {
                  const options = [...form.options];
                  options[i] = text(e);
                  set({ options });
                }}
                required
              />
            </div>
          ))}
        </fieldset>

        <label class="field">
          <span>Explication</span>
          <textarea rows={4} value={form.explication} onInput={(e) => set({ explication: text(e) })} />
        </label>
        <label class="field">
          <span>Étiquettes (séparées par des virgules)</span>
          <input value={form.tags} onInput={(e) => set({ tags: text(e) })} />
        </label>

        {errors.length > 0 && (
          <div class="errors" role="alert">
            <strong>À corriger :</strong>
            <ul>
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        {id && (
          <p class="muted small">
            Attention : si tu réimportes le paquet d’origine, il remplacera tes corrections pour cette carte.
          </p>
        )}
        <button type="submit" class="btn primary big">
          Enregistrer
        </button>
      </form>
    </div>
  );
}
