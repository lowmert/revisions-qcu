/**
 * Base de données locale (IndexedDB, via Dexie). Rien ne quitte le téléphone.
 *
 * - cards : contenu des cartes + état de planification (`sched`) ;
 * - logs  : une ligne par réponse notée (limites du jour, statistiques) ;
 * - meta  : réglages et petites informations (date du dernier export…).
 */
import Dexie, { type Table } from 'dexie';
import type { CardRecord, ReviewLog } from '../core/types';

export interface MetaRow {
  key: string;
  value: unknown;
}

export class QcuDatabase extends Dexie {
  declare cards: Table<CardRecord, string>;
  declare logs: Table<ReviewLog, number>;
  declare meta: Table<MetaRow, string>;

  constructor() {
    super('revisions-qcu');
    // Seuls les champs indexés sont listés ; les autres sont stockés quand même.
    this.version(1).stores({
      cards: 'id, matiere, cours, order',
      logs: '++id, cardId, ts, day',
      meta: 'key',
    });
  }
}

export const db = new QcuDatabase();
