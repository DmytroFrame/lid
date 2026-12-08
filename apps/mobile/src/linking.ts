import { Linking } from 'react-native';
import type { LinkingOptions, NavigatorScreenParams } from '@react-navigation/native';
import { initialPushUrl, onPushOpened } from './lib/push';
import type { Mode, RootStackParamList, TabParamList } from './navigation';

/** Same paths as the web app, so links to lid-dframe.pages.dev open here when the app is installed. */
export const WEB_ORIGIN = 'https://lid-dframe.pages.dev';
const SCHEME = 'lid://';

// navigation.tsx declares Tabs without params; links do address the nested tabs.
type LinkParams = Omit<RootStackParamList, 'Tabs'> & { Tabs: NavigatorScreenParams<TabParamList> | undefined };

const MODES: Mode[] = ['lesson', 'exam', 'mistakes'];

/** Notifications carry a web path (`data.url`, '/' today); route it through the same config. */
const pushLink = (path: string) => SCHEME + path.replace(/^\/+/, '');

/**
 * Deep links: lid://<path> and https://lid-dframe.pages.dev/<path> (Android App Links / iOS Universal Links),
 * plus taps on push notifications.
 */
export const linking: LinkingOptions<LinkParams> = {
  prefixes: [SCHEME, WEB_ORIGIN],
  config: {
    screens: {
      Tabs: {
        screens: {
          Home: '',
          Questions: 'catalog',
          Vocab: 'vocab',
          Ranking: 'leaderboard',
          Profile: 'profile',
        },
      },
      // Static segments win over params: /learn/cards opens the flashcards, /learn/<mode> a session.
      Flashcards: 'learn/cards',
      Practice: {
        path: 'learn/:mode',
        parse: { mode: (m: string): Mode => (MODES.includes(m as Mode) ? (m as Mode) : 'lesson') },
      },
      VocabCards: 'vocab/cards',
      Teach: 'teach',
      About: 'about',
    },
  },
  async getInitialURL() {
    const url = await Linking.getInitialURL();
    if (url) return url;
    const push = await initialPushUrl();
    return push ? pushLink(push) : null;
  },
  subscribe(listener) {
    const link = Linking.addEventListener('url', ({ url }) => listener(url));
    const offPush = onPushOpened((path) => listener(pushLink(path)));
    return () => {
      link.remove();
      offPush();
    };
  },
};
