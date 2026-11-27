/** Point d'entrée : affiche l'app, active le mode hors ligne, protège les données. */
import { render } from 'preact';
import './ui/styles.css';
import { App } from './ui/App';
import { setupPwa } from './pwa';
import { db } from './data/db';
import { ensureFirstUse } from './data/repo';
import { requestPersistence } from './data/device';

render(<App />, document.getElementById('app')!);

setupPwa();

(async () => {
  await ensureFirstUse();
  // Dès qu'il y a des cartes, on demande au navigateur de ne pas effacer les données.
  if ((await db.cards.count()) > 0) await requestPersistence();
})();
