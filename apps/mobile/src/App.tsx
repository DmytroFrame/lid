import { StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useLiveActive } from '@lid/core/live';
import { createQueryClient } from '@lid/core/queries';
import { usePushSync } from './lib/push';
import { linking } from './linking';
import { RootNavigator } from './navigation';
import { LiveOverlay } from './screens/live/LiveOverlay';
import { navigationTheme, useTheme } from './theme';

const queryClient = createQueryClient();

export default function App() {
  const t = useTheme();
  const liveActive = useLiveActive();
  usePushSync();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar barStyle={t.dark ? 'light-content' : 'dark-content'} />
          <NavigationContainer theme={navigationTheme(t)} linking={linking}>
            <RootNavigator />
            {liveActive && <LiveOverlay />}
          </NavigationContainer>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
