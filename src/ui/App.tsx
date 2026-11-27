/** Racine de l'interface : choisit l'écran selon l'adresse (#/…) et affiche la barre d'onglets. */
import { useEffect } from 'preact/hooks';
import { TabBar, ToastHost } from './components';
import { useRoute } from './lib';
import { Home } from './screens/Home';
import { Review } from './screens/Review';
import { Practice, PracticeSetup } from './screens/Practice';
import { Browse, CardDetail, Editor } from './screens/Cards';
import { ImportScreen } from './screens/Import';
import { Stats } from './screens/Stats';
import { BackupScreen, SettingsScreen } from './screens/Settings';

/** Écrans plein écran, sans barre d'onglets (séances). */
const IMMERSIVE = ['/seance', '/entrainement/seance'];

export function App() {
  const route = useRoute();
  const key = `${route.path}?${route.params.toString()}`;

  useEffect(() => window.scrollTo(0, 0), [route.path]);

  const immersive = IMMERSIVE.includes(route.path);
  let screen;
  switch (route.path) {
    case '/seance':
      screen = <Review key={key} params={route.params} />;
      break;
    case '/entrainement':
      screen = <PracticeSetup />;
      break;
    case '/entrainement/seance':
      screen = <Practice key={key} params={route.params} />;
      break;
    case '/cartes':
      screen = <Browse params={route.params} />;
      break;
    case '/carte':
      screen = <CardDetail id={route.params.get('id') ?? ''} />;
      break;
    case '/editer':
      screen = <Editor key={key} id={route.params.get('id') ?? undefined} params={route.params} />;
      break;
    case '/importer':
      screen = <ImportScreen />;
      break;
    case '/stats':
      screen = <Stats />;
      break;
    case '/reglages':
      screen = <SettingsScreen />;
      break;
    case '/sauvegarde':
      screen = <BackupScreen />;
      break;
    default:
      screen = <Home />;
  }

  return (
    <>
      <main class={immersive ? 'immersive' : 'with-tabs'}>{screen}</main>
      {!immersive && <TabBar path={route.path} />}
      <ToastHost raised={!immersive} />
    </>
  );
}
