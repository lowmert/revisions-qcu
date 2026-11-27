/**
 * Opérations sur les données : réglages, import, réponses, annulation, sauvegarde.
 * Toute écriture qui touche plusieurs tables passe par une transaction (tout ou rien).
 */
import { db } from './db';
import { mergeImport, type MergeResult } from '../core/merge';
import { newCardState } from '../core/scheduler';
import { normalizeSettings } from '../core/settings';
import { DAY, studyDayKey, dateKey } from '../core/time';
import { BACKUP_FORMAT } from '../core/validate';
import type { AppSettings, CardContent, CardRecord, ReviewLog } from '../core/types';

/* ---------------------------------- méta & réglages ---------------------------------- */

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export async function getSettings(): Promise<AppSettings> {
  return normalizeSettings(await getMeta('settings'));
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await setMeta('settings', settings);
}

/** Note la date de première utilisation (point de départ du rappel de sauvegarde). */
export async function ensureFirstUse(now = Date.now()): Promise<void> {
  if ((await getMeta('firstUseAt')) === undefined) await setMeta('firstUseAt', now);
}

/* --------------------------------------- cartes --------------------------------------- */

/** Importe (ou met à jour) des cartes sans toucher à leur historique de révision. */
export async function importContents(contents: CardContent[], now = Date.now()): Promise<MergeResult> {
  return db.transaction('rw', db.cards, async () => {
    const { existing, nextOrder } = await loadForMerge(contents);
    const res = mergeImport(existing, contents, now, nextOrder);
    await db.cards.bulkPut(res.records);
    return res;
  });
}

/** Simulation d'import (pour afficher « X nouvelles, Y mises à jour » avant de confirmer). */
export async function previewImport(contents: CardContent[]): Promise<MergeResult> {
  const { existing, nextOrder } = await loadForMerge(contents);
  return mergeImport(existing, contents, Date.now(), nextOrder);
}

async function loadForMerge(contents: CardContent[]) {
  const found = await db.cards.bulkGet(contents.map((c) => c.id));
  const existing = new Map<string, CardRecord>();
  for (const c of found) if (c) existing.set(c.id, c);
  const last = await db.cards.orderBy('order').last();
  return { existing, nextOrder: (last?.order ?? -1) + 1 };
}

export async function patchCard(id: string, changes: Partial<CardRecord>): Promise<void> {
  await db.cards.update(id, { ...changes, updatedAt: Date.now() });
}

export async function resetCard(id: string): Promise<void> {
  await patchCard(id, { sched: newCardState() });
}

export async function deleteCard(id: string): Promise<void> {
  await db.cards.delete(id);
}

/** Identifiant pour une carte créée dans l'app. */
export function newCardId(matiere: string): string {
  const slug =
    matiere
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 20) || 'carte';
  return `${slug}-perso-${Date.now().toString(36)}`;
}

/* -------------------------------------- réponses -------------------------------------- */

/** Enregistre une réponse : nouvel état de la carte + ligne d'historique. Renvoie l'id du log. */
export async function recordAnswer(updated: CardRecord, log: ReviewLog): Promise<number> {
  return db.transaction('rw', db.cards, db.logs, async () => {
    await db.cards.put(updated);
    return (await db.logs.add(log)) as number;
  });
}

/** Annule une réponse : remet la carte dans son état d'avant et efface la ligne d'historique. */
export async function undoAnswer(before: CardRecord, logId: number): Promise<void> {
  await db.transaction('rw', db.cards, db.logs, async () => {
    await db.cards.put(before);
    await db.logs.delete(logId);
  });
}

export async function todayLogs(now: number, dayStartHour: number): Promise<ReviewLog[]> {
  return db.logs.where('day').equals(studyDayKey(now, dayStartHour)).toArray();
}

/** Cartes ratées au moins une fois pendant les `days` derniers jours. */
export async function recentErrorIds(now: number, days = 14): Promise<Set<string>> {
  const logs = await db.logs.where('ts').aboveOrEqual(now - days * DAY).toArray();
  return new Set(logs.filter((l) => !l.correct).map((l) => l.cardId));
}

/* -------------------------------------- sauvegarde ------------------------------------- */

export interface Backup {
  format: typeof BACKUP_FORMAT;
  app: 'revisions-qcu';
  exportedAt: number;
  settings: AppSettings;
  cards: CardRecord[];
  logs: ReviewLog[];
}

export async function buildBackup(now = Date.now()): Promise<Backup> {
  const [cards, logs, settings] = await Promise.all([db.cards.toArray(), db.logs.toArray(), getSettings()]);
  return { format: BACKUP_FORMAT, app: 'revisions-qcu', exportedAt: now, settings, cards, logs };
}

export function backupFileName(now = Date.now()): string {
  return `revisions-qcu-sauvegarde-${dateKey(new Date(now))}.json`;
}

export async function markExported(now = Date.now()): Promise<void> {
  await setMeta('lastExportAt', now);
}

/** Vérifie un fichier de sauvegarde. Lève une erreur en français s'il est inutilisable. */
export function parseBackup(raw: unknown): Backup {
  const b = raw as Partial<Backup> | null;
  if (!b || typeof b !== 'object') throw new Error("Ce fichier n'est pas une sauvegarde.");
  if ((b as { format?: unknown }).format === 'qcu-deck-v1') {
    throw new Error('Ce fichier est un paquet de cartes : importe-le depuis l’écran « Importer ».');
  }
  if (b.format !== BACKUP_FORMAT || !Array.isArray(b.cards) || !Array.isArray(b.logs)) {
    throw new Error("Ce fichier n'est pas une sauvegarde de cette application.");
  }
  const cards = b.cards.map((c, i) => {
    if (!c || typeof c.id !== 'string' || !Array.isArray(c.options)) {
      throw new Error(`Sauvegarde abîmée : carte n° ${i + 1} illisible.`);
    }
    return {
      ...c,
      suspended: !!c.suspended,
      flagged: !!c.flagged,
      tags: Array.isArray(c.tags) ? c.tags : [],
      order: typeof c.order === 'number' ? c.order : i,
      sched: { ...newCardState(), ...(c.sched ?? {}) },
    } satisfies CardRecord;
  });
  return {
    format: BACKUP_FORMAT,
    app: 'revisions-qcu',
    exportedAt: Number(b.exportedAt) || 0,
    settings: normalizeSettings(b.settings),
    cards,
    logs: b.logs.filter((l) => l && typeof l.cardId === 'string'),
  };
}

/** Remplace toutes les données par celles de la sauvegarde. */
export async function restoreBackup(b: Backup): Promise<void> {
  await db.transaction('rw', db.cards, db.logs, db.meta, async () => {
    await db.cards.clear();
    await db.logs.clear();
    await db.cards.bulkPut(b.cards);
    await db.logs.bulkPut(b.logs);
    await saveSettings(b.settings);
    await setMeta('lastExportAt', b.exportedAt || Date.now());
  });
}

/** Rappel d'export : dû si aucune sauvegarde depuis 7 jours (ou depuis la première utilisation). */
export async function backupStatus(now = Date.now()) {
  const [last, first, snooze] = await Promise.all([
    getMeta<number>('lastExportAt'),
    getMeta<number>('firstUseAt'),
    getMeta<number>('backupSnoozeUntil'),
  ]);
  const since = last ?? first ?? now;
  const daysSince = Math.floor((now - since) / DAY);
  return { last, daysSince, due: daysSince >= 7 && now >= (snooze ?? 0) };
}

export async function snoozeBackupReminder(now = Date.now()): Promise<void> {
  await setMeta('backupSnoozeUntil', now + 2 * DAY);
}

/**
 * Efface tout. On garde seulement la mémoire des paquets fournis déjà importés,
 * pour qu'ils ne se réimportent pas tout seuls au prochain démarrage
 * (ils restent disponibles dans l'écran « Importer des cartes »).
 */
export async function wipeAll(): Promise<void> {
  await db.transaction('rw', db.cards, db.logs, db.meta, async () => {
    const bundled = await db.meta.get('bundledDecks');
    await db.cards.clear();
    await db.logs.clear();
    await db.meta.clear();
    if (bundled) await db.meta.put(bundled);
  });
}
