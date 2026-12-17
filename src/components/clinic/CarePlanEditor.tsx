import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { logAccess } from '../../lib/accessLog';
import { supabase, type CarePlan } from '../../lib/supabase';
import { flushClinicPush } from '../../lib/push';
import { Button, colors } from '../ui';

const FREQS = ['1x ao dia, de manhã', '2x ao dia, manhã e noite', '3x por semana', '1x por semana'];

/** Doctor edits the patient's care plan (targets and written instructions). */
export function CarePlanEditor({ patientId }: { patientId: string }) {
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const [weight, setWeight] = useState('');
  const [freq, setFreq] = useState('');
  const [instructions, setInstructions] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    supabase
      .from('care_plans')
      .select('*')
      .eq('patient_id', patientId)
      .maybeSingle()
      .then(({ data }: { data: CarePlan | null }) => {
        if (!data) return;
        setSys(data.target_systolic ? String(data.target_systolic) : '');
        setDia(data.target_diastolic ? String(data.target_diastolic) : '');
        setWeight(data.target_weight_kg ? String(data.target_weight_kg).replace('.', ',') : '');
        setFreq(data.measure_freq ?? '');
        setInstructions(data.instructions ?? '');
        setUpdatedAt(data.updated_at);
      });
  }, [patientId]);

  async function save() {
    setMsg(null);
    const s = sys ? Number(sys) : null;
    const d = dia ? Number(dia) : null;
    const w = weight ? Number(weight.replace(',', '.')) : null;
    if ((s == null) !== (d == null)) return setMsg({ ok: false, text: 'Preencha a meta de pressão completa (máxima e mínima).' });
    if (s != null && d != null && !(s >= 80 && s <= 200 && d >= 40 && d <= 130 && d < s)) return setMsg({ ok: false, text: 'Meta de pressão fora do esperado.' });
    if (w != null && !(w >= 20 && w <= 350)) return setMsg({ ok: false, text: 'Meta de peso fora do esperado.' });
    setBusy(true);
    const { data, error } = await supabase
      .from('care_plans')
      .upsert({
        patient_id: patientId,
        target_systolic: s,
        target_diastolic: d,
        target_weight_kg: w,
        measure_freq: freq.trim() || null,
        instructions: instructions.trim() || null,
      })
      .select('updated_at')
      .maybeSingle();
    setBusy(false);
    if (error) return setMsg({ ok: false, text: 'Não foi possível salvar. O paciente pode ter desligado o compartilhamento.' });
    logAccess(patientId, 'editou_plano');
    flushClinicPush();
    setUpdatedAt(data?.updated_at ?? new Date().toISOString());
    setMsg({ ok: true, text: 'Plano salvo. O paciente já vê no app.' });
  }

  return (
    <View style={{ gap: 10 }}>
      <Text style={label}>Meta de pressão (abaixo de)</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput value={sys} onChangeText={(t) => setSys(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} placeholder="130" placeholderTextColor="#C9C1BF" style={[input, { flex: 1, textAlign: 'center' }]} />
        <Text style={{ fontSize: 22, color: colors.muted }}>/</Text>
        <TextInput value={dia} onChangeText={(t) => setDia(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} placeholder="80" placeholderTextColor="#C9C1BF" style={[input, { flex: 1, textAlign: 'center' }]} />
        <Text style={{ fontSize: 15, color: colors.muted }}>mmHg</Text>
      </View>
      <Text style={label}>Meta de peso (opcional)</Text>
      <TextInput value={weight} onChangeText={(t) => setWeight(t.replace(/[^\d,\.]/g, ''))} keyboardType="decimal-pad" placeholder="kg" placeholderTextColor="#C9C1BF" style={input} />
      <Text style={label}>Quando medir a pressão</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {FREQS.map((f) => (
          <Text
            key={f}
            onPress={() => setFreq(f)}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, overflow: 'hidden', borderWidth: 1.5, borderColor: freq === f ? colors.primary : colors.border, color: freq === f ? colors.primary : colors.text, fontWeight: '700', fontSize: 14 }}
          >
            {f}
          </Text>
        ))}
      </View>
      <TextInput value={freq} onChangeText={setFreq} placeholder="Ou escreva" placeholderTextColor="#A9A1A1" style={input} />
      <Text style={label}>Orientações para este paciente</Text>
      <TextInput
        value={instructions}
        onChangeText={setInstructions}
        multiline
        maxLength={3000}
        placeholder="Ex.: Sal no máximo 5 g por dia. Caminhar 30 minutos, 5x por semana. Trazer as medições na próxima consulta."
        placeholderTextColor="#A9A1A1"
        style={[input, { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' }]}
      />
      {msg && <Text style={{ fontSize: 15, fontWeight: '600', color: msg.ok ? '#1E5535' : colors.danger }}>{msg.text}</Text>}
      <Button title="Salvar plano" onPress={save} loading={busy} />
      {updatedAt && <Text style={{ fontSize: 13, color: colors.muted }}>Última atualização: {new Date(updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Text>}
    </View>
  );
}

const label = { fontSize: 14, fontWeight: '700' as const, color: colors.text };
const input = { minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, fontSize: 17, color: colors.text } as const;
