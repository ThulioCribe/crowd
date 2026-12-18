import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarIcon, HomeIcon, PillIcon, PulseIcon } from '../../components/icons';
import { colors } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { isStaff, useProfileAccess } from '../../lib/role';

const LABEL_SIZE = 13;
const LABEL_MAX_SCALE = 1.4;
const BAR_PADDING = 4;

export default function TabsLayout() {
  const { session, loading } = useAuth();
  const { role } = useProfileAccess();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  if (!loading && !session) return <Redirect href="/login" />;
  if (isStaff(role)) return <Redirect href="/medico" />;

  // The bar is sized from what goes in it, so it fits every phone: the icon
  // box (28 + 5 + 5), the label at the phone's font size (capped at 1.4x so
  // the sum always holds) and the area of the navigation buttons or gesture
  // bar (insets.bottom). The rest of the app keeps the full font size.
  const scale = Math.min(fontScale || 1, LABEL_MAX_SCALE);
  const labelHeight = Math.ceil(LABEL_SIZE * scale * 1.3);
  const barHeight = BAR_PADDING + 38 + labelHeight + 2 + BAR_PADDING + insets.bottom;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabel: ({ color, children, position }) => (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={LABEL_MAX_SCALE}
            style={{ fontSize: LABEL_SIZE, lineHeight: Math.ceil(LABEL_SIZE * 1.3), fontWeight: '600', color, marginTop: position === 'below-icon' ? 2 : 0, marginStart: position === 'beside-icon' ? 8 : 0 }}
          >
            {children}
          </Text>
        ),
        tabBarStyle: { height: barHeight, paddingTop: BAR_PADDING, paddingBottom: insets.bottom + BAR_PADDING, borderTopColor: colors.border },
        tabBarHideOnKeyboard: true,
        headerTitleStyle: { fontSize: 20, fontWeight: '700', color: colors.text },
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="inicio"
        options={{ title: 'Início', headerShown: false, tabBarIcon: ({ color }) => <HomeIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="pressao"
        options={{ title: 'Pressão', headerShown: false, tabBarIcon: ({ color }) => <PulseIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="remedios"
        options={{ title: 'Remédios', headerShown: false, tabBarIcon: ({ color }) => <PillIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="agenda"
        options={{ title: 'Consultas', headerShown: false, tabBarIcon: ({ color }) => <CalendarIcon color={String(color)} /> }}
      />
    </Tabs>
  );
}
