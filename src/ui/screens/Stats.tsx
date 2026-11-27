/**
 * Statistiques : rétention sur 30 jours, prévision des 14 prochains jours,
 * calendrier de régularité, maîtrise par cours.
 * Graphiques en SVG maison : une seule teinte (bleu), valeurs au toucher, vue en tableau.
 */
import { useState } from 'preact/hooks';
import { db } from '../../data/db';
import { getSettings } from '../../data/repo';
import { MATURE_DAYS, activity, breakdown, forecast, mastery, retention, type ActivityDay } from '../../core/stats';
import { formatPercent, plural } from '../../core/format';
import { Empty, Header, Loading, Section } from '../components';
import { href, useLive } from '../lib';

export function Stats() {
  const data = useLive(async () => {
    const now = Date.now();
    const [cards, logs, settings] = await Promise.all([db.cards.toArray(), db.logs.toArray(), getSettings()]);
    const hour = settings.sched.dayStartHour;
    const subjects = mastery(cards).map((m) => ({
      ...m,
      retention: retention(
        logs.filter((l) => l.matiere === m.matiere),
        now,
      ),
    }));
    return {
      count: cards.length,
      retention: retention(logs, now),
      forecast: forecast(cards, now, hour),
      activity: activity(logs, now, hour),
      subjects,
      breakdown: breakdown(cards),
    };
  });

  if (!data) return <Loading />;
  if (data.count === 0) {
    return (
      <div class="page">
        <Header title="Statistiques" />
        <Empty title="Pas encore de statistiques">
          <a class="btn primary" href={href('/importer')}>
            Importer des cartes
          </a>
        </Empty>
      </div>
    );
  }

  const b = data.breakdown;
  const active = b.total - b.suspended;

  return (
    <div class="page">
      <Header title="Statistiques" />

      <div class="tiles">
        <div class="tile">
          <span class="tile-label">Rétention 30 j</span>
          <span class="tile-value">{formatPercent(data.retention.rate)}</span>
          <span class="tile-sub muted">{plural(data.retention.total, 'révision')}</span>
        </div>
        <div class="tile">
          <span class="tile-label">Série en cours</span>
          <span class="tile-value">{plural(data.activity.current, 'jour')}</span>
          <span class="tile-sub muted">record : {plural(data.activity.best, 'jour')}</span>
        </div>
        <div class="tile">
          <span class="tile-label">Maîtrisées</span>
          <span class="tile-value">{formatPercent(active ? b.mature / active : 0)}</span>
          <span class="tile-sub muted">
            {b.mature} / {active}
          </span>
        </div>
      </div>
      <p class="muted small">
        Rétention : part des révisions réussies (cartes déjà apprises) sur 30 jours. Maîtrisée : intervalle de{' '}
        {MATURE_DAYS} jours ou plus.
      </p>

      <Section title="Révisions prévues (14 jours)">
        <ForecastChart data={data.forecast} />
      </Section>

      <Section title="Régularité">
        <CalendarChart days={data.activity.days} />
      </Section>

      <Section title="Maîtrise par cours">
        {data.subjects.map((s) => (
          <div class="mastery" key={s.matiere}>
            <h3>
              {s.matiere}
              <small class="muted">
                {' '}
                · rétention 30 j : {formatPercent(s.retention.rate)} · {formatPercent(s.ratio)} maîtrisé
              </small>
            </h3>
            <ul class="meters">
              {s.courses.map((c) => (
                <li key={c.cours}>
                  <span class="meter-name">{c.cours}</span>
                  <span
                    class="meter"
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(c.ratio * 100)}
                    aria-label={`${c.cours} : ${formatPercent(c.ratio)} maîtrisé`}
                  >
                    <span class="meter-fill" style={{ width: `${c.ratio * 100}%` }} />
                  </span>
                  <span class="meter-value">
                    {formatPercent(c.ratio)}
                    <small class="muted">
                      {' '}
                      {c.mature}/{c.total}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Section>

      <Section title="Répartition des cartes">
        <dl class="facts">
          <div>
            <dt>Nouvelles</dt>
            <dd>{b.new}</dd>
          </div>
          <div>
            <dt>En apprentissage</dt>
            <dd>{b.learning}</dd>
          </div>
          <div>
            <dt>Jeunes (&lt; {MATURE_DAYS} j)</dt>
            <dd>{b.young}</dd>
          </div>
          <div>
            <dt>Maîtrisées</dt>
            <dd>{b.mature}</dd>
          </div>
          <div>
            <dt>Suspendues</dt>
            <dd>{b.suspended}</dd>
          </div>
          <div>
            <dt>Sangsues</dt>
            <dd>
              {b.leeches > 0 ? <a href={href('/cartes', { etat: 'sangsue' })}>{b.leeches}</a> : 0}
            </dd>
          </div>
        </dl>
      </Section>
    </div>
  );
}

/* ------------------------------------- prévision (colonnes) ------------------------------------- */

/** Arrondi « propre » vers le haut : 1, 2, 5, 10, 20, 50… */
function niceCeil(v: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, v)));
  for (const m of [1, 2, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

const longDay = (ts: number) =>
  new Date(ts).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

function ForecastChart({ data }: { data: { dayStart: number; count: number }[] }) {
  const [sel, setSel] = useState<number | null>(null);
  const W = 340;
  const H = 160;
  const padL = 30;
  const padR = 4;
  const padT = 20;
  const padB = 24;
  const max = Math.max(0, ...data.map((d) => d.count));
  const top = niceCeil(Math.max(1, max));
  const band = (W - padL - padR) / data.length;
  const barW = Math.min(16, band - 6);
  const base = H - padB;
  const y = (v: number) => padT + (base - padT) * (1 - v / top);
  const total = data.reduce((s, d) => s + d.count, 0);
  const maxIdx = max > 0 ? data.findIndex((d) => d.count === max) : -1;

  const caption =
    sel !== null
      ? `${sel === 0 ? 'Aujourd’hui' : longDay(data[sel].dayStart)} : ${plural(data[sel].count, 'révision')}${sel === 0 ? ' (retard compris)' : ''}`
      : `${plural(total, 'révision')} sur 14 jours (hors nouvelles cartes). Touche une colonne pour le détail.`;

  return (
    <figure class="chart">
      <figcaption class="chart-caption">{caption}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Révisions prévues : ${plural(total, 'révision')} sur 14 jours`}>
        {[0, top / 2, top].map((v) => (
          <g key={v}>
            <line class="grid" x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} />
            <text class="axis" x={padL - 6} y={y(v) + 4} text-anchor="end">
              {Number.isInteger(v) ? v : ''}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = padL + i * band + (band - barW) / 2;
          const h = base - y(d.count);
          const r = Math.min(4, h, barW / 2);
          const showValue = d.count > 0 && (i === maxIdx || i === sel || i === 0);
          return (
            <g key={i} class={sel !== null && sel !== i ? 'faded' : ''}>
              {h > 0 && (
                <path
                  class="bar"
                  d={`M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + barW - r} Q${x + barW},${base - h} ${x + barW},${base - h + r} V${base} Z`}
                />
              )}
              {showValue && (
                <text class="value" x={x + barW / 2} y={base - h - 5} text-anchor="middle">
                  {d.count}
                </text>
              )}
              {(i === 0 || i % 2 === 0) && (
                <text class="axis" x={x + barW / 2} y={H - 8} text-anchor="middle">
                  {i === 0 ? 'auj.' : new Date(d.dayStart).getDate()}
                </text>
              )}
              <rect
                class="hit"
                x={padL + i * band}
                y={padT - 16}
                width={band}
                height={base - padT + 16 + padB}
                onClick={() => setSel(sel === i ? null : i)}
                onMouseEnter={() => setSel(i)}
                onMouseLeave={() => setSel(null)}
              >
                <title>{`${longDay(d.dayStart)} : ${d.count}`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      <details class="table-view">
        <summary>Voir en tableau</summary>
        <table>
          <thead>
            <tr>
              <th>Jour</th>
              <th>Révisions</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => (
              <tr key={i}>
                <td>{i === 0 ? 'Aujourd’hui (retard compris)' : longDay(d.dayStart)}</td>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/* ------------------------------------ calendrier (heatmap) ------------------------------------ */

const level = (n: number) => (n <= 0 ? 0 : n < 10 ? 1 : n < 30 ? 2 : n < 60 ? 3 : 4);
const LEVEL_TEXT = ['aucune réponse', '1 à 9', '10 à 29', '30 à 59', '60 et plus'];

function CalendarChart({ days }: { days: ActivityDay[] }) {
  const [sel, setSel] = useState<ActivityDay | null>(null);
  const weeks = days.length / 7;
  const cell = 14;
  const gap = 3;
  const padL = 16;
  const padT = 16;
  const W = padL + weeks * (cell + gap);
  const H = padT + 7 * (cell + gap);
  const active = days.filter((d) => d.count > 0).length;

  const months: { col: number; label: string }[] = [];
  for (let col = 0; col < weeks; col++) {
    const d = days[col * 7].date;
    const prev = col > 0 ? days[(col - 1) * 7].date : null;
    if (!prev || prev.getMonth() !== d.getMonth()) {
      // Pas de place pour deux libellés à moins de 3 colonnes : on garde le mois le plus récent.
      if (months.length && col - months[months.length - 1].col < 3) months.pop();
      months.push({ col, label: d.toLocaleDateString('fr-FR', { month: 'short' }) });
    }
  }

  const caption = sel
    ? `${longDay(sel.date.getTime())} : ${plural(sel.count, 'réponse')}`
    : `${plural(active, 'jour')} de révision sur les ${weeks} dernières semaines.`;

  return (
    <figure class="chart">
      <figcaption class="chart-caption">{caption}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Calendrier de régularité : ${plural(active, 'jour')} de révision`}>
        {months.map((m) => (
          <text key={m.col} class="axis" x={padL + m.col * (cell + gap)} y={10}>
            {m.label}
          </text>
        ))}
        {[
          [0, 'L'],
          [2, 'M'],
          [4, 'V'],
        ].map(([row, label]) => (
          <text key={label} class="axis" x={0} y={padT + (row as number) * (cell + gap) + 11}>
            {label}
          </text>
        ))}
        {days.map((d, i) =>
          d.count < 0 ? null : (
            <rect
              key={d.key}
              class={`heat heat-${level(d.count)}${sel?.key === d.key ? ' selected' : ''}`}
              x={padL + Math.floor(i / 7) * (cell + gap)}
              y={padT + (i % 7) * (cell + gap)}
              width={cell}
              height={cell}
              rx={3}
              onClick={() => setSel(sel?.key === d.key ? null : d)}
              onMouseEnter={() => setSel(d)}
              onMouseLeave={() => setSel(null)}
            >
              <title>{`${longDay(d.date.getTime())} : ${d.count}`}</title>
            </rect>
          ),
        )}
      </svg>
      <div class="heat-legend muted">
        <span>Moins</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <svg key={l} width="14" height="14" aria-label={LEVEL_TEXT[l]} role="img">
            <rect class={`heat heat-${l}`} width="14" height="14" rx="3" />
          </svg>
        ))}
        <span>Plus</span>
      </div>
    </figure>
  );
}
