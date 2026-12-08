import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useT } from '@lid/core/i18n';
import { useStore } from '@lid/core/store';
import { font } from '@lid/tokens/theme';
import { useTheme } from './theme';
import { AboutScreen } from './screens/about/AboutScreen';
import { CatalogScreen } from './screens/catalog/CatalogScreen';
import { FlashcardsScreen } from './screens/flashcards/FlashcardsScreen';
import { HomeScreen } from './screens/home/HomeScreen';
import { LeaderboardScreen } from './screens/leaderboard/LeaderboardScreen';
import { TeachScreen } from './screens/live/TeachScreen';
import { OnboardingScreen } from './screens/onboarding/OnboardingScreen';
import { PracticeScreen } from './screens/practice/PracticeScreen';
import { ProfileScreen } from './screens/profile/ProfileScreen';
import { VocabCardsScreen } from './screens/vocab/VocabCardsScreen';
import { VocabScreen } from './screens/vocab/VocabScreen';

export type Mode = 'lesson' | 'exam' | 'mistakes';

export type TabParamList = {
  Home: undefined;
  Questions: undefined;
  Vocab: undefined;
  Ranking: undefined;
  Profile: undefined;
};

/**
 * Root stack: the tab bar plus full-screen flows pushed over it (web routes in brackets).
 * Onboarding is the only route until a profile and a federal state exist.
 */
export type RootStackParamList = {
  Tabs: undefined;
  /** /learn/:mode?topic= */
  Practice: { mode: Mode; topic?: string | null };
  /** /learn/cards?topic= */
  Flashcards: { topic?: string | null };
  /** /vocab/cards */
  VocabCards: undefined;
  /** /teach */
  Teach: undefined;
  /** /about */
  About: undefined;
  /** "Add profile" from the profile screen (`initial: 'profile'`). */
  Onboarding: { initial?: 'profile' } | undefined;
  /**
   * First start. A separate name from Onboarding: a route that exists in both navigator branches would keep
   * the user on it when the branch switches, instead of opening the tabs.
   */
  Start: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}

const Tab = createBottomTabNavigator<TabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const TAB_GLYPHS: Record<keyof TabParamList, string> = {
  Home: '🏠',
  Questions: '❓',
  Vocab: '📖',
  Ranking: '🏆',
  Profile: '👤',
};

function Tabs() {
  const t = useTheme();
  const s = useT();
  const labels: Record<keyof TabParamList, string> = {
    Home: s.home,
    Questions: s.catalog,
    Vocab: s.vocab,
    Ranking: s.leaderboard,
    Profile: s.profile,
  };
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        // Keep tabs mounted after first visit; the first one renders immediately, the rest lazily.
        lazy: true,
        tabBarLabel: labels[route.name],
        tabBarActiveTintColor: t.brand,
        tabBarInactiveTintColor: t.muted,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.border },
        tabBarLabelStyle: { fontWeight: font.weight.heavy },
        tabBarIcon: ({ focused }) => <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{TAB_GLYPHS[route.name]}</Text>,
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Questions" component={CatalogScreen} />
      <Tab.Screen name="Vocab" component={VocabScreen} />
      <Tab.Screen name="Ranking" component={LeaderboardScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const ready = useStore((s) => s.activeId !== null && s.settings.state !== null);
  const flow = { headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false } as const;
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {ready ? (
        <>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen name="Practice" component={PracticeScreen} options={flow} />
          <Stack.Screen name="Flashcards" component={FlashcardsScreen} options={flow} />
          <Stack.Screen name="VocabCards" component={VocabCardsScreen} options={flow} />
          <Stack.Screen name="Teach" component={TeachScreen} options={flow} />
          <Stack.Screen name="About" component={AboutScreen} options={{ presentation: 'modal' }} />
          <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ presentation: 'modal' }} />
        </>
      ) : (
        <Stack.Screen name="Start" component={OnboardingScreen} />
      )}
    </Stack.Navigator>
  );
}
