import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { activeNotices } from '../../lib/clinicDocs';
import { supabase, type ClinicNotice } from '../../lib/supabase';
import { LoadError, SkeletonCard } from '../feedback';
import { Button, colors } from '../ui';

const pad = (n: number) => String(n).padStart(2, '0');
const maskDate = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('/');
};

/** Notices from the clinic shown to every patient (holidays, schedule changes…). */
export function NoticesPanel() {
  const [items, setItems] = useState<ClinicNotice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [until, setUntil] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    const { data, error: e } = await supabase.from('clinic_notices').select('*').order('created_at', { ascending: false }).limit(50);
    if (e) return setFailed(true);
    setItems(data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function publish() {
    setError(null);
    if (!title.trim() || !body.trim()) return setError('Escreva o título e o recado.');
    let expires_on: string | null = null;
    if (until) {
      const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(until);
      if (!m) return setError('Data inválida. Use dd/mm/aaaa ou deixe em branco.');
      expires_on = `${m[3]}-${m[2]}-${m[1]}`;
    }
    setBusy(true);
    const { error: e } = await supabase.from('clinic_notices').insert({ title: title.trim(), body: body.trim(), expires_on });
    setBusy(false);
    if (e) return setError('Não foi possível publicar. Tente de novo.');
    setTitle('');
    setBody('');
    setUntil('');
    load();
  }

  function remove(n: ClinicNotice) {
    Alert.alert('Remover recado', `Remover "${n.title}" do app dos pacientes?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('clinic_notices').delete().eq('id', n.id);
          load();
        },
      },
    ]);
  }

  const active = items ? activeNotices(items) : [];

  return (
    <View style={{ gap: 12 }}>
      <View style={card}>
        <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>Novo recado para todos os pacientes</Text>
        <TextInput value={title} onChangeText={setTitle} placeholder="Título, ex.: Recesso de fim de ano" placeholderTextColor="#A9A1A1" maxLength={120} style={input} />
        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder="Recado, ex.: O consultório estará fechado de 24/12 a 02/01."
          placeholderTextColor="#A9A1A1"
          maxLength={2000}
          multiline
          style={[input, { minHeight: 90, paddingTop: 12, textAlignVertical: 'top' }]}
        />
        <TextInput value={until} onChangeText={(t) => setUntil(maskDate(t))} placeholder="Mostrar até (opcional): dd/mm/aaaa" placeholderTextColor="#A9A1A1" keyboardType="number-pad" style={input} />
        {error && <Text style={{ fontSize: 15, color: colors.danger, fontWeight: '600' }}>{error}</Text>}
        <Button title="Publicar recado" onPress={publish} loading={busy} />
        <Text style={{ fontSize: 13, color: colors.muted }}>Use para avisos do consultório. Não coloque informação de nenhum paciente aqui.</Text>
      </View>

      {failed ? (
        <LoadError onRetry={load} />
      ) : !items ? (
        <SkeletonCard lines={3} />
      ) : (
        items.map((n) => {
          const isActive = active.includes(n);
          return (
            <View key={n.id} style={[card, !isActive && { opacity: 0.55 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.text }}>{n.title}</Text>
                <Pressable onPress={() => remove(n)} hitSlop={8}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.danger }}>Remover</Text>
                </Pressable>
              </View>
              <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{n.body}</Text>
              <Text style={{ fontSize: 13, color: colors.muted }}>
                Publicado em {new Date(n.created_at).toLocaleDateString('pt-BR')}
                {n.expires_on ? ` · até ${n.expires_on.split('-').reverse().join('/')}` : ''}
                {isActive ? '' : ' · encerrado'}
              </Text>
            </View>
          );
        })
      )}
    </View>
  );
}

const card = {
  backgroundColor: '#fff',
  borderRadius: 18,
  padding: 16,
  gap: 10,
  shadowColor: '#3B0A12',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;

const input = {
  minHeight: 52,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: colors.border,
  paddingHorizontal: 12,
  fontSize: 16,
  color: colors.text,
} as const;

export { pad };
