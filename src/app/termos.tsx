import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, colors } from '../components/ui';
import { useAuth } from '../lib/auth';
import { TERMS_DOCUMENT, TERMS_SECTIONS, TERMS_VERSION } from '../lib/legal';
import { supabase } from '../lib/supabase';
import { unregisterClinicPush } from '../lib/push';

const HERO = '#9E1B2D';

/** Terms and privacy policy. With ?aceite=1 the signed-in user must accept to continue. */
export default function Termos() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { aceite } = useLocalSearchParams<{ aceite?: string }>();
  const mustAccept = aceite === '1';
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    if (!session) return;
    setError(null);
    setBusy(true);
    const { error: e } = await supabase
      .from('consents')
      .upsert({ user_id: session.user.id, document: TERMS_DOCUMENT, version: TERMS_VERSION }, { onConflict: 'user_id,document,version', ignoreDuplicates: true });
    setBusy(false);
    if (e) return setError('Não foi possível registrar o aceite. Verifique a internet e tente de novo.');
    router.replace('/');
  }

  async function decline() {
    await unregisterClinicPush();
    await supabase.auth.signOut();
    router.replace('/login');
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 32 }}>
        {!mustAccept && (
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>‹ Voltar</Text>
          </Pressable>
        )}
        <Text style={{ marginTop: 6, fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Termos de uso e privacidade</Text>
        <Text style={{ marginTop: 4, fontSize: 15, color: 'rgba(255,255,255,0.85)' }}>
          {mustAccept ? 'Para continuar, leia e aceite.' : 'Como o Ritmo funciona e como cuidamos dos seus dados.'}
        </Text>
      </View>

      <View style={{ padding: 20, gap: 18 }}>
        {TERMS_SECTIONS.map((s, i) => (
          <View key={s.title} style={{ gap: 6 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>
              {i + 1}. {s.title}
            </Text>
            <Text style={{ fontSize: 16, lineHeight: 24, color: colors.text }}>{s.body}</Text>
          </View>
        ))}
        <Text style={{ fontSize: 13, color: colors.muted }}>Versão {TERMS_VERSION}</Text>

        {mustAccept && (
          <View style={{ gap: 12, marginTop: 4 }}>
            <Pressable
              onPress={() => setChecked((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: checked ? colors.primary : colors.border, backgroundColor: '#fff' }}
            >
              <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: checked ? colors.primary : '#C9C1BF', backgroundColor: checked ? colors.primary : '#fff', alignItems: 'center', justifyContent: 'center' }}>
                {checked && <Text style={{ color: '#fff', fontWeight: '900' }}>✓</Text>}
              </View>
              <Text style={{ flex: 1, fontSize: 16, lineHeight: 22, color: colors.text }}>
                Li e aceito os termos de uso e a política de privacidade, inclusive o tratamento dos meus dados de saúde para o meu acompanhamento.
              </Text>
            </Pressable>
            {error && <Text style={{ fontSize: 15, color: colors.danger, fontWeight: '600' }}>{error}</Text>}
            <Button title="Aceitar e continuar" onPress={accept} loading={busy} disabled={!checked} />
            <Button variant="secondary" title="Não aceito, sair" onPress={decline} />
          </View>
        )}
      </View>
    </ScrollView>
  );
}
