/**
 * Import de cartes : paquets fournis avec l'app, fichier JSON « qcu-deck-v1 » ou CSV.
 * Le fichier est d'abord vérifié et résumé (nouvelles / mises à jour / erreurs), puis importé
 * seulement après confirmation.
 */
import { useEffect, useState } from 'preact/hooks';
import { db } from '../../data/db';
import { importContents, previewImport } from '../../data/repo';
import { bundledDecks, requestPersistence } from '../../data/device';
import type { MergeResult } from '../../core/merge';
import { csvToDeck } from '../../core/csv';
import { validateDeck, type Issue, type ParsedDeck } from '../../core/validate';
import { naturalCompare } from '../../core/queue';
import { plural } from '../../core/format';
import { Header, Icon, Section } from '../components';
import { href, toast, useLive } from '../lib';

type Source = { kind: 'json'; name: string; raw: unknown } | { kind: 'csv'; name: string; text: string };

/** Lit un fichier en UTF-8 ; à défaut en Windows-1252 (CSV « classique » d'Excel), pour garder les accents. */
async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
}

export function ImportScreen() {
  const [source, setSource] = useState<Source | null>(null);
  const [csvMatiere, setCsvMatiere] = useState('');
  const [parsed, setParsed] = useState<ParsedDeck | null>(null);
  const [preview, setPreview] = useState<MergeResult | null>(null);
  const [done, setDone] = useState<(MergeResult & { matiere: string }) | null>(null);
  const [fileError, setFileError] = useState('');
  const [busy, setBusy] = useState(false);
  const subjects = useLive(async () =>
    [...new Set((await db.cards.toArray()).map((c) => c.matiere))].sort(naturalCompare),
  );

  // Vérification + simulation à chaque changement de fichier (ou de matière pour un CSV).
  useEffect(() => {
    if (!source) return;
    const p = source.kind === 'json' ? validateDeck(source.raw) : csvToDeck(source.text, csvMatiere);
    setParsed(p);
    setPreview(null);
    if (p.cards.length) previewImport(p.cards).then(setPreview);
  }, [source, csvMatiere]);

  function reset() {
    setSource(null);
    setParsed(null);
    setPreview(null);
    setDone(null);
    setFileError('');
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    reset();
    const text = await readText(file);
    const trimmed = text.trim();
    const looksJson = trimmed.startsWith('{') || trimmed.startsWith('[');
    if (/\.csv$/i.test(file.name) || /\.txt$/i.test(file.name) || !looksJson) {
      setSource({ kind: 'csv', name: file.name, text });
      return;
    }
    try {
      setSource({ kind: 'json', name: file.name, raw: JSON.parse(text) });
    } catch (e) {
      setFileError(`Le fichier « ${file.name} » n’est pas un JSON valide (${(e as Error).message}).`);
    }
  }

  async function onBundled(deck: (typeof bundledDecks)[number]) {
    reset();
    setSource({ kind: 'json', name: deck.name, raw: await deck.load() });
  }

  async function confirmImport() {
    if (!parsed?.cards.length) return;
    setBusy(true);
    try {
      const res = await importContents(parsed.cards);
      setDone({ ...res, matiere: parsed.matiere });
      setSource(null);
      setParsed(null);
      setPreview(null);
      await requestPersistence(); // demande au navigateur de ne pas effacer les données
      toast(`${parsed.matiere} : import terminé.`);
    } catch (e) {
      console.error(e);
      toast('L’import a échoué. Réessaie.', { tone: 'warn' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="page">
      <Header title="Importer des cartes" back="/cartes" />

      {done && (
        <div class="notice success">
          <p>
            <strong>{done.matiere}</strong> : {plural(done.added, 'carte ajoutée', 'cartes ajoutées')},{' '}
            {plural(done.updated, 'carte mise à jour', 'cartes mises à jour')}
            {done.unchanged > 0 && `, ${plural(done.unchanged, 'carte inchangée', 'cartes inchangées')}`}.
          </p>
          <a class="btn primary" href={href('/')}>
            Aller réviser
          </a>
        </div>
      )}

      {!source && (
        <>
          {bundledDecks.length > 0 && (
            <Section title="Paquets fournis avec l’app">
              <p class="muted small">
                Ils s’importent tout seuls à l’ouverture de l’app quand ils sont nouveaux ou modifiés. Tu peux aussi
                les réimporter ici.
              </p>
              <ul class="list">
                {bundledDecks.map((d) => (
                  <li key={d.name}>
                    <button class="list-item" onClick={() => onBundled(d)}>
                      <Icon name="cards" />
                      <span class="list-text">
                        <span>{d.name.replace(/\.json$/i, '')}</span>
                        <small class="muted">Vérifier puis importer</small>
                      </span>
                      <Icon name="chevron" />
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="Depuis un fichier">
            <label class="btn primary big file-btn">
              <Icon name="upload" /> Choisir un fichier (JSON ou CSV)
              <input
                type="file"
                class="sr-only"
                onChange={(e) => {
                  const input = e.currentTarget as HTMLInputElement;
                  onFile(input.files?.[0]);
                  input.value = '';
                }}
              />
            </label>
            {fileError && (
              <p class="errors" role="alert">
                {fileError}
              </p>
            )}
            <details class="help">
              <summary>Formats acceptés</summary>
              <p>
                <strong>JSON</strong> : un paquet au format <code>qcu-deck-v1</code> (une matière, une liste de cartes
                avec <code>id</code>, <code>cours</code>, <code>question</code>, 4 <code>options</code>,{' '}
                <code>bonne</code> de 0 à 3, <code>explication</code>, <code>tags</code>).
              </p>
              <p>
                <strong>CSV</strong> (Excel, Google Sheets), séparé par des points-virgules, une carte par ligne :
              </p>
              <pre>id;cours;question;option A;option B;option C;option D;bonne (A à D);explication</pre>
              <p>
                Réimporter un paquet met à jour les cartes de même <code>id</code> sans effacer leur historique de
                révision. Les cartes absentes du fichier ne sont pas supprimées.
              </p>
            </details>
          </Section>
        </>
      )}

      {source && parsed && (
        <Section title={`Vérification de « ${source.name} »`}>
          {source.kind === 'csv' && (
            <label class="field">
              <span>Matière de ces cartes</span>
              <input
                list="import-subjects"
                value={csvMatiere}
                placeholder="Ex. : Statistique"
                onInput={(e) => setCsvMatiere((e.currentTarget as HTMLInputElement).value)}
              />
              <datalist id="import-subjects">
                {(subjects ?? []).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </label>
          )}

          {parsed.matiere && parsed.total > 0 && (
            <dl class="facts">
              <div>
                <dt>Matière</dt>
                <dd>{parsed.matiere}</dd>
              </div>
              <div>
                <dt>Cartes valides</dt>
                <dd>
                  {parsed.cards.length} / {parsed.total}
                </dd>
              </div>
              {preview && (
                <>
                  <div>
                    <dt>Nouvelles</dt>
                    <dd>{preview.added}</dd>
                  </div>
                  <div>
                    <dt>Mises à jour</dt>
                    <dd>{preview.updated}</dd>
                  </div>
                </>
              )}
            </dl>
          )}
          {preview && preview.unchanged > 0 && (
            <p class="muted small">
              {plural(preview.unchanged, 'carte déjà à jour', 'cartes déjà à jour')} (rien ne changera pour elles).
            </p>
          )}

          <IssueList title="Erreurs (cartes ignorées)" issues={parsed.errors} tone="error" />
          <IssueList title="Avertissements" issues={parsed.warnings} tone="warn" collapsed />

          <div class="stack">
            <button
              class="btn primary big"
              disabled={busy || !parsed.cards.length || !preview || preview.added + preview.updated === 0}
              onClick={confirmImport}
            >
              {!parsed.cards.length
                ? 'Aucune carte à importer'
                : preview && preview.added + preview.updated === 0
                  ? 'Tout est déjà à jour'
                  : parsed.errors.length
                    ? parsed.cards.length === 1
                      ? 'Importer la carte valide'
                      : `Importer les ${parsed.cards.length} cartes valides`
                    : `Importer ${plural(parsed.cards.length, 'carte')}`}
            </button>
            <button class="btn secondary" onClick={reset}>
              Annuler
            </button>
          </div>
        </Section>
      )}
    </div>
  );
}

function IssueList({
  title,
  issues,
  tone,
  collapsed = false,
}: {
  title: string;
  issues: Issue[];
  tone: 'error' | 'warn';
  collapsed?: boolean;
}) {
  if (!issues.length) return null;
  const shown = issues.slice(0, 100);
  const body = (
    <ul>
      {shown.map((i, k) => (
        <li key={k}>
          {i.where && <strong>{i.where}</strong>}
          {i.id && <code> {i.id}</code>}
          {(i.where || i.id) && ' : '}
          {i.message}
        </li>
      ))}
      {issues.length > shown.length && <li>… et {issues.length - shown.length} autres.</li>}
    </ul>
  );
  return collapsed ? (
    <details class={`issues ${tone}`}>
      <summary>
        {title} ({issues.length})
      </summary>
      {body}
    </details>
  ) : (
    <div class={`issues ${tone}`} role="alert">
      <strong>
        {title} ({issues.length})
      </strong>
      {body}
    </div>
  );
}
