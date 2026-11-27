/**
 * Fusion d'un paquet importé avec les cartes déjà présentes.
 * Une carte de même id voit son contenu mis à jour, mais garde tout son historique
 * (planification, suspension, marque). Les cartes absentes du fichier ne sont pas supprimées.
 */
import { newCardState } from './scheduler';
import type { CardContent, CardRecord } from './types';

export interface MergeResult {
  /** Cartes à écrire en base (nouvelles ou modifiées). */
  records: CardRecord[];
  added: number;
  updated: number;
  unchanged: number;
}

const contentKey = (c: CardContent) =>
  JSON.stringify([c.matiere, c.cours, c.question, c.options, c.bonne, c.explication, c.tags]);

export function mergeImport(
  existing: ReadonlyMap<string, CardRecord>,
  incoming: readonly CardContent[],
  now: number,
  nextOrder: number,
): MergeResult {
  const res: MergeResult = { records: [], added: 0, updated: 0, unchanged: 0 };
  let order = nextOrder;
  for (const content of incoming) {
    const old = existing.get(content.id);
    if (!old) {
      res.records.push({
        ...content,
        order: order++,
        createdAt: now,
        updatedAt: now,
        suspended: false,
        flagged: false,
        sched: newCardState(),
      });
      res.added++;
    } else if (contentKey(old) !== contentKey(content)) {
      res.records.push({ ...old, ...content, updatedAt: now });
      res.updated++;
    } else {
      res.unchanged++;
    }
  }
  return res;
}
