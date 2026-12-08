import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader } from '@/components/ui/Loader';
import { Route, Switch, useLocation, useSearch } from 'wouter';
import { TabBar } from '@/components/layout/TabBar';
import { UpdateToast } from '@/components/layout/UpdateToast';
import { WordPopoverProvider } from '@/components/question/WordTranslate';
import { useDocumentLang } from '@/i18n';
import { useLiveActive } from '@lid/core/live';
import { prefetchTranslations } from '@lid/core/questions';
import { getState, useStore } from '@lid/core/store';
import { Home } from '@/features/home/HomeScreen';
import { usePushSync } from '@/lib/push';
import { Onboarding } from '@/features/onboarding/OnboardingScreen';
import type { Mode } from '@/features/practice/PracticeScreen';

// Home and onboarding are in the main bundle; other screens load on demand and are prefetched when idle.
const screens = {
  catalog: () => import('@/features/catalog/CatalogScreen'),
  flashcards: () => import('@/features/flashcards/FlashcardsScreen'),
  leaderboard: () => import('@/features/leaderboard/LeaderboardScreen'),
  practice: () => import('@/features/practice/PracticeScreen'),
  profile: () => import('@/features/profile/ProfileScreen'),
  vocab: () => import('@/features/vocab/VocabScreen'),
  about: () => import('@/features/about/AboutScreen'),
  teach: () => import('@/features/live/TeachScreen'),
  vocabCards: () => import('@/features/vocab/VocabCardsScreen'),
};
const Catalog = lazy(() => screens.catalog().then((m) => ({ default: m.Catalog })));
const Flashcards = lazy(() => screens.flashcards().then((m) => ({ default: m.Flashcards })));
const Leaderboard = lazy(() => screens.leaderboard().then((m) => ({ default: m.Leaderboard })));
const Practice = lazy(() => screens.practice().then((m) => ({ default: m.Practice })));
const Profile = lazy(() => screens.profile().then((m) => ({ default: m.Profile })));
const Teach = lazy(() => screens.teach().then((m) => ({ default: m.Teach })));
// Loaded only while a live test is running.
const LiveOverlay = lazy(() => import('@/features/live/LiveOverlay').then((m) => ({ default: m.LiveOverlay })));
const About = lazy(() => screens.about().then((m) => ({ default: m.About })));
const Vocab = lazy(() => screens.vocab().then((m) => ({ default: m.Vocab })));
const VocabCards = lazy(() => screens.vocabCards().then((m) => ({ default: m.VocabCards })));

const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn) : setTimeout(fn, 1500));
idle(() => {
  Object.values(screens).forEach((load) => load());
  // The service worker caches these responses, so translations keep working offline.
  // Not on lite devices / data saver: ~600 KB that may never be needed.
  if (!document.documentElement.classList.contains('lite')) prefetchTranslations(getState().settings.trLang).catch(() => {});
});

const MODES: Mode[] = ['lesson', 'exam', 'mistakes'];

export function App() {
  useDocumentLang();
  const hasProfile = useStore((s) => s.activeId !== null);
  const hasState = useStore((s) => s.settings.state !== null);
  const [adding, setAdding] = useState(false);
  const [location, navigate] = useLocation();
  const topic = new URLSearchParams(useSearch()).get('topic');
  const liveActive = useLiveActive();
  usePushSync();

  useEffect(() => {
    // The catalog restores its own scroll position.
    if (location !== '/catalog') window.scrollTo(0, 0);
  }, [location]);

  if (!hasProfile || !hasState || adding) {
    return (
      <WordPopoverProvider>
        <Onboarding
          key={String(adding)}
          initial={adding ? 'profile' : undefined}
          onCancel={adding ? () => setAdding(false) : undefined}
          onDone={() => {
            setAdding(false);
            navigate('/');
          }}
        />
      </WordPopoverProvider>
    );
  }

  const inPractice = location.startsWith('/learn/') || location === '/vocab/cards' || location === '/teach';
  return (
    <WordPopoverProvider>
      <main className={inPractice ? 'app app-full' : 'app'}>
        <Suspense fallback={<Loader />}>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/catalog" component={Catalog} />
          <Route path="/leaderboard" component={Leaderboard} />
          <Route path="/vocab/cards" component={VocabCards} />
          <Route path="/vocab" component={Vocab} />
          <Route path="/about" component={About} />
          <Route path="/teach" component={Teach} />
          <Route path="/profile">
            <Profile onAddProfile={() => setAdding(true)} />
          </Route>
          <Route path="/learn/cards">
            <Flashcards key={topic} topic={topic} />
          </Route>
          <Route path="/learn/:mode">
            {(p) =>
              MODES.includes(p.mode as Mode) ? <Practice key={`${p.mode}-${topic}`} mode={p.mode as Mode} topic={topic} /> : <Home />
            }
          </Route>
          <Route>
            <Home />
          </Route>
        </Switch>
        </Suspense>
      </main>
      {!inPractice && <TabBar />}
      <UpdateToast />
      {liveActive && (
        <Suspense fallback={null}>
          <LiveOverlay />
        </Suspense>
      )}
    </WordPopoverProvider>
  );
}
