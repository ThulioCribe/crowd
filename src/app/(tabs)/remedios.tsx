import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { Button, Card, Field, styles } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { parseTime, syncReminders } from '../../lib/reminders';
import { supabase, type Medication } from '../../lib/supabase';

function normalizeTimes(input: string): string[] | null {
  const parts = input.split(/[,\s]+/).filter(Boolean);
  if (parts.length === 0) return null;
  const out: string[] = [];
  for (const part of parts) {
    const t = parseTime(part.replace('h', ':').replace(/:$/, ':00'));
    if (!t) return null;
    out.push(`${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`);
  }
  return [...new Set(out)].sort();
}

export default function Remedios() {
  const { session } = useAuth();
  const [meds, setMeds] = useState<Medication[]>([]);
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [times, setTimes] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('medications').select('*').order('created_at');
    const list = data ?? [];
    setMeds(list);
    await syncReminders(list);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function add() {
    const parsed = normalizeTimes(times);
    if (!name.trim() || !parsed) {
      Alert.alert('Confira os dados', 'Informe o nome do remédio e os horários, por exemplo: 08:00, 20:00');
      return;
    }
    if (!session) return;
    setBusy(true);
    const { error } = await supabase.from('medications').insert({
      user_id: session.user.id,
      name: name.trim(),
      dose: dose.trim() || null,
      times: parsed,
    });
    setBusy(false);
    if (error) {
      Alert.alert('Não foi possível salvar', error.message);
      return;
    }
    setName('');
    setDose('');
    setTimes('');
    load();
  }

  function remove(med: Medication) {
    Alert.alert('Remover remédio', `Parar os lembretes de ${med.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('medications').delete().eq('id', med.id);
          load();
        },
      },
    ]);
  }

  return (
    <FlatList
      contentContainerStyle={{ padding: 20, gap: 12 }}
      data={meds}
      keyExtractor={(m) => m.id}
      ListHeaderComponent={
        <Card style={{ marginBottom: 8 }}>
          <Text style={styles.h2}>Adicionar remédio</Text>
          <Field label="Nome" value={name} onChangeText={setName} placeholder="Losartana" />
          <Field label="Dose (opcional)" value={dose} onChangeText={setDose} placeholder="1 comprimido de 50 mg" />
          <Field label="Horários" value={times} onChangeText={setTimes} placeholder="08:00, 20:00" />
          <Text style={styles.muted}>Use os horários que seu médico receitou. Você recebe um aviso todo dia.</Text>
          <Button title="Salvar remédio" onPress={add} loading={busy} />
        </Card>
      }
      ListEmptyComponent={<Text style={styles.muted}>Nenhum remédio cadastrado.</Text>}
      renderItem={({ item }) => (
        <Card>
          <View style={{ gap: 2 }}>
            <Text style={styles.h2}>{item.name}</Text>
            {item.dose ? <Text style={styles.body}>{item.dose}</Text> : null}
            <Text style={styles.muted}>Lembretes: {item.times.join(' · ')}</Text>
          </View>
          <Button variant="secondary" title="Remover" onPress={() => remove(item)} />
        </Card>
      )}
    />
  );
}
