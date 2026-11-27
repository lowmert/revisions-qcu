/**
 * Import automatique des paquets fournis avec l'app (dossier « paquets » du dépôt).
 *
 * À chaque démarrage, chaque paquet intégré est comparé (par son empreinte) à la dernière
 * version importée sur ce téléphone. S'il est nouveau ou a changé, il est importé :
 * nouvelles cartes ajoutées, cartes existantes mises à jour, historique de révision conservé.
 * Un paquet inchangé n'est pas réimporté : une carte supprimée dans l'app ne revient donc pas,
 * sauf si le paquet qui la contient est modifié.
 */
import { bundledDecks } from './device';
import { getMeta, importContents, setMeta } from './repo';
import { deckFingerprint } from '../core/merge';
import { validateDeck } from '../core/validate';

export const BUNDLED_META = 'bundledDecks';

export interface SyncReport {
  matiere: string;
  added: number;
  updated: number;
}

let running: Promise<SyncReport[]> | null = null;

/** Importe les paquets fournis nouveaux ou modifiés. Ne lève jamais d'erreur. */
export function syncBundledDecks(): Promise<SyncReport[]> {
  running ??= run().finally(() => (running = null));
  return running;
}

async function run(): Promise<SyncReport[]> {
  const seen = { ...((await getMeta<Record<string, string>>(BUNDLED_META)) ?? {}) };
  const reports: SyncReport[] = [];
  for (const deck of bundledDecks) {
    try {
      const parsed = validateDeck(await deck.load());
      if (!parsed.cards.length) continue;
      const fingerprint = deckFingerprint(parsed.cards);
      if (seen[deck.name] === fingerprint) continue;
      const res = await importContents(parsed.cards);
      seen[deck.name] = fingerprint;
      await setMeta(BUNDLED_META, seen);
      if (res.added || res.updated) {
        reports.push({ matiere: parsed.matiere, added: res.added, updated: res.updated });
      }
    } catch (e) {
      console.error(`Import automatique impossible pour ${deck.name}`, e);
    }
  }
  return reports;
}
