import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../lib/auth';
import { colors } from '../components/ui';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="inicio" options={{ title: 'Ritmo', headerBackVisible: false }} />
        <Stack.Screen name="pressao" options={{ title: 'Minha pressão' }} />
        <Stack.Screen name="remedios" options={{ title: 'Meus remédios' }} />
      </Stack>
    </AuthProvider>
  );
}
