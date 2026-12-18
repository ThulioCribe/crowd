import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarIcon, HomeIcon, PillIcon, PulseIcon } from '../../components/icons';
import { colors } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { isStaff, useProfileAccess } from '../../lib/role';

export default function TabsLayout() {
  const { session, loading } = useAuth();
  const { role } = useProfileAccess();
  const insets = useSafeAreaInsets();
  if (!loading && !session) return <Redirect href="/login" />;
  if (isStaff(role)) return <Redirect href="/medico" />;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 13, fontWeight: '600' },
        // Height set by hand: icons plus the larger labels need more room than
        // the default bar, and the phone's navigation buttons (insets.bottom)
        // come on top of that, so nothing slides under them.
        tabBarStyle: { height: 66 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom + 6, borderTopColor: colors.border },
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
