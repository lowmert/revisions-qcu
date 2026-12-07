/** Tests de l'import : validation JSON, CSV, fusion avec les cartes existantes. */
import { describe, expect, it } from 'vitest';
import { validateDeck } from './validate';
import { csvToDeck, parseCsv } from './csv';
import { deckFingerprint, mergeImport } from './merge';
import { newCardState } from './scheduler';
import type { CardRecord } from './types';

const card = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  cours: 'Cours 1',
  question: `Question ${id} ?`,
  options: ['a', 'b', 'c', 'd'],
  bonne: 1,
  explication: 'Parce que.',
  tags: ['Cours 1'],
  ...extra,
});
const deck = (cartes: unknown[]) => ({ format: 'qcu-deck-v1', matiere: 'Droit', cartes });

describe('validation des paquets JSON', () => {
  it('accepte un paquet correct', () => {
    const res = validateDeck(deck([card('x1'), card('x2')]));
    expect(res.errors).toEqual([]);
    expect(res.cards).toHaveLength(2);
    expect(res.cards[0].matiere).toBe('Droit');
  });

  it('signale les erreurs carte par carte, avec numéro et id', () => {
    const res = validateDeck(
      deck([
        card('ok'),
        card('trois', { options: ['a', 'b', 'c'] }),
        card('index', { bonne: 4 }),
        card('ok'),
        card('', { question: '' }),
      ]),
    );
    expect(res.cards.map((c) => c.id)).toEqual(['ok']);
    const msgs = res.errors.map((e) => `${e.where}|${e.id ?? ''}|${e.message}`);
    expect(msgs).toContain('Carte n° 2|trois|3 proposition(s) au lieu de 4');
    expect(msgs.some((m) => m.startsWith('Carte n° 3|index|index de bonne réponse invalide'))).toBe(true);
    expect(msgs).toContain('Carte n° 4|ok|id en double (déjà utilisé par : Carte n° 1)');
    expect(msgs).toContain('Carte n° 5||id manquant');
    expect(msgs).toContain('Carte n° 5||question manquante');
  });

  it('refuse un fichier qui n’est pas un paquet, et reconnaît une sauvegarde', () => {
    expect(validateDeck({ format: 'autre' }).errors[0].message).toMatch(/Format inconnu/);
    expect(validateDeck({ format: 'qcu-backup-v1' }).errors[0].message).toMatch(/sauvegarde/);
    expect(validateDeck([]).errors).toHaveLength(1);
  });

  it('avertit (sans rejeter) quand l’explication manque', () => {
    const res = validateDeck(deck([card('x', { explication: undefined })]));
    expect(res.cards).toHaveLength(1);
    expect(res.warnings[0].message).toBe('pas d’explication');
  });

  // Tous les paquets fournis dans le dossier « paquets » doivent être valides.
  const shipped = import.meta.glob('/paquets/*.json', { eager: true, import: 'default' });
  it('les paquets du dossier « paquets » sont valides', () => {
    for (const [path, raw] of Object.entries(shipped)) {
      const res = validateDeck(raw);
      expect(res.errors, path).toEqual([]);
      expect(res.cards.length, path).toBe(res.total);
    }
  });

  // Garde-fou : un même id dans deux paquets ferait écraser une carte par une autre
  // (la dernière importée remplacerait la première et récupérerait son historique).
  it('aucun id n\'est utilisé dans deux paquets différents', () => {
    const owner = new Map<string, string>();
    const doublons: string[] = [];
    for (const [path, raw] of Object.entries(shipped)) {
      const file = path.replace('/paquets/', '');
      for (const c of validateDeck(raw).cards) {
        const first = owner.get(c.id);
        if (first && first !== file) doublons.push(`${c.id} : dans ${first} et dans ${file}`);
        else owner.set(c.id, file);
      }
    }
    expect(doublons, 'Ids en double entre paquets : renumérote les nouvelles cartes').toEqual([]);
  });

  it('le paquet de droit contient 184 cartes', () => {
    const droit = shipped['/paquets/droit-cours-1-a-4.json'];
    if (!droit) return; // paquet retiré du dépôt : rien à vérifier
    const res = validateDeck(droit);
    expect(res.matiere).toBe('Introduction au droit');
    expect(res.cards).toHaveLength(184);
  });
});

describe('import CSV', () => {
  it('lit les guillemets, les points-virgules et les retours à la ligne dans une cellule', () => {
    const rows = parseCsv('a;"b;c";"d ""e"""\r\n"f\ng";h;i\n');
    expect(rows).toEqual([
      ['a', 'b;c', 'd "e"'],
      ['f\ng', 'h', 'i'],
    ]);
  });

  it('convertit les lignes en cartes (bonne réponse A à D), en-tête facultatif', () => {
    const csv = [
      '﻿id;cours;question;option A;option B;option C;option D;bonne (A à D);explication',
      'c1;Cours 1;Combien ?;1;2;3;4;C;Trois.',
      'c2;Cours 2;Qui ?;Moi;Toi;Lui;Elle;a;',
    ].join('\n');
    const res = csvToDeck(csv, 'Statistique');
    expect(res.errors).toEqual([]);
    expect(res.cards).toHaveLength(2);
    expect(res.cards[0]).toMatchObject({ id: 'c1', matiere: 'Statistique', bonne: 2, explication: 'Trois.' });
    expect(res.cards[1].bonne).toBe(0);
    expect(res.warnings[0]).toMatchObject({ where: 'Ligne 3', id: 'c2', message: 'explication vide' });
  });

  it('signale lettre invalide et colonnes manquantes avec le numéro de ligne', () => {
    const res = csvToDeck('c1;Cours 1;Q;1;2;3;4;E;x\nc2;Cours 1;Q;1;2', 'Maths');
    expect(res.cards).toHaveLength(0);
    expect(res.errors.map((e) => e.where)).toEqual(['Ligne 1', 'Ligne 2']);
    expect(res.errors[0]).toMatchObject({ id: 'c1', message: 'bonne réponse « E » invalide : A, B, C ou D attendu' });
    expect(res.errors[1].message).toMatch(/colonne/);
  });

  it('exige une matière', () => {
    expect(csvToDeck('c1;Cours 1;Q;1;2;3;4;A;x', ' ').errors[0].message).toMatch(/matière/);
  });
});

describe('empreinte des paquets fournis (import automatique)', () => {
  it('ne change que si le contenu change', () => {
    const a = validateDeck(deck([card('x1'), card('x2')])).cards;
    const same = validateDeck(deck([card('x1'), card('x2')])).cards;
    const edited = validateDeck(deck([card('x1'), card('x2', { explication: 'Autre.' })])).cards;
    const longer = validateDeck(deck([card('x1'), card('x2'), card('x3')])).cards;
    expect(deckFingerprint(a)).toBe(deckFingerprint(same));
    expect(deckFingerprint(a)).not.toBe(deckFingerprint(edited));
    expect(deckFingerprint(a)).not.toBe(deckFingerprint(longer));
  });
});

describe('réimport d’un paquet', () => {
  it('met à jour le contenu sans effacer l’historique de révision', () => {
    const studied: CardRecord = {
      ...validateDeck(deck([card('x1')])).cards[0],
      order: 0,
      createdAt: 1,
      updatedAt: 1,
      suspended: true,
      flagged: true,
      sched: { ...newCardState(), queue: 'review', interval: 12, ease: 2.2, reps: 7, lapses: 1 },
    };
    const existing = new Map([[studied.id, studied]]);
    const incoming = validateDeck(
      deck([card('x1', { question: 'Question corrigée ?' }), card('x2')]),
    ).cards;

    const res = mergeImport(existing, incoming, 1000, 1);
    expect(res).toMatchObject({ added: 1, updated: 1, unchanged: 0 });
    const updated = res.records.find((r) => r.id === 'x1')!;
    expect(updated.question).toBe('Question corrigée ?');
    expect(updated.sched).toEqual(studied.sched);
    expect(updated.suspended).toBe(true);
    expect(updated.flagged).toBe(true);
    expect(updated.order).toBe(0);
    const added = res.records.find((r) => r.id === 'x2')!;
    expect(added.sched.queue).toBe('new');
    expect(added.order).toBe(1);

    // Réimporter exactement le même fichier ne change rien.
    const again = mergeImport(new Map(res.records.map((r) => [r.id, r])), incoming, 2000, 2);
    expect(again).toMatchObject({ added: 0, updated: 0, unchanged: 2, records: [] });
  });
});
