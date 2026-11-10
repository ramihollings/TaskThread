/**
 * @format
 */

// Hermes/React Native ship no URL; it must exist before the app graph loads.
import 'react-native-url-polyfill/auto';

import {AppRegistry, LogBox} from 'react-native';

// Silence LogBox in E2E builds so the in-app warning toast doesn't cover
// chat-bottom controls Appium needs. Left active otherwise so warnings
// surface during development.
if (__E2E__) {
  LogBox.ignoreAllLogs(true);
}

import App from './App';
import {name as appName} from './app.json';
import {beginStartupRecording} from './src/services/startupDiagnostic';

// Snapshot the previous launch's last startup stage, then record "entry"
// for this launch. Fire-and-forget and non-throwing by design: the
// diagnostic must never become a startup failure itself. If the app
// crashes again, the snapshotted stage is what the user reads back in
// Settings → About (and on the loading screen at next launch).
void beginStartupRecording();

AppRegistry.registerComponent(appName, () => App);
