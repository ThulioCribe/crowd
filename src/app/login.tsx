import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { PulseIcon } from '../components/icons';
import { Button, Card, Field, colors, styles } from '../components/ui';
import { doctorLine, registryLine } from '../lib/clinic';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export default function Login() {
  const [mode, setMode] = useState<'entrar' | 'cadastrar'>('entrar');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || password.length < 6) {
      Alert.alert('Confira os dados', 'Informe seu e-mail e uma senha com pelo menos 6 caracteres.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        router.replace('/inicio');
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() } },
        });
        if (error) throw error;
        if (data.session) router.replace('/inicio');
        else Alert.alert('Quase lá', 'Enviamos um e-mail de confirmação. Confirme e depois entre.');
      }
    } catch (e) {
      Alert.alert('Não foi possível continuar', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 20, backgroundColor: colors.bg }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PulseIcon color={colors.primary} size={40} />
            <Text style={[styles.title, { fontSize: 36, color: colors.primary }]}>Ritmo</Text>
          </View>
          <Text style={styles.muted}>Acompanhamento do seu coração, junto com seu cardiologista.</Text>
          <Text style={[styles.muted, { fontWeight: '600' }]}>{doctorLine}</Text>
          <Text style={styles.muted}>{registryLine}</Text>
        </View>

        {!isSupabaseConfigured && (
          <Card style={{ borderColor: colors.danger }}>
            <Text style={styles.body}>
              O servidor ainda não foi configurado. Preencha o arquivo .env (veja o README).
            </Text>
          </Card>
        )}

        <Card>
          {mode === 'cadastrar' && (
            <Field label="Nome completo" value={name} onChangeText={setName} autoComplete="name" />
          )}
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />
          <Field
            label="Senha"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
          />
          <Button title={mode === 'entrar' ? 'Entrar' : 'Criar conta'} onPress={submit} loading={busy} />
        </Card>

        <Button
          variant="secondary"
          title={mode === 'entrar' ? 'Primeiro acesso? Criar conta' : 'Já tenho conta'}
          onPress={() => setMode(mode === 'entrar' ? 'cadastrar' : 'entrar')}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
