import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { Button, colors, elevated } from '../components/ui';
import { supabase } from '../lib/supabase';
import { unregisterClinicPush } from '../lib/push';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const HERO = '#9E1B2D';

type Step = { kind: 'loading' } | { kind: 'enroll'; factorId: string; qr: string; secret: string; uri: string } | { kind: 'verify'; factorId: string };

/**
 * Two-step verification for clinic staff (doctor, secretary).
 * First time: set up an authenticator app (Google Authenticator, Microsoft
 * Authenticator…). After that: type the 6-digit code at each sign-in.
 * The database only shows clinical data to sessions verified this way.
 */
export default function Verificacao() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error: e } = await supabase.auth.mfa.listFactors();
      if (e) return setError('Não foi possível verificar sua conta. Verifique a internet.');
      const verified = data.totp[0];
      if (verified) return setStep({ kind: 'verify', factorId: verified.id });
      // Clear half-finished setups, then start a new one.
      for (const f of data.all.filter((x) => x.factor_type === 'totp' && x.status !== 'verified')) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const en = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Ritmo ${new Date().toLocaleDateString('pt-BR')}` });
      if (en.error || !en.data) return setError('Não foi possível iniciar a configuração. Tente de novo.');
      const qr = decodeURIComponent(en.data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, ''));
      setStep({ kind: 'enroll', factorId: en.data.id, qr, secret: en.data.totp.secret, uri: en.data.totp.uri });
    })();
  }, []);

  async function submit() {
    if (step.kind === 'loading') return;
    setError(null);
    if (!/^\d{6}$/.test(code)) return setError('Digite os 6 números do aplicativo autenticador.');
    setBusy(true);
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: step.factorId, code });
    setBusy(false);
    if (e) return setError('Código incorreto ou vencido. Confira a hora do celular e tente o código novo.');
    router.replace('/medico');
  }

  async function signOut() {
    await unregisterClinicPush();
    await supabase.auth.signOut();
    router.replace('/login');
  }

  return (
    <KeyboardAwareScrollView bottomOffset={24} style={{ flex: 1, backgroundColor: colors.bg }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 24, paddingHorizontal: 24, paddingBottom: 32 }}>
        <Text style={{ fontSize: 13, fontWeight: '800', color: 'rgba(255,255,255,0.8)', letterSpacing: 0.8 }}>ÁREA DO CONSULTÓRIO</Text>
        <Text style={{ marginTop: 8, fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Verificação em duas etapas</Text>
        <Text style={{ marginTop: 4, fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.85)' }}>
          Para proteger os dados dos pacientes, o acesso do consultório pede um código além da senha.
        </Text>
      </View>

      <View style={{ padding: 20, gap: 16 }}>
        {step.kind === 'loading' && !error && <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 24 }} />}

        {step.kind === 'enroll' && (
          <View style={card}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>Configure uma vez</Text>
            <Text style={{ fontSize: 16, lineHeight: 23, color: colors.text }}>
              1. Instale um aplicativo autenticador, como Google Authenticator ou Microsoft Authenticator.{'\n'}
              2. No aplicativo, adicione uma conta lendo o QR code abaixo com outro aparelho, ou toque em “Abrir no autenticador” se ele estiver neste celular.{'\n'}
              3. Digite o código de 6 números que aparecer.
            </Text>
            <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 8, borderRadius: 12 }}>
              <SvgXml xml={step.qr} width={200} height={200} />
            </View>
            <Button variant="secondary" title="Abrir no autenticador" onPress={() => Linking.openURL(step.uri).catch(() => setError('Nenhum aplicativo autenticador encontrado neste celular.'))} />
            <Text style={{ fontSize: 14, color: colors.muted }}>Ou digite esta chave no aplicativo:</Text>
            <Text selectable style={{ fontSize: 16, fontWeight: '700', color: colors.text, letterSpacing: 1 }}>
              {step.secret.match(/.{1,4}/g)?.join(' ')}
            </Text>
          </View>
        )}

        {step.kind !== 'loading' && (
          <View style={card}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>Código do aplicativo autenticador</Text>
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              placeholder="000000"
              placeholderTextColor="#D3CCCA"
              onSubmitEditing={submit}
              style={{ minHeight: 64, borderRadius: 14, borderWidth: 1, borderColor: colors.border, textAlign: 'center', fontSize: 30, fontWeight: '800', letterSpacing: 8, color: colors.text }}
            />
            <Button title={step.kind === 'enroll' ? 'Ativar e entrar' : 'Entrar'} onPress={submit} loading={busy} />
          </View>
        )}

        {error && <Text style={{ fontSize: 15, lineHeight: 21, color: colors.danger, fontWeight: '600' }}>{error}</Text>}

        <Pressable accessibilityRole="button" onPress={signOut} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 8 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.primary }}>Sair</Text>
        </Pressable>
        <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center' }}>
          Perdeu o celular com o autenticador? Peça ao administrador do app para redefinir a verificação.
        </Text>
      </View>
    </KeyboardAwareScrollView>
  );
}

const card = elevated(20, 20, 12);
