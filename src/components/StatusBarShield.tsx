import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './ui';

/**
 * A fixed strip behind the phone's status bar (clock, Wi-Fi, battery), in the
 * red of the screen headers. The app draws edge to edge, so without it the
 * content would scroll underneath the status bar icons.
 */
export function StatusBarShield() {
  const insets = useSafeAreaInsets();
  return (
    <>
      <StatusBar style="light" />
      <View
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.hero, zIndex: 100, elevation: 100 }}
      />
    </>
  );
}
