import 'expo-router/entry';

import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { widgetTask } from '@/widgets/task';

// Here, not in a screen: Android runs this file without any screen to handle a widget.
if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTask);
