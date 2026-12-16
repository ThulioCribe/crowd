import { useEffect, useState, type ComponentProps } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseTime } from '../lib/reminders';
import type { Medication } from '../lib/supabase';
import { Button, colors } from './ui';

export type MedDraft = {
  name: string;
  dose: string | null;
  times: string[];
  instructions: string | null;
  stock: number | null;
  pills_per_dose: number;
};

const PRESET_TIMES = ['06:00', '08:00', '12:00', '14:00', '18:00', '20:00', '22:00'];
const INSTRUCTIONS = ['Em jejum', 'Com comida', 'Após o café', 'Após o almoço', 'Após o jantar', 'Antes de dormir'];

function normalize(value: string) {
  const t = parseTime(value.replace('h', ':').replace(/:$/, ':00'));
  if (!t) return null;
  return `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
}

export function MedForm({
  visible,
  initial,
  onClose,
  onSave,
}: {
  visible: boolean;
  initial: Medication | null;
  onClose: () => void;
  onSave: (draft: MedDraft) => Promise<string | null>;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [times, setTimes] = useState<string[]>([]);
  const [customTime, setCustomTime] = useState('');
  const [instructions, setInstructions] = useState<string | null>(null);
  const [stock, setStock] = useState('');
  const [perDose, setPerDose] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName(initial?.name ?? '');
    setDose(initial?.dose ?? '');
    setTimes(initial?.times ?? []);
    setInstructions(initial?.instructions ?? null);
    setStock(initial?.stock != null ? String(initial.stock) : '');
    setPerDose(initial ? String(initial.pills_per_dose) : '1');
    setCustomTime('');
    setError(null);
  }, [visible, initial]);

  function toggleTime(t: string) {
    setTimes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].sort()));
  }

  function addCustom() {
    const t = normalize(customTime);
    if (!t) {
      setError('Horário inválido. Use o formato 07:30.');
      return;
    }
    setError(null);
    if (!times.includes(t)) setTimes([...times, t].sort());
    setCustomTime('');
  }

  async function save() {
    setError(null);
    if (!name.trim()) return setError('Informe o nome do remédio.');
    if (times.length === 0) return setError('Escolha pelo menos um horário.');
    const per = Number(perDose.replace(',', '.'));
    if (!(per > 0 && per <= 20)) return setError('Quantidade por dose inválida.');
    const st = stock.trim() ? Number(stock) : null;
    if (st != null && !(Number.isInteger(st) && st >= 0)) return setError('Estoque deve ser um número inteiro.');
    setBusy(true);
    const err = await onSave({
      name: name.trim(),
      dose: dose.trim() || null,
      times,
      instructions,
      stock: st,
      pills_per_dose: per,
    });
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 20,
            paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12,
            paddingBottom: 12,
          }}
        >
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={{ fontSize: 17, fontWeight: '600', color: colors.muted }}>Cancelar</Text>
          </Pressable>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{initial ? 'Editar remédio' : 'Novo remédio'}</Text>
          <View style={{ width: 70 }} />
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 18 }}>
          <Field label="Nome do remédio" value={name} onChangeText={setName} placeholder="Ex.: Losartana" autoCapitalize="words" />
          <Field label="Dose (como o médico receitou)" value={dose} onChangeText={setDose} placeholder="Ex.: 1 comprimido de 50 mg" />

          <View style={{ gap: 10 }}>
            <Text style={label}>Horários</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[...new Set([...PRESET_TIMES, ...times])].sort().map((t) => (
                <Chip key={t} text={t} on={times.includes(t)} onPress={() => toggleTime(t)} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={customTime}
                onChangeText={setCustomTime}
                placeholder="Outro horário, ex.: 07:30"
                placeholderTextColor="#A9A1A1"
                keyboardType="numbers-and-punctuation"
                onSubmitEditing={addCustom}
                style={[input, { flex: 1, minWidth: 0 }]}
              />
              <Pressable
                onPress={addCustom}
                style={{ paddingHorizontal: 18, borderRadius: 14, backgroundColor: '#FBE9EB', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.primary }}>Adicionar</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ gap: 10 }}>
            <Text style={label}>Como tomar (opcional)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {INSTRUCTIONS.map((i) => (
                <Chip key={i} text={i} on={instructions === i} onPress={() => setInstructions(instructions === i ? null : i)} />
              ))}
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Field label="Comprimidos em casa" value={stock} onChangeText={(t) => setStock(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Ex.: 30" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Por dose" value={perDose} onChangeText={setPerDose} keyboardType="decimal-pad" placeholder="1" />
            </View>
          </View>
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: -8 }}>
            Com o estoque preenchido, o app desconta cada dose tomada e avisa quando estiver acabando.
          </Text>

          {error && (
            <View style={{ borderRadius: 12, padding: 12, backgroundColor: '#FCEBEA', borderLeftWidth: 4, borderLeftColor: colors.danger }}>
              <Text style={{ fontSize: 15, color: '#7A1B15', fontWeight: '500' }}>{error}</Text>
            </View>
          )}

          <Button title={initial ? 'Salvar alterações' : 'Salvar remédio'} onPress={save} loading={busy} />
          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center' }}>
            Não mude dose nem horário por conta própria. Siga a receita do seu médico.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const label = { fontSize: 15, fontWeight: '700' as const, color: colors.text };
const input = {
  minHeight: 54,
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 14,
  backgroundColor: '#fff',
  paddingHorizontal: 14,
  fontSize: 18,
  color: colors.text,
};

function Field({ label: text, ...props }: ComponentProps<typeof TextInput> & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={label}>{text}</Text>
      <TextInput placeholderTextColor="#A9A1A1" style={input} {...props} />
    </View>
  );
}

function Chip({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{
        paddingHorizontal: 14,
        minHeight: 42,
        justifyContent: 'center',
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: on ? colors.primary : colors.border,
        backgroundColor: on ? colors.primary : '#fff',
      }}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: on ? '#fff' : colors.text }}>{text}</Text>
    </Pressable>
  );
}
