import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { CALENDAR_ERRORS, calendarDay, cancelAppointment, clinicDate, clinicTime, type CalendarEvent } from '../../lib/clinicCalendar';
import type { Appointment } from '../../lib/supabase';
import { dayKey, MonthCalendar } from '../MonthCalendar';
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

/**
 * Clinic agenda (doctor and secretary): a month calendar with the days that
 * have something in the clinic Google Calendar, and each day's appointments
 * with the patient's confirmation. Without a chosen day: the next 14 days.
 */
export function ClinicAgendaPanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [month, setMonth] = useState(() => new Date());
  const [day, setDay] = useState<string | null>(() => dayKey(new Date()));
  // Google Calendar of the month shown (all events, also those not booked in the app).
  const [google, setGoogle] = useState<{ month: string; events: CalendarEvent[] } | null>(null);
  const [reloads, setReloads] = useState(0);
  const [now] = useState(() => Date.now());
  const monthId = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;

  const load = useCallback(async () => {
    setFailed(false);
    setReloads((n) => n + 1);
    const { data, error } = await supabase.rpc('clinic_agenda', { days: 60 });
    if (error) return setFailed(true);
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    let live = true;
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    calendarDay(`${monthId}-01`, days).then((r) => {
      if (live) setGoogle({ month: monthId, events: r.data?.events ?? [] });
    });
    return () => {
      live = false;
    };
  }, [month, monthId, reloads]);

  const events = useMemo(() => (google?.month === monthId ? google.events : []), [google, monthId]);
  // Dots on the calendar: app appointments by kind, other Google events as consultas.
  const marks = useMemo(() => {
    const appts = (rows ?? []).map((r) => ({ scheduled_at: r.scheduled_at, kind: r.kind }));
    const taken = new Set(appts.map((a) => new Date(a.scheduled_at).getTime()));
    const others = events.filter((e) => !taken.has(new Date(e.start).getTime())).map((e) => ({ scheduled_at: e.start, kind: 'consulta' as const }));
    return [...appts, ...others] as unknown as Appointment[];
  }, [rows, events]);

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

  const upcoming = rows.filter((r) => new Date(r.scheduled_at).getTime() < now + 14 * 86400000);
  const count = (k: keyof typeof STATUS) => upcoming.filter((r) => (r.attendance ?? 'pending') === k).length;
  const shownRows = day ? rows.filter((r) => dayKey(new Date(r.scheduled_at)) === day) : upcoming;
  const rowTimes = new Set(rows.map((r) => new Date(r.scheduled_at).getTime()));
  // Google events of the chosen day that are not an app appointment (other patients, blocks, meetings).
  const dayEvents = day ? events.filter((e) => dayKey(new Date(e.start)) === day && !rowTimes.has(new Date(e.start).getTime())) : [];
  const chosen = day ? (() => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m, d, 12);
  })() : null;
  const chosenPast = chosen ? clinicDate(chosen) < clinicDate(new Date(now)) : false;
  const days = new Map<string, Row[]>();
  for (const r of shownRows) {
    const label = new Date(r.scheduled_at).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    days.set(label, [...(days.get(label) ?? []), r]);
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={card}>
        <MonthCalendar month={month} items={marks} selected={day} onSelect={setDay} onMonthChange={setMonth} />
      </View>

      {chosen ? (
        <>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text, textTransform: 'capitalize' }}>
            {chosen.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </Text>
          {!chosenPast && <Button title="Marcar neste dia" onPress={() => router.push({ pathname: '/marcar', params: { dia: clinicDate(chosen) } })} />}
          {shownRows.length === 0 && dayEvents.length === 0 && <Text style={{ fontSize: 16, color: colors.muted }}>Nada marcado neste dia.</Text>}
        </>
      ) : (
        <Button title="Marcar consulta" onPress={() => router.push('/marcar')} />
      )}

      {dayEvents.length > 0 && (
        <View style={card}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>Outros compromissos na agenda do Google</Text>
          {dayEvents.map((e) => (
            <View key={e.id} style={{ flexDirection: 'row', gap: 10 }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.primary, minWidth: 96 }}>{e.allDay ? 'Dia todo' : `${clinicTime(e.start)}–${clinicTime(e.end)}`}</Text>
              <Text style={{ flex: 1, fontSize: 15, color: colors.text }}>{e.title}</Text>
            </View>
          ))}
        </View>
      )}

      {!day && <View style={{ flexDirection: 'row', gap: 8 }}>
        <Count n={count('confirmed')} label="Confirmaram" color={STATUS.confirmed.color} />
        <Count n={count('pending')} label="Aguardando" color={colors.text} />
        <Count n={count('cancel_requested')} label="Não vão" color={STATUS.cancel_requested.color} />
      </View>}
      {!day && (
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>
          Próximos 14 dias. Toque num dia do calendário para ver só aquele dia. Aparecem as consultas marcadas por aqui e as do Google Agenda com o e-mail do paciente como convidado.
        </Text>
      )}

      {!day && upcoming.length === 0 && <Text style={{ fontSize: 16, color: colors.muted }}>Nenhuma consulta marcada.</Text>}

      {[...days.entries()].map(([label, list]) => (
        <View key={label} style={{ gap: 8 }}>
          {!day && <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text, textTransform: 'capitalize', marginTop: 4 }}>{label}</Text>}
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
