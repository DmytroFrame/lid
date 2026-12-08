import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { font } from '@lid/tokens/theme';
import { useTheme } from './theme';
import { HomeScreen } from './screens/HomeScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { FlowScreen } from './screens/FlowScreen';

export type TabParamList = {
  Home: undefined;
  Questions: undefined;
  Vocab: undefined;
  Ranking: undefined;
  Profile: undefined;
};

/** Root stack: the tab bar plus full-screen flows (practice, exam, settings…) pushed over it. */
export type RootStackParamList = {
  Tabs: undefined;
  Flow: { title: string };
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
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: t.brand,
        tabBarInactiveTintColor: t.muted,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.border },
        tabBarLabelStyle: { fontWeight: font.weight.heavy },
        tabBarIcon: ({ focused }) => (
          <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{TAB_GLYPHS[route.name]}</Text>
        ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Questions" component={PlaceholderScreen} />
      <Tab.Screen name="Vocab" component={PlaceholderScreen} />
      <Tab.Screen name="Ranking" component={PlaceholderScreen} />
      <Tab.Screen name="Profile" component={PlaceholderScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
      <Stack.Screen
        name="Flow"
        component={FlowScreen}
        options={({ route }) => ({ title: route.params.title, presentation: 'fullScreenModal' })}
      />
    </Stack.Navigator>
  );
}
