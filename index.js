/**
 * @format
 */

import './src/styles/unistyles';
import { AppRegistry } from 'react-native';
import App from './App';
import { notificationEvents } from './src/di/study-reminders';
import { name as appName } from './app.json';

void notificationEvents.start();

AppRegistry.registerComponent(appName, () => App);
