import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, colors, styles } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { doctorLine, registryLine } from '../../lib/clinic';
import { classifyPressure } from '../../lib/pressure';
import { supabase, type PressureReading } from '../../lib/supabase';

export default function Inicio() {
  const { session } = useAuth();
  const [last, setLast] = useState<PressureReading | null>(null);
  const [medCount, setMedCount] = useState(0);
  const firstName = String(session?.user.user_metadata?.full_name ?? '').split(' ')[0];

  useFocusEffect(
    useCallback(() => {
      supabase
        .from('pressure_readings')
        .select('*')
        .order('measured_at', { ascending: false })
        .limit(1)
        .then(({ data }) => setLast(data?.[0] ?? null));
      supabase
        .from('medications')
        .select('id', { count: 'exact', head: true })
        .eq('active', true)
        .then(({ count }) => setMedCount(count ?? 0));
    }, []),
  );

  async function signOut() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  const category = last ? classifyPressure(last.systolic, last.diastolic) : null;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
      <View style={{ gap: 2 }}>
        <Text style={styles.title}>Olá{firstName ? `, ${firstName}` : ''}</Text>
        <Text style={styles.muted}>{doctorLine}</Text>
        <Text style={styles.muted}>{registryLine}</Text>
      </View>

      <Card>
        <Text style={styles.h2}>Última pressão</Text>
        {last && category ? (
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 36, fontWeight: '700', color: colors.text }}>
              {last.systolic}/{last.diastolic}
              <Text style={styles.muted}> mmHg</Text>
            </Text>
            <Text style={{ color: category.color, fontWeight: '600', fontSize: 16 }}>{category.label}</Text>
            <Text style={styles.muted}>{new Date(last.measured_at).toLocaleString('pt-BR')}</Text>
          </View>
        ) : (
          <Text style={styles.muted}>Nenhuma medição registrada ainda.</Text>
        )}
        <Button title="Registrar pressão" onPress={() => router.push('/pressao')} />
      </Card>

      <Card>
        <Text style={styles.h2}>Remédios</Text>
        <Text style={styles.muted}>
          {medCount === 0
            ? 'Cadastre seus remédios para receber lembretes no horário certo.'
            : `${medCount} remédio${medCount > 1 ? 's' : ''} com lembrete ativo.`}
        </Text>
        <Button title="Ver meus remédios" onPress={() => router.push('/remedios')} />
      </Card>

      <Text style={[styles.muted, { textAlign: 'center' }]}>
        Este aplicativo não substitui a consulta médica. Em caso de dor no peito, falta de ar ou
        desmaio, ligue 192 (SAMU).
      </Text>

      <Button variant="secondary" title="Sair" onPress={signOut} />
    </ScrollView>
  );
}
