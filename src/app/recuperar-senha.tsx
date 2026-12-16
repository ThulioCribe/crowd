import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, colors } from '../components/ui';
import { supabase } from '../lib/supabase';

// Password recovery by e-mailed code (no deep link needed, works in Expo Go
// and in the installed app). The Supabase "Reset Password" e-mail template
// must include {{ .Token }} — see README.
export default function RecuperarSenha() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<'email' | 'codigo'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  async function sendCode() {
    setMessage(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setMessage({ kind: 'error', text: 'Informe o e-mail usado no cadastro.' });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setBusy(false);
    if (error) {
      setMessage({
        kind: 'error',
        text: error.message.toLowerCase().includes('rate')
          ? 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
          : 'Não foi possível enviar o código. Tente de novo.',
      });
      return;
    }
    setStep('codigo');
    setMessage({ kind: 'info', text: `Se houver uma conta com ${email.trim()}, enviamos um código para esse e-mail.` });
  }

  async function savePassword() {
    setMessage(null);
    if (!/^\d{6,8}$/.test(code.trim())) {
      setMessage({ kind: 'error', text: 'Digite o código de números que chegou no e-mail.' });
      return;
    }
    if (password.length < 6) {
      setMessage({ kind: 'error', text: 'A nova senha precisa ter pelo menos 6 caracteres.' });
      return;
    }
    if (password !== confirm) {
      setMessage({ kind: 'error', text: 'As duas senhas não são iguais.' });
      return;
    }
    setBusy(true);
    const { error: otpError } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
    if (otpError) {
      setBusy(false);
      setMessage({ kind: 'error', text: 'Código inválido ou vencido. Peça um novo código.' });
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setMessage({
        kind: 'error',
        text: error.message.toLowerCase().includes('different')
          ? 'A nova senha precisa ser diferente da anterior.'
          : 'Não foi possível salvar a nova senha. Tente de novo.',
      });
      return;
    }
    router.replace('/inicio');
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 20 }}
      >
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.primary }}>‹ Voltar</Text>
        </Pressable>

        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text }}>Recuperar senha</Text>
          <Text style={{ fontSize: 17, lineHeight: 24, color: colors.muted }}>
            {step === 'email'
              ? 'Informe o e-mail do seu cadastro. Vamos enviar um código para você criar uma nova senha.'
              : 'Digite o código que chegou no seu e-mail e escolha a nova senha.'}
          </Text>
        </View>

        <View style={card}>
          {step === 'email' ? (
            <>
              <Input
                label="E-mail"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                placeholder="voce@email.com"
                onSubmitEditing={sendCode}
              />
              {message && <Notice {...message} />}
              <Button title="Enviar código" onPress={sendCode} loading={busy} />
            </>
          ) : (
            <>
              {message && <Notice {...message} />}
              <Input
                label="Código do e-mail"
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={8}
                placeholder="000000"
                big
              />
              <Input label="Nova senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="Mínimo de 6 caracteres" />
              <Input label="Repita a nova senha" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" onSubmitEditing={savePassword} />
              <Button title="Salvar nova senha" onPress={savePassword} loading={busy} />
              <Pressable onPress={sendCode} disabled={busy} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 4 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: colors.primary }}>Não recebeu? Enviar de novo</Text>
              </Pressable>
            </>
          )}
        </View>

        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' }}>
          Confira também a caixa de spam. O código vale por pouco tempo.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const card = {
  backgroundColor: '#fff',
  borderRadius: 20,
  padding: 20,
  gap: 16,
  shadowColor: '#3B0A12',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;

function Input({ label, big, ...props }: ComponentProps<typeof TextInput> & { label: string; big?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{label}</Text>
      <TextInput
        {...props}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor="#A9A1A1"
        style={{
          minHeight: 56,
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? colors.primary : colors.border,
          borderRadius: 14,
          backgroundColor: '#fff',
          paddingHorizontal: focused ? 13 : 14,
          fontSize: big ? 26 : 18,
          letterSpacing: big ? 6 : 0,
          fontWeight: big ? '700' : '400',
          textAlign: big ? 'center' : 'left',
          color: colors.text,
        }}
      />
    </View>
  );
}

function Notice({ kind, text }: { kind: 'error' | 'info'; text: string }) {
  const error = kind === 'error';
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        borderRadius: 12,
        padding: 12,
        backgroundColor: error ? '#FCEBEA' : '#EAF3EC',
        borderLeftWidth: 4,
        borderLeftColor: error ? colors.danger : '#2E7D4F',
      }}
    >
      <Text style={{ fontSize: 15, lineHeight: 21, color: error ? '#7A1B15' : '#1E5535', fontWeight: '500' }}>{text}</Text>
    </View>
  );
}
