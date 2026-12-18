import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { CALENDAR_ERRORS, cancelAppointment } from '../../lib/clinicCalendar';
import { flushClinicPush } from '../../lib/push';
import { supabase } from '../../lib/supabase';
import { LoadError, SkeletonCard } from '../feedback';
import { Button, colors, elevated } from '../ui';

type Row = {
  id: string;
  scheduled_at: string;
  title: string;
  kind: 'consulta' | 'exame';
  meet_url: string | null;
  attendance: 'confirmed' | 'cancel_requested' | null;
  attendance_at: string | null;
  patient_name: string | null;
  patient_phone: string | null;
};

const STATUS = {
  confirmed: { label: '✓ Confirmou', color: '#2E7D4F', bg: '#EAF3EC' },
  cancel_requested: { label: 'Não vai poder ir', color: '#8A5300', bg: '#FFF4E5' },
  pending: { label: 'Aguardando resposta', color: '#6B6262', bg: '#F1ECEA' },
} as const;

/** Next 14 days of clinic appointments with each patient's confirmation (doctor and secretary). */
export function ClinicAgendaPanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const { data, error } = await supabase.rpc('clinic_agenda', { days: 14 });
    if (error) return setFailed(true);
    setRows((data ?? []) as Row[]);
  }, []);

  // Reload when coming back from "Marcar consulta".
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function reschedule(r: Row) {
    router.push({ pathname: '/marcar', params: { remarcar: r.id, nome: r.patient_name ?? '', titulo: r.title, de: r.scheduled_at } });
  }

  function cancel(r: Row) {
    const when = new Date(r.scheduled_at).toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    Alert.alert('Desmarcar?', `${r.patient_name || 'Paciente'} · ${r.title}, ${when}.\n\nSai da agenda do Google e do app do paciente, que recebe um aviso.`, [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Desmarcar',
        style: 'destructive',
        onPress: async () => {
          const res = await cancelAppointment(r.id);
          if (res.error) return Alert.alert('Não foi possível desmarcar', CALENDAR_ERRORS[res.error]);
          flushClinicPush();
          load();
        },
      },
    ]);
  }

  if (failed) return <LoadError onRetry={load} />;
  if (!rows) return <SkeletonCard lines={4} />;

  const count = (k: keyof typeof STATUS) => rows.filter((r) => (r.attendance ?? 'pending') === k).length;
  const days = new Map<string, Row[]>();
  for (const r of rows) {
    const label = new Date(r.scheduled_at).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    days.set(label, [...(days.get(label) ?? []), r]);
  }

  return (
    <View style={{ gap: 12 }}>
      <Button title="Marcar consulta" onPress={() => router.push('/marcar')} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Count n={count('confirmed')} label="Confirmaram" color={STATUS.confirmed.color} />
        <Count n={count('pending')} label="Aguardando" color={colors.text} />
        <Count n={count('cancel_requested')} label="Não vão" color={STATUS.cancel_requested.color} />
      </View>
      <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>
        Próximos 14 dias da agenda do consultório. Aparecem as consultas marcadas por aqui e as do Google Agenda com o e-mail do paciente como convidado.
      </Text>

      {rows.length === 0 && <Text style={{ fontSize: 16, color: colors.muted }}>Nenhuma consulta marcada.</Text>}

      {[...days.entries()].map(([day, list]) => (
        <View key={day} style={{ gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text, textTransform: 'capitalize', marginTop: 4 }}>{day}</Text>
          {list.map((r) => {
            const st = STATUS[r.attendance ?? 'pending'];
            const phone = (r.patient_phone ?? '').replace(/\D/g, '');
            return (
              <View key={r.id} style={card}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: colors.primary, minWidth: 54 }}>
                    {new Date(r.scheduled_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{r.patient_name || 'Paciente'}</Text>
                    <Text style={{ fontSize: 14, color: colors.muted }}>
                      {r.title}
                      {r.meet_url ? ' · 🎥 online' : ''}
                    </Text>
                  </View>
                </View>
                <View style={{ alignSelf: 'flex-start', backgroundColor: st.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: st.color }}>{st.label}</Text>
                </View>
                {phone && r.attendance !== 'confirmed' ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Small text="Ligar" onPress={() => Linking.openURL(`tel:${phone}`)} />
                    <Small text="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/55${phone}`)} />
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Small text="Remarcar" onPress={() => reschedule(r)} />
                  <Small text="Desmarcar" onPress={() => cancel(r)} />
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Count({ n, label, color }: { n: number; label: string; color: string }) {
  return (
    <View style={[card, { flex: 1, alignItems: 'center', gap: 2, padding: 12 }]}>
      <Text style={{ fontSize: 24, fontWeight: '800', color }}>{n}</Text>
      <Text style={{ fontSize: 13, color: colors.muted }}>{label}</Text>
    </View>
  );
}

function Small({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#F7F3F2' : '#fff' })}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{text}</Text>
    </Pressable>
  );
}

const card = elevated(16, 14, 10);
