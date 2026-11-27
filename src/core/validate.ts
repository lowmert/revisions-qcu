/**
 * Validation des paquets de cartes importés (JSON « qcu-deck-v1 » ou CSV).
 * Chaque problème est décrit en français, avec le numéro de la carte et son id.
 */
import type { CardContent } from './types';

export const DECK_FORMAT = 'qcu-deck-v1';
export const BACKUP_FORMAT = 'qcu-backup-v1';

export interface Issue {
  /** « Carte n° 12 » ou « Ligne 5 » ; vide pour un problème qui concerne tout le fichier. */
  where: string;
  id?: string;
  message: string;
}

export interface ParsedDeck {
  matiere: string;
  cards: CardContent[];
  /** Cartes rejetées ou fichier invalide. */
  errors: Issue[];
  /** Cartes importées mais à vérifier (explication manquante…). */
  warnings: Issue[];
  /** Nombre de cartes trouvées dans le fichier. */
  total: number;
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');

/** Valide un paquet JSON déjà lu (`JSON.parse`). */
export function validateDeck(raw: unknown): ParsedDeck {
  const empty = (message: string): ParsedDeck => ({
    matiere: '',
    cards: [],
    errors: [{ where: '', message }],
    warnings: [],
    total: 0,
  });
  if (!isObj(raw)) return empty("Le fichier n'est pas un paquet de cartes (objet JSON attendu).");
  if (raw.format === BACKUP_FORMAT) {
    return empty('Ce fichier est une sauvegarde complète : restaure-le depuis Réglages → Sauvegarde.');
  }
  if (raw.format !== DECK_FORMAT) {
    return empty(`Format inconnu : le champ "format" doit valoir "${DECK_FORMAT}".`);
  }
  const matiere = str(raw.matiere);
  if (!matiere) return empty('Le champ "matiere" est manquant ou vide.');
  if (!Array.isArray(raw.cartes)) return empty('Le champ "cartes" doit être une liste.');
  if (raw.cartes.length === 0) return empty('Le paquet ne contient aucune carte.');

  return { matiere, total: raw.cartes.length, ...validateCards(raw.cartes, matiere, (i) => `Carte n° ${i + 1}`) };
}

/** Valide une liste de cartes brutes. `where(i)` décrit l'emplacement de la carte n° i. */
export function validateCards(
  rawCards: readonly unknown[],
  matiere: string,
  where: (index: number) => string,
): { cards: CardContent[]; errors: Issue[]; warnings: Issue[] } {
  const cards: CardContent[] = [];
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const seen = new Map<string, number>();

  rawCards.forEach((raw, i) => {
    const res = validateCard(raw, matiere);
    const id = res.card?.id ?? (isObj(raw) ? str(raw.id) || undefined : undefined);
    if (id && seen.has(id)) {
      res.errors.push(`id en double (déjà utilisé par : ${where(seen.get(id)!)})`);
    } else if (id) {
      seen.set(id, i);
    }
    for (const message of res.errors) errors.push({ where: where(i), id, message });
    for (const message of res.warnings) warnings.push({ where: where(i), id, message });
    if (res.card && res.errors.length === 0) cards.push(res.card);
  });
  return { cards, errors, warnings };
}

/** Valide une seule carte (utilisé aussi par l'éditeur). */
export function validateCard(
  raw: unknown,
  matiere: string,
): { card?: CardContent; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObj(raw)) return { errors: ['ce n’est pas une carte (objet attendu)'], warnings };

  const id = str(raw.id);
  const cours = str(raw.cours);
  const question = str(raw.question);
  if (!id) errors.push('id manquant');
  if (!cours) errors.push('cours manquant');
  if (!question) errors.push('question manquante');

  let options: string[] = [];
  if (!Array.isArray(raw.options)) {
    errors.push('"options" doit être une liste de 4 propositions');
  } else {
    if (raw.options.length !== 4) {
      errors.push(`${raw.options.length} proposition(s) au lieu de 4`);
    }
    options = raw.options.map(str);
    const blanks = options.filter((o) => !o).length;
    if (blanks) errors.push(`${blanks} proposition(s) vide(s) ou non textuelle(s)`);
    if (new Set(options.map((o) => o.toLowerCase())).size < options.length && !blanks) {
      warnings.push('deux propositions identiques');
    }
  }

  const bonne = raw.bonne;
  if (typeof bonne !== 'number' || !Number.isInteger(bonne) || bonne < 0 || bonne > 3) {
    errors.push(`index de bonne réponse invalide (${JSON.stringify(bonne ?? null)}) : un entier de 0 à 3 est attendu`);
  }

  let explication = '';
  if (raw.explication === undefined || raw.explication === null) {
    warnings.push('pas d’explication');
  } else if (typeof raw.explication !== 'string') {
    errors.push('"explication" doit être du texte');
  } else {
    explication = raw.explication.trim();
    if (!explication) warnings.push('explication vide');
  }

  let tags: string[] = [];
  if (raw.tags !== undefined) {
    if (Array.isArray(raw.tags)) tags = raw.tags.map(str).filter(Boolean);
    else warnings.push('"tags" ignoré (une liste est attendue)');
  }

  if (errors.length) return { errors, warnings };
  return {
    card: { id, matiere, cours, question, options, bonne: bonne as number, explication, tags },
    errors,
    warnings,
  };
}
