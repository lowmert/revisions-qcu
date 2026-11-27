/** Accueil : cartes dues aujourd'hui par matière et par cours, et le grand bouton « Réviser ». */
import { db } from '../../data/db';
import { backupStatus, getSettings, snoozeBackupReminder, todayLogs } from '../../data/repo';
import { countToday, dueSummary, laterToday, type DueCounts } from '../../core/queue';
import { formatDelay, formatPercent, plural } from '../../core/format';
import { dayOffset } from '../../core/time';
import { Counts, Empty, Icon, Loading } from '../components';
import { href, useLive, useTick } from '../lib';

const sum = (c: DueCounts) => c.new + c.learning + c.review;

export function Home() {
  const tick = useTick();
  const data = useLive(async () => {
    const now = Date.now();
    const settings = await getSettings();
    const hour = settings.sched.dayStartHour;
    const cards = await db.cards.toArray();
    const logs = await todayLogs(now, hour);
    const active = cards.filter((c) => !c.suspended && c.sched.queue !== 'new');
    const upcoming = active.filter((c) => c.sched.due > now).map((c) => c.sched.due);
    return {
      now,
      settings,
      count: cards.length,
      summary: dueSummary(cards, now, settings, countToday(logs)),
      leeches: cards.filter((c) => c.sched.leech && !c.suspended).length,
      answered: logs.length,
      correct: logs.filter((l) => l.correct).length,
      later: laterToday(new Map(cards.map((c) => [c.id, c])), now, hour),
      nextDue: upcoming.length ? Math.min(...upcoming) : null,
      backup: await backupStatus(now),
    };
  }, [tick]);

  if (!data) return <Loading />;

  const today = new Date(data.now).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  if (data.count === 0) {
    return (
      <div class="page">
        <header class="page-header">
          <div class="page-title">
            <h1>Révisions</h1>
            <p class="muted">{today}</p>
          </div>
        </header>
        <Empty title="Bienvenue !">
          <p class="muted">Commence par importer un paquet de cartes (JSON ou CSV).</p>
          <a class="btn primary big" href={href('/importer')}>
            <Icon name="upload" /> Importer des cartes
          </a>
        </Empty>
      </div>
    );
  }

  const total = data.summary.total;
  const dueNow = sum(total);

  return (
    <div class="page">
      <header class="page-header">
        <div class="page-title">
          <h1>Révisions</h1>
          <p class="muted">{today}</p>
        </div>
      </header>

      {data.backup.due && (
        <div class="banner">
          <Icon name="save" />
          <div class="banner-text">
            <strong>Pense à sauvegarder</strong>
            <span class="muted">
              {data.backup.last
                ? `Dernière sauvegarde il y a ${data.backup.daysSince} jours.`
                : 'Aucune sauvegarde pour l’instant.'}{' '}
              Tes cartes ne sont que sur ce téléphone.
            </span>
            <span class="banner-actions">
              <a class="btn small primary" href={href('/sauvegarde')}>
                Sauvegarder
              </a>
              <button class="btn small ghost" onClick={() => snoozeBackupReminder()}>
                Plus tard
              </button>
            </span>
          </div>
        </div>
      )}

      <section class="hero">
        <div class="hero-counts">
          <div>
            <span class="hero-num new">{total.new}</span>
            <span class="hero-label">nouvelles</span>
          </div>
          <div>
            <span class="hero-num learn">{total.learning}</span>
            <span class="hero-label">en apprentissage</span>
          </div>
          <div>
            <span class="hero-num review">{total.review}</span>
            <span class="hero-label">à réviser</span>
          </div>
        </div>
        {dueNow > 0 ? (
          <a class="btn primary big" href={href('/seance')}>
            Réviser
          </a>
        ) : (
          <div class="hero-done">
            <p>
              <strong>Tout est à jour.</strong>{' '}
              {data.later.count > 0 && data.later.next
                ? `${plural(data.later.count, 'carte')} en apprentissage dans ${formatDelay(data.later.next - data.now)}.`
                : data.nextDue
                  ? nextDueText(data.nextDue, data.now, data.settings.sched.dayStartHour)
                  : ''}
            </p>
            <a class="btn secondary" href={href('/entrainement')}>
              S’entraîner librement
            </a>
          </div>
        )}
        {data.answered > 0 && (
          <p class="hero-today muted">
            Aujourd’hui : {plural(data.answered, 'réponse')}, {formatPercent(data.correct / data.answered)} de réussite
          </p>
        )}
      </section>

      {data.leeches > 0 && (
        <a class="banner warn" href={href('/cartes', { etat: 'sangsue' })}>
          <Icon name="alert" />
          <span class="banner-text">
            <strong>{plural(data.leeches, 'sangsue')} à retravailler</strong>
            <span class="muted">Cartes ratées 8 fois ou plus : reformule-les ou revois le cours.</span>
          </span>
          <Icon name="chevron" />
        </a>
      )}

      <section class="section">
        <h2 class="section-title">Par matière</h2>
        {data.summary.subjects.map((s) => (
          <details class="subject" key={s.matiere} open={data.summary.subjects.length <= 2}>
            <summary>
              <span class="subject-name">
                {s.matiere}
                {data.settings.jModeSubjects.includes(s.matiere) && <span class="badge">méthode des J</span>}
              </span>
              <Counts counts={s.counts} />
              <span class="chevron">
                <Icon name="chevron" size={18} />
              </span>
            </summary>
            <ul class="course-list">
              {s.courses.map((c) => (
                <li key={c.cours}>
                  <a
                    class={`course-row${sum(c.counts) ? '' : ' idle'}`}
                    href={href('/seance', { m: s.matiere, c: c.cours })}
                  >
                    <span class="course-name">
                      {c.cours}
                      <small class="muted">{plural(c.total, 'carte')}</small>
                    </span>
                    <Counts counts={c.counts} />
                  </a>
                </li>
              ))}
            </ul>
            {sum(s.counts) > 0 && (
              <a class="btn secondary subject-btn" href={href('/seance', { m: s.matiere })}>
                Réviser {s.matiere}
              </a>
            )}
          </details>
        ))}
        <p class="legend muted">
          <span class="count new">■</span> nouvelles · <span class="count learn">■</span> en apprentissage ·{' '}
          <span class="count review">■</span> à réviser
        </p>
      </section>
    </div>
  );
}

function nextDueText(due: number, now: number, hour: number): string {
  const d = dayOffset(due, now, hour);
  if (d <= 0) return `Prochaine carte dans ${formatDelay(due - now)}.`;
  if (d === 1) return 'Prochaines révisions demain.';
  return `Prochaines révisions dans ${d} jours.`;
}
