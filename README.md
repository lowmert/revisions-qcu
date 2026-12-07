# Révisions QCU

Une application de révision de QCU (une question, quatre propositions, une seule bonne réponse) fondée sur la **répétition espacée**, comme Anki :

- elle s'installe sur ton téléphone comme une vraie application (iPhone et Android) ;
- elle fonctionne **entièrement hors ligne** après la première ouverture ;
- **aucun compte, aucun serveur** : tes cartes et ton historique restent sur ton téléphone ;
- elle est gratuite à héberger (GitHub Pages).

Ce guide t'explique tout, **sans connaissances techniques**, en quatre étapes :

1. [Mettre l'application en ligne](#1-mettre-lapplication-en-ligne-une-seule-fois-environ-15-minutes) (une seule fois)
2. [L'installer sur ton téléphone](#2-installer-lapp-sur-ton-téléphone)
3. [Importer tes cartes](#3-importer-tes-cartes)
4. [Faire une sauvegarde](#5-sauvegarder-tes-données)

Ensuite : [comment réviser](#4-réviser), [mettre à jour l'app ou ajouter un paquet](#6-mettre-à-jour-lapp-ou-ajouter-un-paquet), [en cas de problème](#7-en-cas-de-problème), [les choix faits](#8-choix-faits-quand-la-consigne-laissait-un-doute) et [la partie technique](#9-partie-technique).

---

## 1. Mettre l'application en ligne (une seule fois, environ 15 minutes)

Tu vas déposer les fichiers du projet sur **GitHub**, un site qui héberge gratuitement des projets. GitHub construira l'application tout seul et la publiera à une adresse du type `https://ton-pseudo.github.io/revisions-qcu/`.

> Fais ces étapes **sur un ordinateur**, c'est beaucoup plus simple que sur un téléphone.

### 1.1 Créer un compte GitHub

1. Va sur [github.com/signup](https://github.com/signup).
2. Saisis ton adresse e-mail, choisis un mot de passe et un **pseudo**. Le pseudo apparaîtra dans l'adresse de ton app : choisis-le court et sans majuscules, par exemple `loris-eco`.
3. Valide ton adresse e-mail avec le code reçu.
4. Si GitHub te propose une offre, garde l'offre **gratuite** (« Free »).

### 1.2 Créer le dépôt (le « dossier » du projet sur GitHub)

1. Une fois connecté, clique sur le **+** en haut à droite, puis sur **New repository**.
2. **Repository name** : `revisions-qcu`. Tu peux choisir un autre nom : il apparaîtra simplement dans l'adresse de l'app.
3. Choisis **Public**. C'est obligatoire pour GitHub Pages gratuit. Le code sera visible de tous, mais **tes données de révision ne le seront jamais** : elles ne quittent pas ton téléphone.
4. Coche **Add a README file**.
5. Clique sur **Create repository**.

### 1.3 Activer GitHub Pages

1. Dans ton dépôt, clique sur l'onglet **Settings** (l'icône ⚙️ en haut).
2. Dans le menu de gauche, clique sur **Pages**.
3. Sous **Build and deployment**, dans la liste **Source**, choisis **GitHub Actions**.

C'est tout : il n'y a rien d'autre à régler sur cette page.

### 1.4 Envoyer les fichiers

1. Reviens à la page principale du dépôt (onglet **Code**).
2. Clique sur **Add file**, puis sur **Upload files**.
3. Sur ton ordinateur, ouvre le dossier du projet (celui qui contient ce fichier `README.md`).
4. Sélectionne **tout son contenu** (Ctrl + A sur Windows, Cmd + A sur Mac) et fais-le **glisser** dans la page GitHub. Si des dossiers `node_modules` ou `dist` existent, ne les envoie pas : ils sont recréés automatiquement.
5. Vérifie que la liste contient bien le dossier **`.github`** (il contient le « robot » qui publie l'app) ainsi que `src`, `public`, `paquets`, `package.json`, etc.
6. En bas de la page, clique sur **Commit changes**.

> **Sur Mac**, les dossiers qui commencent par un point (`.github`) sont cachés dans le Finder. Appuie sur **Cmd + Maj + .** pour les afficher avant de sélectionner les fichiers.
>
> **Si le dossier `.github` n'a pas été envoyé**, crée le fichier à la main. Clique sur **Add file**, puis **Create new file**. Comme nom, tape exactement `.github/workflows/deploy.yml`. Colle le contenu du fichier `deploy.yml` du projet (ouvre-le avec le Bloc-notes), puis clique sur **Commit changes**.

### 1.5 Attendre la publication

1. Clique sur l'onglet **Actions** de ton dépôt. Une ligne « Publier sur GitHub Pages » est en cours (rond jaune).
2. Après 1 à 3 minutes, elle passe au **vert ✓**.
3. Ton app est en ligne à l'adresse `https://ton-pseudo.github.io/revisions-qcu/`. Tu retrouves aussi ce lien dans **Settings**, puis **Pages**, à la ligne « Your site is live at… ».

Si la ligne devient **rouge ✗**, va voir la section [En cas de problème](#7-en-cas-de-problème).

---

## 2. Installer l'app sur ton téléphone

### iPhone

1. Ouvre **Safari**, pas un autre navigateur, et va à l'adresse de ton app.
2. Touche le bouton **Partager** (le carré avec une flèche vers le haut).
3. Fais défiler la liste et touche **Sur l'écran d'accueil**, puis **Ajouter**.
4. Ouvre l'app avec sa nouvelle icône. Au premier lancement, un message indique « L'app est prête : elle fonctionne maintenant hors ligne ».

> ⚠️ Sur iPhone, l'app installée et l'onglet Safari **ne partagent pas leurs données**. Importe donc tes cartes et révise **depuis l'icône de l'écran d'accueil**, jamais dans Safari.

### Android

1. Ouvre **Chrome** et va à l'adresse de ton app.
2. Touche le menu **⋮** en haut à droite, puis **Installer l'application**. Selon la version, l'option s'appelle aussi « Ajouter à l'écran d'accueil ».
3. Confirme avec **Installer**. L'icône apparaît avec tes autres applications.

### Vérifier le mode avion

Ouvre l'app une première fois avec du réseau, puis active le **mode avion** et rouvre-la : tout fonctionne, y compris les séances, l'import du paquet fourni et les statistiques.

---

## 3. Importer tes cartes

### Les paquets fournis : import automatique

Tout paquet placé dans le dossier `paquets` du dépôt (comme `droit-cours-1-a-4.json`, 184 cartes) est **intégré à l'app et importé tout seul** à l'ouverture, dès qu'il est nouveau ou modifié. Un message indique alors combien de cartes ont été ajoutées ou mises à jour. Ton historique de révision est toujours conservé.

Tu peux aussi le réimporter à la main : touche **Importer des cartes** (ou l'onglet **Cartes**, puis ↑), puis le nom du paquet sous **Paquets fournis avec l'app**.

Un paquet inchangé n'est pas réimporté : une carte que tu supprimes dans l'app ne revient donc pas, sauf si le paquet qui la contient est modifié.

> Le dépôt étant public, ce paquet est lui aussi visible en ligne. Si tu préfères qu'il ne le soit pas, supprime le fichier `paquets/droit-cours-1-a-4.json` sur GitHub : ouvre le fichier, clique sur **⋯**, puis **Delete file**. Ensuite, importe-le depuis un fichier, comme expliqué ci-dessous.

### Depuis un fichier (JSON ou CSV)

1. Mets le fichier sur ton téléphone : envoie-le-toi par e-mail, ou dépose-le sur Google Drive, iCloud Drive, ou par AirDrop.
2. Dans l'app, va dans **Importer des cartes**, puis **Choisir un fichier**, et sélectionne-le. Sur iPhone, il se trouve dans l'app Fichiers ; sur Android, dans Téléchargements ou Drive.
3. Lis le résumé. **Les erreurs sont listées carte par carte**, avec le numéro et l'id : carte sans 4 propositions, index de bonne réponse invalide, id en double… Les cartes valides peuvent être importées quand même.

**Réimporter** un paquet (par exemple après avoir corrigé des questions) met à jour les cartes de même `id` **sans effacer leur historique de révision**. Les cartes absentes du nouveau fichier ne sont pas supprimées.

#### Format JSON

```json
{
  "format": "qcu-deck-v1",
  "matiere": "Introduction au droit",
  "cartes": [
    { "id": "droit-c1-001", "cours": "Cours 1", "question": "…",
      "options": ["…", "…", "…", "…"], "bonne": 1,
      "explication": "…", "tags": ["Cours 1", "Notions"] }
  ]
}
```

`bonne` est la position de la bonne réponse dans `options`, **en comptant à partir de 0** (0 = première, 3 = dernière).

#### Format CSV (Excel, Google Sheets)

Une carte par ligne, colonnes séparées par des points-virgules. La ligne d'en-tête est facultative :

```
id;cours;question;option A;option B;option C;option D;bonne (A à D);explication
stat-c1-001;Cours 1;Quelle mesure résiste aux valeurs extrêmes ?;La moyenne;La médiane;L'étendue;La variance;B;La médiane ne dépend que du rang.
```

- Dans Excel, choisis **Fichier**, **Enregistrer sous**, puis **CSV UTF-8** ou **CSV (séparateur : point-virgule)**. Les deux fonctionnent.
- La matière n'est pas dans le fichier : l'app te la demande au moment de l'import.
- Chaque carte doit avoir un `id` unique et qui ne change pas, par exemple `stat-c1-001`. C'est lui qui permet de mettre une carte à jour sans perdre son historique.

### Créer ou corriger une carte dans l'app

Onglet **Cartes**, puis **+** pour créer une carte. Pour en corriger une, touche-la, puis **Modifier**. Attention : si tu réimportes ensuite le paquet d'origine, il remplacera tes corrections pour cette carte. Corrige donc aussi le fichier.

---

## 4. Réviser

### L'accueil

Il affiche ce qui est à faire aujourd'hui, par matière et par cours, en trois couleurs comme dans Anki :
**bleu** pour les nouvelles cartes, **rouge** pour celles en apprentissage, **vert** pour celles à réviser.

- Le grand bouton **Réviser** lance une séance sur toutes les matières.
- Touche une matière ou un cours pour réviser seulement celui-ci.

Limites par défaut : **20 nouvelles cartes** et **200 révisions par jour**. La journée change à **4 h du matin** : réviser à 1 h compte encore pour la veille.

### Une séance

1. **Rappel actif** (désactivable dans les réglages) : la question s'affiche seule. Cherche la réponse dans ta tête, puis touche **Voir les propositions**.
2. Les 4 propositions sont **mélangées à chaque passage**. Tu ne peux donc pas retenir « c'est la B ».
3. Touche ta réponse : la bonne s'affiche **en vert**, ton erreur éventuelle **en orange**, puis l'explication. Sur Android, le téléphone vibre légèrement.
4. Note-toi avec les boutons en bas de l'écran. Sous chaque bouton, l'app indique dans combien de temps tu reverras la carte.

| Ta réponse | Bouton | Ce qui se passe |
|---|---|---|
| Fausse | **Continuer** (« À revoir », automatique) | La carte revient dans quelques minutes, puis demain |
| Juste, mais tu as hésité | **Difficile** | Intervalle × 1,2 ; la carte devient un peu « plus difficile » |
| Juste, tu savais | **Correct** | Intervalle × facilité (× 2,5 au départ) |
| Juste, c'était évident | **Facile** | Intervalle × facilité × 1,3 ; la carte devient « plus facile » |

- **Annuler** (↶ en haut à droite) : annule le choix affiché, sinon ta dernière réponse notée.
- **Fin de séance** : cartes vues, taux de réussite, temps passé et **sangsues** détectées.
- **Sangsue** : une carte ratée 8 fois. L'app te la signale pour que tu la **reformules** ou que tu **retravailles ce point dans le cours**. Les sangsues sont listées sur l'accueil et dans l'onglet Cartes (filtre « Sangsues »).

### La méthode des J (facultative, par matière)

Dans **Réglages**, puis **Méthode des J**, active-la pour une matière. Ses cartes reviennent alors à des dates fixes comptées depuis le premier passage : **J1, J3, J7, J14, J30**, puis tous les 30 jours. Une bonne réponse fait passer au palier suivant ; **une erreur fait repartir la carte à J1**.

### S'entraîner librement

L'onglet **S'entraîner** permet de travailler un cours, une matière, **tes erreurs récentes** (14 derniers jours) ou tes cartes marquées, **sans aucun effet** sur la planification ni sur les statistiques. Pratique la veille d'un partiel.

### Les statistiques

- **Rétention sur 30 jours** : part des révisions réussies sur les cartes déjà apprises.
- **Prévision** des révisions des 14 prochains jours.
- **Calendrier de régularité**, avec ta série de jours en cours et ton record.
- **Maîtrise par cours** : part des cartes revues avec un intervalle de 21 jours ou plus.

### Rechercher, suspendre, marquer

Onglet **Cartes** : recherche par mot (sans souci des accents), filtres par matière, cours et état. Touche une carte pour la **suspendre** (elle n'est plus proposée), la **marquer**, la **modifier**, la **remettre à zéro** ou la **supprimer**.

---

## 5. Sauvegarder tes données

Tes cartes et ton historique ne vivent **que sur ton téléphone**. Si tu le perds ou si tu désinstalles l'app, tout disparaît. Fais donc une sauvegarde régulièrement : l'app te le **rappelle discrètement tous les 7 jours**.

1. Va dans **Réglages**, puis **Sauvegarde**.
2. **Sur iPhone**, touche **Partager / Enregistrer dans Fichiers**, puis **Enregistrer dans Fichiers** et choisis **iCloud Drive**.
   **Sur Android**, touche **Télécharger le fichier** : il arrive dans Téléchargements. Copie-le ensuite sur Google Drive, ou envoie-le-toi par e-mail.
3. Le fichier s'appelle par exemple `revisions-qcu-sauvegarde-2026-11-27.json`. Il contient tout : cartes, historique et réglages.

**Pour restaurer**, par exemple sur un nouveau téléphone : installe l'app, puis va dans **Réglages**, **Sauvegarde**, **Choisir une sauvegarde**. Les données du téléphone sont **remplacées** par celles du fichier.

L'app demande aussi au navigateur de **ne jamais effacer ses données** pour libérer de la place (« stockage persistant »). L'état de ce réglage est affiché dans **Réglages**, **Sauvegarde**.

---

## 6. Mettre à jour l'app ou ajouter un paquet

**Ajouter des cartes en le demandant à Claude** : demande-lui par exemple « ajoute des cartes sur le cours 5 de droit ». Il écrit le paquet, le vérifie et le dépose dans le dossier `paquets` sur GitHub. Ensuite, ouvre l'app avec du réseau et touche **Mettre à jour** : les nouvelles cartes s'importent toutes seules.

**Ajouter un paquet toi-même** (par exemple `eco-cours-1-a-3.json`) :

1. Sur GitHub, ouvre le dossier `paquets` de ton dépôt.
2. Clique sur **Add file**, puis **Upload files**, glisse ton fichier `.json` et clique sur **Commit changes**.
3. Attends le ✓ vert dans l'onglet **Actions** (1 à 3 minutes).
4. Ouvre l'app avec du réseau : un message « Une nouvelle version est disponible » apparaît. Touche **Mettre à jour** : le paquet s'importe automatiquement.

Les paquets du dossier `paquets` sont **publics**, comme le reste du dépôt. Pour des cartes que tu veux garder privées, importe-les plutôt depuis un fichier (section 3).

> **Peut-on rendre le dépôt privé ?** Avec un compte gratuit, non : GitHub Pages ne publie gratuitement que depuis un dépôt public, et le site serait coupé. Avec GitHub Pro (payant), un dépôt privé peut publier un site, mais le site lui-même, avec les paquets intégrés, reste accessible à quiconque connaît l'adresse.

Toute modification d'un fichier sur GitHub republie l'app de la même façon. Tes données sur le téléphone ne sont **pas touchées** par une mise à jour.

---

## 7. En cas de problème

| Problème | Solution |
|---|---|
| La ligne de l'onglet **Actions** est rouge ✗ | Clique dessus pour voir l'étape en échec. Le plus souvent, GitHub Pages n'est pas activé avec la source **GitHub Actions** (étape 1.3). Active-le, puis clique sur **Re-run all jobs**. |
| L'étape « Lancer les tests » échoue après l'ajout d'un paquet | Le paquet contient des erreurs, que le journal liste. Corrige le fichier, ou importe-le depuis l'app pour voir les erreurs en clair. Rien n'est mis en ligne tant que l'erreur reste. |
| Le journal indique « Ids en double entre paquets » | Le nouveau fichier reprend des `id` déjà utilisés dans un autre paquet : il écraserait ces cartes. Le journal liste chaque id et les deux fichiers. Renumérote les nouvelles cartes avec des id libres, puis renvoie le fichier. |
| Aucune ligne dans l'onglet Actions | Le dossier `.github` n'a pas été envoyé : voir l'encadré de l'étape 1.4. |
| Page « 404 » à l'adresse de l'app | Attends quelques minutes après le premier ✓. Vérifie l'adresse : elle se termine par le nom exact du dépôt, avec `/` à la fin. |
| L'app ne se met pas à jour | Ferme-la complètement, rouvre-la avec du réseau et touche **Mettre à jour** quand le message apparaît. |
| Sur iPhone, mes cartes ont « disparu » | Tu as peut-être ouvert l'app dans Safari au lieu de l'icône : les deux ont des données séparées. Sinon, restaure ta dernière sauvegarde. |
| Les accents d'un CSV sont abîmés | Enregistre le fichier en **CSV UTF-8** depuis Excel. |

---

## 8. Choix faits quand la consigne laissait un doute

J'ai à chaque fois choisi l'option la plus simple :

- **Méthode des J** : les paliers sont comptés depuis le premier passage (J0). Les écarts entre deux révisions valent donc 1, 2, 4, 7 puis 16 jours. Une révision faite en retard décale les suivantes au lieu de les tasser. Après J30, la carte revient tous les 30 jours. Difficile, Correct et Facile donnant le même palier, un seul bouton **Continuer** est proposé. Une carte ratée repart à J1, c'est-à-dire demain, sans repasser dans la même séance.
- **SM-2** : les intervalles suivent exactement les formules demandées, arrondis au jour. Il n'y a pas de bonus pour une révision faite en retard, contrairement à Anki. Comme dans Anki, chaque bouton donne au moins un jour de plus que le précédent. « Difficile » sur une carte nouvelle répète l'étape (6 min, moyenne de 1 et 10 min). « Facile » pendant un réapprentissage donne 2 jours.
- **Compteur d'échecs et sangsues** : comme dans Anki, seules les erreurs sur une carte déjà en révision comptent. Une carte sangsue est **signalée, pas suspendue**. Le bouton « Ce n'est plus une sangsue » remet son compteur à zéro.
- **Nouvelles cartes du jour** : l'app alterne entre les cours, en suivant l'ordre du paquet à l'intérieur de chaque cours, puis mélange le tout. Quand il ne reste rien d'autre, une carte en apprentissage due dans moins de 20 minutes est montrée en avance, comme dans Anki.
- **Limites quotidiennes** : elles sont **communes à toutes les matières**, pas fixées matière par matière.
- **Entraînement libre** : il n'est pas enregistré du tout. « Erreurs récentes » désigne les cartes ratées lors d'une vraie révision ces 14 derniers jours.
- **Restaurer une sauvegarde** remplace toutes les données, sans fusion.
- **Temps passé** : il est plafonné à 2 minutes par carte, au cas où l'app resterait ouverte sans être utilisée.
- **Interface** : Preact (4 Ko) a été retenu plutôt que du TypeScript sans bibliothèque, pour un code d'écrans plus lisible.

---

## 9. Partie technique

Stack : **Vite + TypeScript + Preact**, **vite-plugin-pwa** (manifest + service worker Workbox), **Dexie** (IndexedDB), **Vitest**.

### Commandes (Node.js 20 ou plus)

```bash
npm install                                  # installer les dépendances
npm run dev                                  # serveur de développement
npm test                                     # tests unitaires
npm run build                                # vérification des types + build dans dist/
BASE_PATH=/revisions-qcu/ npm run build      # build comme sur GitHub Pages
npm run preview                              # servir dist/ (tester le mode hors ligne)
npm run icons                                # régénérer les icônes dans public/
```

### Organisation

```
src/
  core/                 logique pure, sans navigateur, testée
    types.ts            types partagés (carte, état de planification, réglages, historique)
    time.ts             jour d'étude (changement à 4 h), dates en heure locale
    scheduler.ts        interface Scheduler + SM-2 (Anki) + méthode des J
    queue.ts            construction d'une séance : ordre, limites, entrelacement
    validate.ts csv.ts  validation des paquets JSON et import CSV
    merge.ts            fusion d'un réimport (garde l'historique)
    stats.ts            rétention, prévision, régularité, maîtrise
    format.ts           « 10 min », « 3 j », « 87 % »
    *.test.ts           tests Vitest
  data/
    db.ts               base Dexie : tables cards, logs, meta
    repo.ts             import, réponses, annulation, sauvegarde/restauration
    device.ts           stockage persistant, fichiers, vibration, paquets intégrés
  ui/                   écrans Preact, routeur par #hash, styles
  main.tsx  pwa.ts      démarrage, service worker
paquets/                paquets JSON intégrés à l'app (proposés à l'import)
public/                 icônes (générées par scripts/generate-icons.mjs)
.github/workflows/      publication automatique sur GitHub Pages
```

### Modèle de données (IndexedDB)

- `cards` : le contenu de la carte (`id`, `matiere`, `cours`, `question`, `options`, `bonne`, `explication`, `tags`), plus `suspended`, `flagged`, `order` et `sched`. L'objet `sched` contient `queue` (new, learning, review ou relearning), `due`, `interval` en jours, `ease`, `step`, `reps`, `lapses`, `leech` et `jStep`. Un réimport ne modifie que le contenu.
- `logs` : une ligne par réponse notée (`cardId`, `ts`, `day`, `rating`, `correct`, `queueBefore`, intervalles, `durationMs`, planificateur). Elles servent aux limites quotidiennes, aux statistiques et à l'annulation.
- `meta` : réglages, date du dernier export, date de première utilisation.

### Ajouter FSRS plus tard

1. Ajoute `'fsrs'` au type `SchedulerKind`, et les champs nécessaires (stabilité, difficulté) en optionnels dans `CardState`.
2. Écris une classe `FsrsScheduler implements Scheduler`, avec la méthode `answer(state, rating, now)`.
3. Branche-la dans `createScheduler()` et `schedulerFor()`. Le reste de l'app (séance, aperçu des intervalles, statistiques) fonctionne sans autre modification.
