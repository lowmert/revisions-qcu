/** Point d'entrée : affiche l'app, active le mode hors ligne, protège les données. */
import { render } from 'preact';
import './ui/styles.css';
import { App } from './ui/App';
import { setupPwa } from './pwa';
import { db } from './data/db';
import { ensureFirstUse } from './data/repo';
import { requestPersistence } from './data/device';
import { syncBundledDecks } from './data/sync';
import { toast } from './ui/lib';
import { plural } from './core/format';

render(<App />, document.getElementById('app')!);

setupPwa();

(async () => {
  await ensureFirstUse();
  // Paquets ajoutés ou modifiés dans le dossier « paquets » : importés tout seuls.
  for (const r of await syncBundledDecks()) {
    const parts = [
      r.added && plural(r.added, 'carte ajoutée', 'cartes ajoutées'),
      r.updated && plural(r.updated, 'carte mise à jour', 'cartes mises à jour'),
    ].filter(Boolean);
    toast(`${r.matiere} : ${parts.join(', ')}.`, { duration: 6000 });
  }
  // Dès qu'il y a des cartes, on demande au navigateur de ne pas effacer les données.
  if ((await db.cards.count()) > 0) await requestPersistence();
})();
