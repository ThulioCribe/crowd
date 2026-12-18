import { requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';

// expo-navigation-bar is native code: an app installed from an older build does
// not have it, and importing it there would crash. Load it only when present.
const NavigationBar: ComponentType<{ hidden?: boolean }> | null =
  Platform.OS === 'android' && requireOptionalNativeModule('ExpoNavigationBar')
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('expo-navigation-bar').NavigationBar
    : null;

/** Android: hides the system navigation bar (back / home); a swipe from the bottom edge shows it again. */
export function SystemNavBar() {
  return NavigationBar ? <NavigationBar hidden /> : null;
}
