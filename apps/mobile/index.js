// Must run before anything that touches crypto.getRandomValues.
import 'react-native-get-random-values';
import { AppRegistry } from 'react-native';
import App from './src/App';
import { runSelfCheck } from './src/selfCheck';
import { name as appName } from './app.json';

runSelfCheck();

AppRegistry.registerComponent(appName, () => App);
