import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { REQUEST_KIND_LABEL, REQUEST_STATUS } from '../../lib/clinicDocs';
import { supabase, type PatientRequest } from '../../lib/supabase';
import { LoadError, SkeletonCard } from '../feedback';
import { colors } from '../ui';

const FILTERS: { key: 'abertos' | 'concluido'; label: string }[] = [
  { key: 'abertos', label: 'Em aberto' },
  { key: 'concluido', label: 'Concluídos' },
];

/** Requests from patients (return visit, prescription renewal…) handled by the doctor or the secretary. */
export function RequestsPanel({ onCount }: { onCount?: (open: number) => void }) {
  const [items, setItems] = useState<PatientRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<'abertos' | 'concluido'>('abertos');
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    const { data, error } = await supabase.from('patient_requests').select('*').order('created_at', { ascending: false }).limit(200);
    if (error) return setFailed(true);
    setItems(data ?? []);
    onCount?.((data ?? []).filter((r) => r.status !== 'concluido').length);
  }, [onCount]);

  useEffect(() => {
    load();
  }, [load]);

  async function update(r: PatientRequest, status: PatientRequest['status']) {
    setSaving(r.id);
    const reply = (replies[r.id] ?? r.reply ?? '').trim() || null;
    await supabase.from('patient_requests').update({ status, reply }).eq('id', r.id);
    setSaving(null);
    load();
  }

  if (failed) return <LoadError onRetry={load} />;
  if (!items) return <SkeletonCard lines={4} />;

  const shown = items.filter((r) => (filter === 'concluido' ? r.status === 'concluido' : r.status !== 'concluido'));

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {FILTERS.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={{ paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 999, backgroundColor: filter === f.key ? colors.text : '#fff', borderWidth: 1, borderColor: filter === f.key ? colors.text : colors.border }}
          >
            <Text style={{ fontSize: 14, fontWeight: '700', color: filter === f.key ? '#fff' : colors.text }}>{f.label}</Text>
          </Pressable>
        ))}
      </View>

      {shown.length === 0 && <Text style={{ fontSize: 16, color: colors.muted }}>Nenhum pedido aqui.</Text>}

      {shown.map((r) => {
        const st = REQUEST_STATUS[r.status];
        const phone = (r.patient_phone ?? '').replace(/\D/g, '');
        return (
          <View key={r.id} style={card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.text }}>{REQUEST_KIND_LABEL[r.kind]}</Text>
              <View style={{ backgroundColor: st.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: st.color }}>{st.label}</Text>
              </View>
            </View>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{r.patient_name || 'Paciente'}</Text>
            <Text style={{ fontSize: 13, color: colors.muted }}>{new Date(r.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Text>
            {r.message ? <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{r.message}</Text> : null}
            {phone ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Small text={`Ligar ${r.patient_phone}`} onPress={() => Linking.openURL(`tel:${phone}`)} />
                <Small text="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/55${phone}`)} />
              </View>
            ) : null}
            <TextInput
              value={replies[r.id] ?? r.reply ?? ''}
              onChangeText={(t) => setReplies((m) => ({ ...m, [r.id]: t }))}
              placeholder="Resposta ao paciente (aparece no app dele)"
              placeholderTextColor="#A9A1A1"
              multiline
              maxLength={1000}
              style={{ minHeight: 64, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingTop: 10, fontSize: 16, color: colors.text, textAlignVertical: 'top' }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {r.status !== 'em_andamento' && r.status !== 'concluido' && (
                <Small text="Em andamento" onPress={() => update(r, 'em_andamento')} disabled={saving === r.id} />
              )}
              {r.status !== 'concluido' ? (
                <Small text="✓ Concluir" strong onPress={() => update(r, 'concluido')} disabled={saving === r.id} />
              ) : (
                <Small text="Reabrir" onPress={() => update(r, 'aberto')} disabled={saving === r.id} />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const card = {
  backgroundColor: '#fff',
  borderRadius: 18,
  padding: 16,
  gap: 8,
  shadowColor: '#3B0A12',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;

function Small({ text, onPress, strong, disabled }: { text: string; onPress: () => void; strong?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 44,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: strong ? '#2E7D4F' : colors.border,
        backgroundColor: strong ? (pressed ? '#25663F' : '#2E7D4F') : pressed ? '#F7F3F2' : '#fff',
        opacity: disabled ? 0.6 : 1,
      })}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: strong ? '#fff' : colors.primary }} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}
