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

/**
 * Empreinte du contenu d'un paquet : elle change dès qu'une carte est ajoutée ou modifiée.
 * Sert à n'importer automatiquement un paquet fourni que lorsqu'il a changé.
 */
export function deckFingerprint(cards: readonly CardContent[]): string {
  const text = cards.map((c) => `${c.id}\u0000${contentKey(c)}`).join('\u0001');
  let h = 2166136261; // FNV-1a 32 bits
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${cards.length}-${(h >>> 0).toString(36)}`;
}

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
