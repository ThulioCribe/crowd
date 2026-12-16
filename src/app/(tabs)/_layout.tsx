import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { HomeIcon, PillIcon, PulseIcon } from '../../components/icons';
import { colors } from '../../components/ui';
import { useAuth } from '../../lib/auth';

export default function TabsLayout() {
  const { session, loading } = useAuth();
  if (!loading && !session) return <Redirect href="/login" />;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
        tabBarStyle: { minHeight: 64, paddingTop: 6, borderTopColor: colors.border },
        headerTitleStyle: { fontSize: 20, fontWeight: '700', color: colors.text },
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="inicio"
        options={{ title: 'Início', headerTitle: 'Ritmo', tabBarIcon: ({ color }) => <HomeIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="pressao"
        options={{ title: 'Pressão', headerTitle: 'Minha pressão', tabBarIcon: ({ color }) => <PulseIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="remedios"
        options={{ title: 'Remédios', headerTitle: 'Meus remédios', tabBarIcon: ({ color }) => <PillIcon color={String(color)} /> }}
      />
    </Tabs>
  );
}
