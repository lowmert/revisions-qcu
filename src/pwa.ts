/**
 * Service worker (généré par vite-plugin-pwa) : met toute l'app en cache à la première visite,
 * pour qu'elle fonctionne ensuite sans réseau. Quand une nouvelle version est publiée,
 * un message propose de mettre à jour (pas de rechargement surprise en pleine séance).
 */
import { registerSW } from 'virtual:pwa-register';
import { toast } from './ui/lib';

export function setupPwa(): void {
  if (!('serviceWorker' in navigator)) return;
  let announced = false; // le navigateur peut signaler la même mise à jour plusieurs fois
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (announced) return;
      announced = true;
      toast('Une nouvelle version de l’app est disponible.', {
        duration: Infinity,
        action: { label: 'Mettre à jour', run: () => update(true) },
      });
    },
    onOfflineReady() {
      toast('L’app est prête : elle fonctionne maintenant hors ligne.');
    },
  });
}
