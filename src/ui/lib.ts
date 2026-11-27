/**
 * Outils de l'interface : routeur par « #/chemin?param=… », requêtes en direct sur la base,
 * messages éphémères (toasts).
 */
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';

/* --------------------------------------- routeur --------------------------------------- */
// Le routage par # fonctionne sur GitHub Pages sans configuration, et le geste « retour »
// d'Android revient à l'écran précédent.

export interface Route {
  path: string;
  params: URLSearchParams;
}

export function parseHash(hash = location.hash): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [path, query = ''] = raw.split('?');
  return { path: path || '/', params: new URLSearchParams(query) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

type Params = Record<string, string | undefined | null>;

export function href(path: string, params: Params = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return `#${path}${s ? `?${s}` : ''}`;
}

export function go(path: string, params?: Params): void {
  location.hash = href(path, params);
}

/** Change l'adresse sans créer d'entrée d'historique (filtres, recherche). */
export function replaceRoute(path: string, params?: Params): void {
  history.replaceState(null, '', href(path, params));
}

export function goBack(fallback = '/'): void {
  if (history.length > 1) history.back();
  else go(fallback);
}

/* ------------------------------------ requêtes en direct ------------------------------------ */

/** Relance la requête à chaque modification des tables lues (et quand `deps` change). */
export function useLive<T>(query: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({
      next: (v) => setValue(() => v),
      error: (e) => console.error(e),
    });
    return () => sub.unsubscribe();
  }, deps);
  return value;
}

/** Compteur qui avance toutes les `ms` et au retour dans l'app (pour rafraîchir les cartes dues). */
export function useTick(ms = 30_000): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const id = setInterval(bump, ms);
    const onVisible = () => document.visibilityState === 'visible' && bump();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ms]);
  return tick;
}

/* ----------------------------------------- toasts ----------------------------------------- */

export interface Toast {
  id: number;
  text: string;
  tone?: 'info' | 'warn';
  action?: { label: string; run: () => void };
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<(t: Toast[]) => void>();
const emit = () => listeners.forEach((l) => l(toasts));

export function toast(
  text: string,
  opts: { duration?: number; tone?: Toast['tone']; action?: Toast['action'] } = {},
): void {
  const t: Toast = { id: nextId++, text, tone: opts.tone, action: opts.action };
  toasts = [...toasts, t];
  emit();
  const duration = opts.duration ?? 4000;
  if (Number.isFinite(duration)) setTimeout(() => dismissToast(t.id), duration);
}

export function dismissToast(id: number): void {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function useToasts(): Toast[] {
  const [list, setList] = useState(toasts);
  useEffect(() => {
    listeners.add(setList);
    return () => void listeners.delete(setList);
  }, []);
  return list;
}

/* ------------------------------------------ divers ------------------------------------------ */

/** Texte sans accents ni majuscules, pour la recherche. */
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
