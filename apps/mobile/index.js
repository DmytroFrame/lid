// Must run before anything that touches crypto.getRandomValues.
import 'react-native-get-random-values';
import { AppRegistry } from 'react-native';
import { initCore } from '@lid/core/init';
import App from './src/App';
import { nativePlatform } from './src/platform';
import { name as appName } from './app.json';

// Loads the persisted state from MMKV and starts sync and the live connection before the first render.
initCore(nativePlatform);

AppRegistry.registerComponent(appName, () => App);
