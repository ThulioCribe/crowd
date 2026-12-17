import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { ConnectionBanner } from '../components/feedback';
import { colors } from '../components/ui';
import { AuthProvider, useAuth } from '../lib/auth';
import { useOnline } from '../lib/net';
import { flushQueue, useQueueSync } from '../lib/offlineQueue';

// Sends writes saved offline as soon as there is a connection again.
function OfflineSync() {
  const { session } = useAuth();
  const online = useOnline();
  useQueueSync(session?.user.id ?? null, online);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') flushQueue();
    });
    return () => sub.remove();
  }, []);
  return null;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <OfflineSync />
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="recuperar-senha" />
          <Stack.Screen name="termos" />
          <Stack.Screen name="verificacao" />
          <Stack.Screen name="perfil" />
          <Stack.Screen name="diario" />
          <Stack.Screen name="consultorio" />
          <Stack.Screen name="orientacoes" />
          <Stack.Screen name="privacidade" />
          <Stack.Screen name="medico" />
          <Stack.Screen name="paciente/[id]" />
          <Stack.Screen name="(tabs)" />
        </Stack>
        <ConnectionBanner />
      </View>
    </AuthProvider>
  );
}
