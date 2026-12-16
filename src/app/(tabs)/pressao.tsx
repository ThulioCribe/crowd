import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { PressureChart } from '../../components/PressureChart';
import { Button, Card, Field, colors, styles } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { classifyPressure, isPlausibleReading } from '../../lib/pressure';
import { supabase, type PressureReading } from '../../lib/supabase';

export default function Pressao() {
  const { session } = useAuth();
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [pulse, setPulse] = useState('');
  const [busy, setBusy] = useState(false);
  const [readings, setReadings] = useState<PressureReading[]>([]);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('pressure_readings')
      .select('*')
      .order('measured_at', { ascending: false })
      .gte('measured_at', new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())
      .limit(500);
    setReadings(data ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function save() {
    const s = Number(systolic);
    const d = Number(diastolic);
    const p = pulse.trim() ? Number(pulse) : null;
    if (!isPlausibleReading(s, d, p)) {
      Alert.alert('Confira os números', 'Digite a pressão como no aparelho, por exemplo 120 e 80.');
      return;
    }
    if (!session) return;
    setBusy(true);
    const { error } = await supabase
      .from('pressure_readings')
      .insert({ user_id: session.user.id, systolic: s, diastolic: d, pulse: p });
    setBusy(false);
    if (error) {
      Alert.alert('Não foi possível salvar', error.message);
      return;
    }
    setSystolic('');
    setDiastolic('');
    setPulse('');
    load();
    const category = classifyPressure(s, d);
    if (category.urgent) {
      Alert.alert(
        'Pressão muito alta',
        'Descanse 5 minutos e meça de novo. Se continuar alta ou houver dor no peito, falta de ar, ' +
          'tontura forte ou dor de cabeça intensa, ligue 192 (SAMU) ou procure um pronto-socorro.',
      );
    }
  }

  return (
    <FlatList
      contentContainerStyle={{ padding: 20, gap: 12 }}
      data={readings}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={
        <>
        <Card style={{ marginBottom: 8 }}>
          <Text style={styles.h2}>Nova medição</Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Field label="Máxima" value={systolic} onChangeText={setSystolic} keyboardType="number-pad" placeholder="120" maxLength={3} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Mínima" value={diastolic} onChangeText={setDiastolic} keyboardType="number-pad" placeholder="80" maxLength={3} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Batimentos" value={pulse} onChangeText={setPulse} keyboardType="number-pad" placeholder="70" maxLength={3} />
            </View>
          </View>
          <Button title="Salvar medição" onPress={save} loading={busy} />
        </Card>
        <Card style={{ marginBottom: 8 }}>
          <PressureChart readings={readings} />
        </Card>
        <Text style={[styles.h2, { marginBottom: 4 }]}>Histórico</Text>
        </>
      }
      ListEmptyComponent={<Text style={styles.muted}>Suas medições aparecem aqui.</Text>}
      renderItem={({ item }) => {
        const c = classifyPressure(item.systolic, item.diastolic);
        return (
          <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>
                {item.systolic}/{item.diastolic}
                {item.pulse ? <Text style={styles.muted}>  ♥ {item.pulse}</Text> : null}
              </Text>
              <Text style={styles.muted}>{new Date(item.measured_at).toLocaleString('pt-BR')}</Text>
            </View>
            <Text style={{ color: c.color, fontWeight: '600', maxWidth: 130, textAlign: 'right' }}>{c.label}</Text>
          </Card>
        );
      }}
    />
  );
}
