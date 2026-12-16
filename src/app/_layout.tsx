import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../lib/auth';
import { colors } from '../components/ui';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="recuperar-senha" />
        <Stack.Screen name="perfil" />
        <Stack.Screen name="diario" />
        <Stack.Screen name="orientacoes" />
        <Stack.Screen name="privacidade" />
        <Stack.Screen name="medico" />
        <Stack.Screen name="paciente/[id]" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </AuthProvider>
  );
}
