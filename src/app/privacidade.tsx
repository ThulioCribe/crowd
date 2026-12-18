import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Share, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, colors, elevated } from '../components/ui';
import { useAuth } from '../lib/auth';
import { clinic } from '../lib/clinic';
import { ACCESS_LABEL, type AccessAction } from '../lib/accessLog';
import { clearUserCache } from '../lib/cache';
import { setSharing, useProfileAccess } from '../lib/role';
import { supabase } from '../lib/supabase';
import { unregisterClinicPush } from '../lib/push';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const HERO = '#9E1B2D';
const TABLES = [
  { table: 'profiles', label: 'Meus dados', key: 'id' },
  { table: 'pressure_readings', label: 'Medições de pressão', key: 'user_id' },
  { table: 'medications', label: 'Remédios', key: 'user_id' },
  { table: 'medication_logs', label: 'Doses tomadas', key: 'user_id' },
  { table: 'appointments', label: 'Consultas e exames', key: 'user_id' },
  { table: 'health_logs', label: 'Diário de saúde', key: 'user_id' },
  { table: 'health_measures', label: 'Outros registros (glicemia, batimentos, sono e atividade)', key: 'user_id' },
  { table: 'care_plans', label: 'Plano de cuidado', key: 'patient_id' },
  { table: 'clinic_documents', label: 'Documentos do consultório', key: 'patient_id' },
  { table: 'patient_requests', label: 'Pedidos ao consultório', key: 'patient_id' },
  { table: 'consents', label: 'Aceites dos termos', key: 'user_id' },
  { table: 'access_logs', label: 'Acessos do consultório', key: 'patient_id' },
  { table: 'push_tokens', label: 'Celulares que recebem avisos', key: 'user_id' },
] as const;

export default function Privacidade() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [exporting, setExporting] = useState(false);
  const { sharing, refresh } = useProfileAccess();
  const [deleting, setDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [accesses, setAccesses] = useState<{ id: number; actor_name: string | null; actor_role: string; action: AccessAction; created_at: string }[] | null>(null);

  useEffect(() => {
    if (!session) return;
    supabase
      .from('access_logs')
      .select('id, actor_name, actor_role, action, created_at')
      .eq('patient_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => setAccesses(data ?? []));
  }, [session]);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  async function exportData() {
    if (!session) return;
    setMessage(null);
    setExporting(true);
    try {
      const out: Record<string, unknown> = {
        gerado_em: new Date().toISOString(),
        conta: { id: session.user.id, email: session.user.email, criada_em: session.user.created_at },
      };
      for (const t of TABLES) {
        const { data, error } = await supabase.from(t.table).select('*').eq(t.key, session.user.id);
        if (error) throw error;
        out[t.table] = data ?? [];
      }
      await Share.share({ title: 'Meus dados do Ritmo', message: JSON.stringify(out, null, 2) });
    } catch {
      setMessage({ kind: 'error', text: 'Não foi possível gerar o arquivo. Verifique a internet e tente de novo.' });
    } finally {
      setExporting(false);
    }
  }

  function askDelete() {
    Alert.alert(
      'Apagar conta e dados',
      'Todos os seus dados serão apagados para sempre: medições, remédios, diário, agenda e cadastro. Isso não pode ser desfeito.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Apagar tudo', style: 'destructive', onPress: deleteAccount },
      ],
    );
  }

  async function deleteAccount() {
    setMessage(null);
    setDeleting(true);
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      setDeleting(false);
      setMessage({ kind: 'error', text: 'Não foi possível apagar agora. Tente de novo ou fale com o consultório.' });
      return;
    }
    if (session) await clearUserCache(session.user.id, true);
    await unregisterClinicPush();
    await supabase.auth.signOut();
    router.replace('/login');
  }

  return (
    <KeyboardAwareScrollView bottomOffset={24} style={{ flex: 1, backgroundColor: colors.bg }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 88 }}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>‹ Voltar</Text>
        </Pressable>
        <Text style={{ marginTop: 6, fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Privacidade e dados</Text>
        <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>Seus dados de saúde são seus. Veja como cuidamos deles.</Text>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -64, gap: 16 }}>
        <View style={card}>
          <Label text="Como seus dados são tratados" />
          {[
            'Ficam guardados com segurança em servidor no Brasil (São Paulo).',
            'Só você acessa os seus registros, e o seu médico também, se você permitir abaixo.',
            `São usados apenas para o seu acompanhamento com ${clinic.doctorName}, que só pode ver, nunca alterar.`,
            'Não vendemos nem compartilhamos seus dados com terceiros.',
            'Você pode baixar uma cópia ou apagar tudo quando quiser (LGPD, Lei 13.709/2018).',
          ].map((t) => (
            <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
              <Text style={{ fontSize: 16, color: '#2E7D4F', fontWeight: '900' }}>✓</Text>
              <Text style={{ flex: 1, fontSize: 16, lineHeight: 23, color: colors.text }}>{t}</Text>
            </View>
          ))}
        </View>

        <View style={card}>
          <Label text="Compartilhar com o médico" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ flex: 1, fontSize: 16, lineHeight: 23, color: colors.text }}>
              Permitir que o {clinic.doctorName} veja minhas medições, remédios, diário e consultas.
            </Text>
            <Switch
              value={!!sharing}
              onValueChange={async (v) => {
                if (!session) return;
                await setSharing(session.user.id, v);
                refresh();
              }}
              trackColor={{ true: colors.primary, false: '#D9D2D0' }}
            />
          </View>
          <Text style={{ fontSize: 14, color: colors.muted }}>{sharing ? 'Compartilhamento ligado.' : 'Compartilhamento desligado: o médico não vê seus dados.'}</Text>
        </View>

        <View style={card}>
          <Label text="Quem acessou meus dados" />
          {accesses === null ? (
            <Text style={{ fontSize: 15, color: colors.muted }}>Carregando…</Text>
          ) : accesses.length === 0 ? (
            <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>Ninguém do consultório acessou seus dados até agora.</Text>
          ) : (
            accesses.map((a) => (
              <Text key={a.id} style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>
                <Text style={{ fontWeight: '700' }}>{new Date(a.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Text>
                {' · '}
                {a.actor_name || (a.actor_role === 'doctor' ? 'Médico' : 'Secretária')} {ACCESS_LABEL[a.action] ?? a.action}
              </Text>
            ))
          )}
          <Text style={{ fontSize: 13, color: colors.muted }}>Cada acesso do consultório à sua ficha fica registrado aqui.</Text>
        </View>

        <Pressable onPress={() => router.push('/termos')} accessibilityRole="link" style={({ pressed }) => [card, { flexDirection: 'row', alignItems: 'center', backgroundColor: pressed ? '#FBF6F5' : '#fff' }]}>
          <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: colors.text }}>Termos de uso e política de privacidade</Text>
          <Text style={{ fontSize: 24, color: '#C9C1BF' }}>›</Text>
        </Pressable>

        <View style={card}>
          <Label text="Baixar meus dados" />
          <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>
            Gera uma cópia de tudo o que você registrou no app. Você escolhe onde salvar ou para quem enviar.
          </Text>
          <Button variant="secondary" title="Baixar uma cópia" onPress={exportData} loading={exporting} />
        </View>

        <View style={[card, { borderWidth: 1.5, borderColor: '#F3C5C9' }]}>
          <Label text="Apagar conta" />
          <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>
            Apaga para sempre a sua conta e todos os registros. Para confirmar, digite APAGAR abaixo.
          </Text>
          <TextInput
            value={confirmText}
            onChangeText={setConfirmText}
            autoCapitalize="characters"
            placeholder="APAGAR"
            placeholderTextColor="#D3CCCA"
            style={{ minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, fontSize: 18, fontWeight: '700', color: colors.text }}
          />
          {message && (
            <View style={{ borderRadius: 12, padding: 12, backgroundColor: message.kind === 'error' ? '#FCEBEA' : '#EAF3EC' }}>
              <Text style={{ fontSize: 15, color: message.kind === 'error' ? '#7A1B15' : '#1E5535', fontWeight: '500' }}>{message.text}</Text>
            </View>
          )}
          <Button variant="danger" title="Apagar minha conta" onPress={askDelete} loading={deleting} disabled={confirmText.trim().toUpperCase() !== 'APAGAR'} />
        </View>
      </View>
    </KeyboardAwareScrollView>
  );
}

const card = elevated(20, 20, 12);

function Label({ text }: { text: string }) {
  return <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{text}</Text>;
}
