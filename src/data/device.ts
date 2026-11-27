/**
 * Petites fonctions liées au navigateur : stockage persistant, fichiers, vibration,
 * paquets fournis avec l'app.
 */

/**
 * Demande au navigateur de ne jamais effacer les données de l'app pour libérer de la place.
 * Renvoie true si c'est accordé, false si refusé, null si le navigateur ne le permet pas.
 */
export async function requestPersistence(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isPersisted(): Promise<boolean | null> {
  if (!navigator.storage?.persisted) return null;
  return navigator.storage.persisted();
}

/** Télécharge un fichier texte (Android, ordinateur). */
export function downloadText(name: string, text: string, mime = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Le partage de fichiers (iPhone : « Enregistrer dans Fichiers ») est-il possible ? */
export function canShareFiles(): boolean {
  try {
    const probe = new File(['{}'], 'test.json', { type: 'application/json' });
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/** Ouvre la feuille de partage avec un fichier. Renvoie false si l'utilisateur annule. */
export async function shareText(name: string, text: string, mime = 'application/json'): Promise<boolean> {
  const file = new File([text], name, { type: mime });
  try {
    await navigator.share({ files: [file], title: name });
    return true;
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false;
    throw e;
  }
}

/** Légère vibration (Android ; ignorée ailleurs). */
export function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* pas de vibreur : rien à faire */
  }
}

/**
 * Paquets placés dans le dossier « paquets » du projet : ils sont intégrés à l'app
 * (et donc disponibles hors ligne) et proposés en un geste dans l'écran d'import.
 */
const bundled = import.meta.glob('/paquets/*.json', { import: 'default' });

export const bundledDecks = Object.entries(bundled)
  .map(([path, load]) => ({ name: path.split('/').pop() ?? path, load: load as () => Promise<unknown> }))
  .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
