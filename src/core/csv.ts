/**
 * Import CSV (par ex. exporté depuis Excel ou Google Sheets).
 * Colonnes attendues, séparées par des points-virgules :
 *   id;cours;question;option A;option B;option C;option D;bonne (A à D);explication
 * La ligne d'en-tête est facultative. La matière est choisie au moment de l'import.
 */
import { validateCards, type Issue, type ParsedDeck } from './validate';

/** Découpe un texte CSV en lignes et cellules (gère les guillemets et les retours à la ligne). */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  const src = text.replace(/^﻿/, ''); // BOM ajouté par Excel
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Devine le séparateur d'après la première ligne (point-virgule par défaut). */
export function detectDelimiter(text: string): string {
  const first = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => first.split(c).length - 1;
  if (count(';') >= 8) return ';';
  if (count('\t') >= 8) return '\t';
  if (count(',') >= 8 && count(';') === 0) return ',';
  return ';';
}

const LETTERS = ['A', 'B', 'C', 'D'];

/** Convertit un CSV en paquet validé, pour la matière `matiere`. */
export function csvToDeck(text: string, matiere: string): ParsedDeck {
  const rows = parseCsv(text);
  const name = matiere.trim();
  const fileError = (message: string): ParsedDeck => ({
    matiere: name,
    cards: [],
    errors: [{ where: '', message }],
    warnings: [],
    total: 0,
  });
  if (!name) return fileError('Indique la matière de ces cartes.');

  // On garde le numéro de ligne réel pour les messages d'erreur.
  let lines = rows.map((cells, i) => ({ cells, line: i + 1 }));
  lines = lines.filter((l) => l.cells.some((c) => c.trim() !== ''));
  if (lines.length && lines[0].cells[0]?.trim().toLowerCase() === 'id') lines = lines.slice(1);
  if (!lines.length) return fileError('Le fichier ne contient aucune carte.');

  const shapeErrors: Issue[] = [];
  const raws: unknown[] = [];
  const lineOf: number[] = [];
  for (const { cells, line } of lines) {
    if (cells.length < 8) {
      shapeErrors.push({
        where: `Ligne ${line}`,
        id: cells[0]?.trim() || undefined,
        message: `${cells.length} colonne(s) au lieu de 9 (vérifie le séparateur « ; »)`,
      });
      continue;
    }
    const [id, cours, question, a, b, c, d, bonne, ...rest] = cells;
    const letter = bonne.trim().toUpperCase();
    if (!LETTERS.includes(letter)) {
      shapeErrors.push({
        where: `Ligne ${line}`,
        id: id.trim() || undefined,
        message: `bonne réponse « ${bonne.trim()} » invalide : A, B, C ou D attendu`,
      });
      continue;
    }
    raws.push({
      id,
      cours,
      question,
      options: [a, b, c, d],
      bonne: LETTERS.indexOf(letter),
      explication: rest.join(';'),
      tags: [cours.trim()].filter(Boolean),
    });
    lineOf.push(line);
  }

  const res = validateCards(raws, name, (i) => `Ligne ${lineOf[i]}`);
  return {
    matiere: name,
    total: lines.length,
    cards: res.cards,
    errors: [...shapeErrors, ...res.errors],
    warnings: res.warnings,
  };
}
