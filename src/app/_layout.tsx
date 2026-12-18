import { router, Stack, usePathname, type ErrorBoundaryProps } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { ConnectionBanner } from '../components/feedback';
import { StatusBarShield } from '../components/StatusBarShield';
import { SystemNavBar } from '../components/SystemNavBar';
import { ToastHost } from '../components/toast';
import { colors } from '../components/ui';
import { AuthProvider, useAuth } from '../lib/auth';
import { useOnline } from '../lib/net';
import { notificationTarget, registerForClinicPush } from '../lib/push';
import { installGlobalErrorHandler, reportError } from '../lib/errorReporting';
import { flushQueue, useQueueSync } from '../lib/offlineQueue';
import { useReminderSync } from '../lib/reminderSync';
import { useProfileAccess } from '../lib/role';

installGlobalErrorHandler();

/** Shown instead of a screen that crashed; the error is reported to the team. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const path = usePathname();
  useEffect(() => {
    reportError(error, { screen: path, fatal: false });
  }, [error, path]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24, justifyContent: 'center', gap: 16 }}>
      <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>Algo deu errado nesta tela</Text>
      <Text style={{ fontSize: 17, lineHeight: 24, color: colors.muted }}>
        Seus dados estão guardados. O problema foi enviado para a equipe do app. Tente de novo; se continuar, feche e abra o app.
      </Text>
      <Pressable onPress={retry} accessibilityRole="button" style={{ minHeight: 54, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 18, fontWeight: '700', color: '#fff' }}>Tentar de novo</Text>
      </Pressable>
      <Text style={{ fontSize: 14, color: colors.muted }}>Em caso de emergência, ligue 192.</Text>
    </View>
  );
}

// Sends writes saved offline as soon as there is a connection again.
function OfflineSync() {
  const { session } = useAuth();
  const online = useOnline();
  useQueueSync(session?.user.id ?? null, online);
  const { role } = useProfileAccess();
  useReminderSync(session?.user.id ?? null, role === 'patient');
  // Patients receive the clinic's messages (notices, answers, documents).
  useEffect(() => {
    if (session && role === 'patient') registerForClinicPush();
  }, [session, role]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') flushQueue();
    });
    return () => sub.remove();
  }, []);

  // Tapping a notification opens where it points:
  // - patient: appointment reminders open Consultas; clinic messages open "Meu consultório";
  // - clinic team: alerts open the patient's record; new requests open the Pedidos tab.
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || !session || !role) return;
    const url = response.notification.request.content.data?.url;
    if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && typeof url === 'string') {
      const target = notificationTarget(url, role);
      if (target) router.push(target);
    }
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [response, session, role]);
  return null;
}

export default function RootLayout() {
  return (
    <KeyboardProvider>
    <AuthProvider>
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
          <Stack.Screen name="registros" />
          <Stack.Screen name="consultorio" />
          <Stack.Screen name="orientacoes" />
          <Stack.Screen name="privacidade" />
          <Stack.Screen name="medico" />
          <Stack.Screen name="marcar" />
          <Stack.Screen name="paciente/[id]" />
          <Stack.Screen name="(tabs)" />
        </Stack>
        <StatusBarShield />
        <SystemNavBar />
        <ConnectionBanner />
        <ToastHost />
      </View>
    </AuthProvider>
    </KeyboardProvider>
  );
}
