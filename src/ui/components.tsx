/** Composants partagés : icônes, barre d'onglets, en-têtes, toasts, champs de formulaire. */
import type { ComponentChildren, JSX } from 'preact';
import { dismissToast, goBack, href, useToasts } from './lib';
import type { DueCounts } from '../core/queue';

/* ----------------------------------------- icônes ----------------------------------------- */

const ICONS: Record<string, JSX.Element> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  cards: (
    <>
      <rect x="3" y="7" width="14" height="14" rx="2" />
      <path d="M7 3h12a2 2 0 0 1 2 2v12" />
    </>
  ),
  chart: <path d="M5 20V11M12 20V5M19 20v-6M3 20h18" />,
  sliders: (
    <>
      <path d="M4 6h9M19 6h1M4 12h3M13 12h7M4 18h11M21 18h-1" />
      <circle cx="16" cy="6" r="2.5" />
      <circle cx="10" cy="12" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  flag: <path d="M5 21V4M5 4h12l-2.5 4L17 12H5" />,
  pause: (
    <>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </>
  ),
  upload: <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />,
  download: <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />,
  share: (
    <>
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </>
  ),
  check: <path d="M5 12.5 10 17.5 19 7" />,
  cross: <path d="M7 7l10 10M17 7 7 17" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  back: <path d="M15 5l-7 7 7 7" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  reset: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 3v5h5" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 10v4M12 17h.01" />
    </>
  ),
  save: (
    <>
      <path d="M5 3h11l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a1 1 0 0 1 1-1z" />
      <path d="M8 3v5h7V3M8 21v-7h8v7" />
    </>
  ),
};

export function Icon({ name, size = 22 }: { name: keyof typeof ICONS | string; size?: number }) {
  return (
    <svg
      class="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

/* ------------------------------------- barre d'onglets ------------------------------------- */

const TABS = [
  { path: '/', label: 'Réviser', icon: 'home', match: ['/'] },
  { path: '/entrainement', label: 'S’entraîner', icon: 'target', match: ['/entrainement'] },
  { path: '/cartes', label: 'Cartes', icon: 'cards', match: ['/cartes', '/carte', '/editer', '/importer'] },
  { path: '/stats', label: 'Stats', icon: 'chart', match: ['/stats'] },
  { path: '/reglages', label: 'Réglages', icon: 'sliders', match: ['/reglages', '/sauvegarde'] },
];

export function TabBar({ path }: { path: string }) {
  return (
    <nav class="tabbar" aria-label="Navigation principale">
      {TABS.map((t) => {
        const active = t.match.includes(path);
        return (
          <a href={href(t.path)} class={`tab${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------ mise en page ------------------------------------------ */

export function Header({
  title,
  subtitle,
  back,
  actions,
}: {
  title: string;
  subtitle?: string;
  back?: string | true;
  actions?: ComponentChildren;
}) {
  return (
    <header class="page-header">
      {back && (
        <button
          class="icon-btn"
          aria-label="Retour"
          onClick={() => (back === true ? goBack() : goBack(back))}
        >
          <Icon name="back" />
        </button>
      )}
      <div class="page-title">
        <h1>{title}</h1>
        {subtitle && <p class="muted">{subtitle}</p>}
      </div>
      {actions && <div class="header-actions">{actions}</div>}
    </header>
  );
}

export function Section({ title, children, id }: { title?: string; children: ComponentChildren; id?: string }) {
  return (
    <section class="section" id={id}>
      {title && <h2 class="section-title">{title}</h2>}
      {children}
    </section>
  );
}

/** Les trois compteurs façon Anki : nouvelles (bleu), apprentissage (rouge), révisions (vert). */
export function Counts({ counts, labels = false }: { counts: DueCounts; labels?: boolean }) {
  return (
    <span class="counts">
      <span class="count new" title="Nouvelles">
        {counts.new}
        {labels && <small> nouv.</small>}
      </span>
      <span class="count learn" title="En apprentissage">
        {counts.learning}
        {labels && <small> appr.</small>}
      </span>
      <span class="count review" title="À réviser">
        {counts.review}
        {labels && <small> rév.</small>}
      </span>
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Loading() {
  return <p class="loading muted">Chargement…</p>;
}

/* ------------------------------------------ toasts ------------------------------------------ */

export function ToastHost({ raised }: { raised: boolean }) {
  const list = useToasts();
  if (!list.length) return null;
  return (
    <div class={`toasts${raised ? ' raised' : ''}`} role="status" aria-live="polite">
      {list.map((t) => (
        <div class={`toast ${t.tone ?? ''}`} key={t.id}>
          <span>{t.text}</span>
          {t.action && (
            <button
              class="toast-action"
              onClick={() => {
                t.action!.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button class="toast-close" aria-label="Fermer" onClick={() => dismissToast(t.id)}>
            <Icon name="close" size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* --------------------------------------- champs de réglage --------------------------------------- */

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label class="row toggle-row">
      <span class="row-text">
        <span>{label}</span>
        {hint && <small class="muted">{hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        class="switch"
        checked={checked}
        onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)}
      />
    </label>
  );
}

/** Champ numérique validé à la sortie du champ (valeur ramenée entre min et max). */
export function NumberField({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label class="row field-row">
      <span class="row-text">
        <span>{label}</span>
        {hint && <small class="muted">{hint}</small>}
      </span>
      <span class="field-input">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const input = e.currentTarget as HTMLInputElement;
            const v = Number(input.value.replace(',', '.'));
            if (!Number.isFinite(v)) {
              input.value = String(value);
              return;
            }
            const clamped = Math.min(max, Math.max(min, v));
            input.value = String(clamped);
            onChange(clamped);
          }}
        />
        {suffix && <span class="muted">{suffix}</span>}
      </span>
    </label>
  );
}

/** Liste de nombres saisie en texte (« 1 10 »), pour les étapes et les paliers. */
export function ListField({
  label,
  hint,
  value,
  suffix,
  allowEmpty = false,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number[];
  suffix?: string;
  allowEmpty?: boolean;
  onChange: (v: number[]) => void;
}) {
  return (
    <label class="row field-row">
      <span class="row-text">
        <span>{label}</span>
        {hint && <small class="muted">{hint}</small>}
      </span>
      <span class="field-input">
        <input
          type="text"
          inputMode="decimal"
          value={value.join(' ')}
          onChange={(e) => {
            const input = e.currentTarget as HTMLInputElement;
            const nums = input.value
              .split(/[\s;]+/)
              .map((x) => Number(x.replace(',', '.')))
              .filter((x) => Number.isFinite(x) && x > 0);
            if (!nums.length && !allowEmpty) {
              input.value = value.join(' ');
              return;
            }
            input.value = nums.join(' ');
            onChange(nums);
          }}
        />
        {suffix && <span class="muted">{suffix}</span>}
      </span>
    </label>
  );
}
