/** Réglages (séance, méthode des J, planificateur) et sauvegarde des données. */
import { useEffect, useState } from 'preact/hooks';
import { db } from '../../data/db';
import {
  backupFileName,
  backupStatus,
  buildBackup,
  getSettings,
  markExported,
  parseBackup,
  restoreBackup,
  saveSettings,
  wipeAll,
} from '../../data/repo';
import { canShareFiles, downloadText, isPersisted, requestPersistence, shareText } from '../../data/device';
import { DEFAULT_SCHED } from '../../core/settings';
import { naturalCompare } from '../../core/queue';
import { formatDate, plural } from '../../core/format';
import type { AppSettings, SchedulerSettings } from '../../core/types';
import { Header, Icon, ListField, Loading, NumberField, Section, Toggle } from '../components';
import { go, href, toast, useLive } from '../lib';

/** Version affichée en bas des réglages (à garder égale à celle de package.json). */
const APP_VERSION = '1.0.0';

export function SettingsScreen() {
  const data = useLive(async () => ({
    settings: await getSettings(),
    subjects: [...new Set((await db.cards.toArray()).map((c) => c.matiere))].sort(naturalCompare),
  }));
  if (!data) return <Loading />;
  const { settings, subjects } = data;
  const sched = settings.sched;

  const save = (patch: Partial<AppSettings>) => saveSettings({ ...settings, ...patch });
  const saveSched = (patch: Partial<SchedulerSettings>) => save({ sched: { ...sched, ...patch } });
  const pct = (x: number) => Math.round(x * 100);

  return (
    <div class="page">
      <Header title="Réglages" />

      <a class="banner" href={href('/sauvegarde')}>
        <Icon name="save" />
        <span class="banner-text">
          <strong>Sauvegarde</strong>
          <span class="muted">Exporter ou restaurer toutes tes données (cartes, historique, réglages).</span>
        </span>
        <Icon name="chevron" />
      </a>

      <Section title="Séance">
        <div class="rows">
          <Toggle
            label="Mode rappel actif"
            hint="La question s’affiche seule : tu cherches la réponse avant de voir les propositions."
            checked={settings.activeRecall}
            onChange={(activeRecall) => save({ activeRecall })}
          />
          <Toggle
            label="Vibration à la réponse"
            hint="Android uniquement."
            checked={settings.vibration}
            onChange={(vibration) => save({ vibration })}
          />
          <NumberField
            label="Nouvelles cartes par jour"
            value={settings.newPerDay}
            min={0}
            max={9999}
            onChange={(newPerDay) => save({ newPerDay })}
          />
          <NumberField
            label="Révisions par jour"
            value={settings.reviewsPerDay}
            min={0}
            max={9999}
            onChange={(reviewsPerDay) => save({ reviewsPerDay })}
          />
        </div>
      </Section>

      <Section title="Méthode des J">
        <p class="muted small">
          Pour une matière en méthode des J, les cartes reviennent à des paliers fixes ({sched.jDays.map((d) => `J${d}`).join(', ')})
          comptés depuis le premier passage. Toute bonne réponse fait passer au palier suivant, une erreur fait repartir à J1.
        </p>
        <div class="rows">
          {subjects.length === 0 && <p class="muted">Aucune matière pour l’instant.</p>}
          {subjects.map((m) => (
            <Toggle
              key={m}
              label={m}
              checked={settings.jModeSubjects.includes(m)}
              onChange={(on) =>
                save({
                  jModeSubjects: on
                    ? [...settings.jModeSubjects, m]
                    : settings.jModeSubjects.filter((x) => x !== m),
                })
              }
            />
          ))}
          <ListField
            label="Paliers"
            hint="En jours depuis le premier passage."
            value={sched.jDays}
            onChange={(jDays) => saveSched({ jDays: [...new Set(jDays.map(Math.round))].sort((a, b) => a - b) })}
          />
        </div>
      </Section>

      <details class="section advanced">
        <summary class="section-title">Planificateur (avancé)</summary>
        <p class="muted small">
          Réglages de l’algorithme de répétition espacée (type Anki). Les valeurs par défaut conviennent dans la plupart
          des cas.
        </p>
        <div class="rows">
          <ListField
            label="Étapes d’apprentissage"
            hint="Délais en minutes, séparés par des espaces."
            suffix="min"
            value={sched.learningSteps}
            allowEmpty
            onChange={(learningSteps) => saveSched({ learningSteps })}
          />
          <ListField
            label="Étapes de réapprentissage"
            suffix="min"
            value={sched.relearningSteps}
            allowEmpty
            onChange={(relearningSteps) => saveSched({ relearningSteps })}
          />
          <NumberField
            label="Intervalle de sortie"
            hint="Après la dernière étape d’apprentissage."
            suffix="j"
            value={sched.graduatingInterval}
            min={1}
            max={365}
            onChange={(graduatingInterval) => saveSched({ graduatingInterval })}
          />
          <NumberField
            label="Intervalle « Facile » (carte nouvelle)"
            suffix="j"
            value={sched.easyInterval}
            min={1}
            max={365}
            onChange={(easyInterval) => saveSched({ easyInterval })}
          />
          <NumberField
            label="Intervalle après un oubli"
            suffix="j"
            value={sched.lapseInterval}
            min={1}
            max={365}
            onChange={(lapseInterval) => saveSched({ lapseInterval })}
          />
          <NumberField
            label="Facilité initiale"
            suffix="%"
            value={pct(sched.startingEase)}
            min={130}
            max={500}
            onChange={(v) => saveSched({ startingEase: v / 100 })}
          />
          <NumberField
            label="Facilité minimale"
            suffix="%"
            value={pct(sched.minimumEase)}
            min={100}
            max={500}
            onChange={(v) => saveSched({ minimumEase: v / 100 })}
          />
          <NumberField
            label="À revoir : baisse de facilité"
            suffix="pts"
            value={pct(sched.easeAgain)}
            min={0}
            max={100}
            onChange={(v) => saveSched({ easeAgain: v / 100 })}
          />
          <NumberField
            label="Difficile : baisse de facilité"
            suffix="pts"
            value={pct(sched.easeHard)}
            min={0}
            max={100}
            onChange={(v) => saveSched({ easeHard: v / 100 })}
          />
          <NumberField
            label="Facile : hausse de facilité"
            suffix="pts"
            value={pct(sched.easeEasy)}
            min={0}
            max={100}
            onChange={(v) => saveSched({ easeEasy: v / 100 })}
          />
          <NumberField
            label="Difficile : multiplicateur d’intervalle"
            suffix="%"
            value={pct(sched.hardFactor)}
            min={100}
            max={300}
            onChange={(v) => saveSched({ hardFactor: v / 100 })}
          />
          <NumberField
            label="Facile : bonus"
            suffix="%"
            value={pct(sched.easyBonus)}
            min={100}
            max={500}
            onChange={(v) => saveSched({ easyBonus: v / 100 })}
          />
          <NumberField
            label="Aléa sur les intervalles"
            hint="Au-delà de 2 jours. 0 pour désactiver."
            suffix="± %"
            value={pct(sched.fuzzFactor)}
            min={0}
            max={25}
            onChange={(v) => saveSched({ fuzzFactor: v / 100 })}
          />
          <NumberField
            label="Intervalle maximal"
            suffix="j"
            value={sched.maximumInterval}
            min={1}
            max={36500}
            onChange={(maximumInterval) => saveSched({ maximumInterval })}
          />
          <NumberField
            label="Sangsue à partir de"
            suffix="échecs"
            value={sched.leechThreshold}
            min={1}
            max={99}
            onChange={(leechThreshold) => saveSched({ leechThreshold })}
          />
          <NumberField
            label="Changement de jour"
            hint="Heure locale à laquelle une nouvelle journée commence."
            suffix="h"
            value={sched.dayStartHour}
            min={0}
            max={23}
            onChange={(dayStartHour) => saveSched({ dayStartHour })}
          />
        </div>
        <button
          class="btn secondary"
          onClick={() => {
            if (confirm('Rétablir les réglages du planificateur par défaut ?')) {
              save({ sched: { ...DEFAULT_SCHED } });
              toast('Réglages par défaut rétablis.');
            }
          }}
        >
          <Icon name="reset" /> Valeurs par défaut
        </button>
      </details>

      <Section title="Données">
        <p class="muted small">
          Toutes tes données restent sur ce téléphone (aucun compte, aucun serveur). Pense à exporter une sauvegarde
          régulièrement.
        </p>
        <button
          class="btn danger"
          onClick={async () => {
            if (
              confirm('Effacer toutes les cartes, l’historique et les réglages de ce téléphone ?') &&
              confirm('Dernière confirmation : cette action est définitive. Continuer ?')
            ) {
              await wipeAll();
              toast('Toutes les données ont été effacées.');
              go('/');
            }
          }}
        >
          <Icon name="trash" /> Tout effacer
        </button>
      </Section>

      <p class="muted small center">Révisions QCU · version {APP_VERSION}</p>
    </div>
  );
}

/* ------------------------------------------ sauvegarde ------------------------------------------ */

export function BackupScreen() {
  const status = useLive(() => backupStatus());
  const [prepared, setPrepared] = useState<{ name: string; text: string; cards: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const shareable = canShareFiles();

  async function prepare() {
    const b = await buildBackup();
    setPrepared({ name: backupFileName(b.exportedAt), text: JSON.stringify(b), cards: b.cards.length });
  }

  // La sauvegarde est préparée à l'ouverture : le partage (iPhone) doit partir directement du toucher.
  useEffect(() => {
    prepare();
    isPersisted().then(setPersisted);
  }, []);

  async function exported() {
    await markExported();
    toast('Sauvegarde exportée.');
  }

  async function onRestore(file: File | undefined) {
    if (!file) return;
    try {
      const backup = parseBackup(JSON.parse(await file.text()));
      const when = backup.exportedAt ? ` du ${formatDate(backup.exportedAt)}` : '';
      const ok = confirm(
        `Restaurer la sauvegarde${when} (${plural(backup.cards.length, 'carte')}) ?\n` +
          'Toutes les données actuelles de ce téléphone seront remplacées.',
      );
      if (!ok) return;
      await restoreBackup(backup);
      await prepare();
      toast('Sauvegarde restaurée.');
    } catch (e) {
      toast(e instanceof SyntaxError ? 'Ce fichier n’est pas un JSON valide.' : (e as Error).message, {
        tone: 'warn',
        duration: 7000,
      });
    }
  }

  return (
    <div class="page">
      <Header title="Sauvegarde" back="/reglages" />

      <Section title="Exporter">
        <p class="muted">
          Un seul fichier contient tout : cartes, historique de révision et réglages.{' '}
          {status?.last ? `Dernière sauvegarde : ${formatDate(status.last)}.` : 'Aucune sauvegarde pour l’instant.'}
        </p>
        <div class="stack">
          {shareable && (
            <button
              class="btn primary big"
              disabled={!prepared}
              onClick={async () => {
                if (prepared && (await shareText(prepared.name, prepared.text))) await exported();
              }}
            >
              <Icon name="share" /> Partager / Enregistrer dans Fichiers
            </button>
          )}
          <button
            class={`btn ${shareable ? 'secondary' : 'primary big'}`}
            disabled={!prepared}
            onClick={async () => {
              if (!prepared) return;
              downloadText(prepared.name, prepared.text);
              await exported();
            }}
          >
            <Icon name="download" /> Télécharger le fichier
          </button>
        </div>
        <p class="muted small">
          Range ce fichier hors du téléphone (Drive, iCloud, e-mail à toi-même). Un rappel s’affiche si tu n’as pas
          sauvegardé depuis 7 jours.
        </p>
      </Section>

      <Section title="Restaurer">
        <p class="muted">Remplace toutes les données de ce téléphone par celles d’un fichier de sauvegarde.</p>
        <label class="btn secondary file-btn">
          <Icon name="upload" /> Choisir une sauvegarde
          <input
            type="file"
            class="sr-only"
            onChange={(e) => {
              const input = e.currentTarget as HTMLInputElement;
              onRestore(input.files?.[0]);
              input.value = '';
            }}
          />
        </label>
      </Section>

      <Section title="Stockage">
        <p class="muted">
          {persisted === true
            ? 'Stockage persistant activé : le navigateur ne doit pas effacer tes données pour libérer de la place.'
            : persisted === false
              ? 'Stockage persistant non accordé : le navigateur pourrait effacer les données en cas de manque de place. Installe l’app sur l’écran d’accueil et exporte régulièrement.'
              : 'Ce navigateur ne précise pas si le stockage est persistant.'}
        </p>
        {persisted === false && (
          <button
            class="btn secondary"
            onClick={async () => {
              const ok = await requestPersistence();
              setPersisted(ok);
              toast(ok ? 'Stockage persistant accordé.' : 'Le navigateur a refusé pour l’instant (il décide seul).');
            }}
          >
            Demander le stockage persistant
          </button>
        )}
      </Section>
    </div>
  );
}
