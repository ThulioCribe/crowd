import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buzz } from '../components/toast';
import { Button, colors, elevated } from '../components/ui';
import {
  bookingPatients,
  bookPatient,
  CALENDAR_ERRORS,
  moveAppointment,
  calendarDay,
  clinicDate,
  clinicInstant,
  clinicTime,
  daySlots,
  type BookingKind,
  type BookingPatient,
  type CalendarError,
  type CalendarEvent,
} from '../lib/clinicCalendar';
import { flushClinicPush } from '../lib/push';

const HERO = '#9E1B2D';
const DAYS_AHEAD = 30;
const LENGTHS = [30, 45, 60];

/**
 * Book a patient in the clinic Google Calendar (doctor and secretary).
 * With ?remarcar=<appointment id> it picks a new time for that appointment.
 */
export default function Marcar() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ paciente?: string; remarcar?: string; nome?: string; titulo?: string; de?: string; dia?: string }>();
  const moving = params.remarcar ?? null;

  const [now] = useState(() => new Date());
  const days = useMemo(
    () =>
      Array.from({ length: DAYS_AHEAD }, (_, i) => {
        const d = new Date(now.getTime() + i * 86400000);
        return clinicDate(d);
      }),
    [now],
  );

  const [patients, setPatients] = useState<BookingPatient[] | null>(null);
  const [patientId, setPatientId] = useState<string | null>(params.paciente ?? null);
  const [query, setQuery] = useState('');
  // "Marcar neste dia" from the Agenda calendar opens on that day.
  const [date, setDate] = useState(() => (params.dia && days.includes(params.dia) ? params.dia : days[0]));
  // Google Calendar of the chosen day (null while that day loads).
  const [day, setDay] = useState<{ date: string; events: CalendarEvent[] } | null>(null);
  const events = day?.date === date ? day.events : null;
  const [time, setTime] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [kind, setKind] = useState<BookingKind>('consulta');
  const [online, setOnline] = useState(false);
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (moving) return;
    bookingPatients().then((r) => {
      if (r.error) return setError(CALENDAR_ERRORS[r.error]);
      setPatients(r.data?.patients ?? []);
    });
  }, [moving]);

  useEffect(() => {
    let live = true;
    calendarDay(date).then((r) => {
      if (!live) return;
      if (r.error) setError(CALENDAR_ERRORS[r.error]);
      setDay({ date, events: r.data?.events ?? [] });
    });
    return () => {
      live = false;
    };
  }, [date]);

  // When rescheduling, the appointment's own current time does not count as busy.
  const others = useMemo(() => (events && params.de ? events.filter((e) => e.start !== new Date(params.de!).toISOString()) : events), [events, params.de]);
  const slots = useMemo(() => (others ? daySlots(date, others, minutes, now) : []), [date, others, minutes, now]);
  const patient = patients?.find((p) => p.id === patientId) ?? null;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = patients ?? [];
    return (q ? list.filter((p) => (p.full_name ?? '').toLowerCase().includes(q) || (p.email ?? '').toLowerCase().includes(q)) : list).slice(0, 8);
  }, [patients, query]);

  function pickDay(d: string) {
    setDate(d);
    setTime(null);
  }

  async function move(force = false) {
    if (!moving || !time) return setError('Escolha o novo horário.');
    setError(null);
    setBusy(true);
    const r = await moveAppointment({ appointmentId: moving, date, time, force });
    setBusy(false);
    if (r.error === 'busy') {
      return Alert.alert('Horário ocupado', `Já existe na agenda: ${(r.clash ?? []).join(', ') || 'outro compromisso'}. Remarcar assim mesmo?`, [
        { text: 'Escolher outro', style: 'cancel' },
        { text: 'Remarcar assim mesmo', onPress: () => move(true) },
      ]);
    }
    if (r.error) {
      buzz('error');
      return setError(CALENDAR_ERRORS[r.error as CalendarError]);
    }
    buzz('success');
    flushClinicPush();
    const when = clinicInstant(date, time).toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    Alert.alert('Consulta remarcada', `${params.nome || 'Paciente'} · ${when}.\n\nA agenda do Google e o app do paciente já foram atualizados, e ele recebeu um aviso para confirmar o novo horário.`, [
      { text: 'OK', onPress: () => router.back() },
    ]);
  }

  async function submit(force = false) {
    if (moving) return move(force);
    setError(null);
    if (!patient) return setError('Escolha o paciente.');
    if (!time) return setError('Escolha o horário.');
    setBusy(true);
    const r = await bookPatient({
      patientId: patient.id,
      date,
      time,
      minutes,
      kind,
      title: title.trim() || undefined,
      notes: notes.trim() || undefined,
      online,
      meetUrl: online && link.trim() ? link.trim() : undefined,
      force,
    });
    setBusy(false);
    if (r.error === 'busy') {
      return Alert.alert('Horário ocupado', `Já existe na agenda: ${(r.clash ?? []).join(', ') || 'outro compromisso'}. Marcar assim mesmo?`, [
        { text: 'Escolher outro', style: 'cancel' },
        { text: 'Marcar assim mesmo', onPress: () => submit(true) },
      ]);
    }
    if (r.error) {
      buzz('error');
      return setError(CALENDAR_ERRORS[r.error as CalendarError]);
    }
    buzz('success');
    flushClinicPush();
    const when = clinicInstant(date, time).toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const meet = !online
      ? ''
      : r.data?.meetMissing
        ? '\n\nO Google não criou o link do Meet. Abra o evento no Google Agenda, toque em "Adicionar videoconferência do Google Meet" e salve: o link chega ao paciente na próxima vez que ele abrir o app.'
        : '\n\nO paciente vai ver o botão "Entrar na consulta" no app.';
    Alert.alert(online ? 'Consulta online marcada' : 'Consulta marcada', `${patient.full_name ?? 'Paciente'} · ${when}.\n\nJá está na agenda do Google e no app do paciente, que recebeu um aviso para confirmar.${meet}`, [
      { text: 'OK', onPress: () => router.back() },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAwareScrollView
        bottomOffset={24}
        style={{ flex: 1, backgroundColor: colors.bg }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        <View style={{ backgroundColor: HERO, paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 72 }}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>‹ Voltar</Text>
          </Pressable>
          <Text style={{ marginTop: 6, fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>{moving ? 'Remarcar' : 'Marcar consulta'}</Text>
          <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
            {moving ? 'Escolha o novo dia e horário. A duração continua a mesma.' : 'Fica na agenda do Google do consultório e aparece no app do paciente.'}
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: -48, gap: 16 }}>
          {moving && (
            <View style={card}>
              <Text style={h}>Remarcando</Text>
              <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{params.nome || 'Paciente'}</Text>
              <Text style={{ fontSize: 15, color: colors.muted }}>
                {params.titulo || 'Consulta'}
                {params.de ? ` · hoje marcada para ${new Date(params.de).toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : ''}
              </Text>
            </View>
          )}

          {/* 1. Patient */}
          {!moving && <View style={card}>
            <Text style={h}>Paciente</Text>
            {patient ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{patient.full_name || 'Paciente'}</Text>
                  <Text style={{ fontSize: 14, color: colors.muted }}>{patient.phone || patient.email}</Text>
                </View>
                <Pressable accessibilityRole="button" onPress={() => setPatientId(null)} hitSlop={10}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary }}>Trocar</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Buscar por nome ou e-mail"
                  placeholderTextColor="#A9A1A1"
                  autoCorrect={false}
                  style={input}
                />
                {!patients && !error && <ActivityIndicator color={colors.primary} />}
                {patients && shown.length === 0 && (
                  <Text style={{ fontSize: 15, lineHeight: 21, color: colors.muted }}>
                    Nenhum paciente encontrado. O paciente precisa ter criado a conta no Ritmo.
                  </Text>
                )}
                {shown.map((p) => (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    onPress={() => setPatientId(p.id)}
                    style={({ pressed }) => ({ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? '#F7F3F2' : '#FBF8F7' })}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{p.full_name || 'Sem nome'}</Text>
                    <Text style={{ fontSize: 13, color: colors.muted }}>{p.email}</Text>
                  </Pressable>
                ))}
              </>
            )}
          </View>}

          {/* 2. Day and time, with the Google Calendar of that day */}
          <View style={card}>
            <Text style={h}>Dia</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {days.map((d) => {
                const on = d === date;
                const dt = clinicInstant(d, '12:00');
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => pickDay(d)}
                    style={{ width: 58, paddingVertical: 10, borderRadius: 14, alignItems: 'center', backgroundColor: on ? colors.primary : '#F4EFEE' }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: on ? '#fff' : colors.muted, textTransform: 'uppercase' }}>
                      {dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}
                    </Text>
                    <Text style={{ fontSize: 20, fontWeight: '800', color: on ? '#fff' : colors.text }}>{d.slice(8)}</Text>
                    <Text style={{ fontSize: 11, color: on ? 'rgba(255,255,255,0.85)' : colors.muted }}>
                      {dt.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[h, { marginTop: 6 }]}>Na agenda do Google</Text>
            {!events && <ActivityIndicator color={colors.primary} />}
            {events && events.length === 0 && <Text style={{ fontSize: 15, color: colors.muted }}>Nada marcado neste dia.</Text>}
            {events?.map((e) => (
              <View key={e.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.primary, minWidth: 96 }}>
                  {e.allDay ? 'Dia todo' : `${clinicTime(e.start)}–${clinicTime(e.end)}`}
                </Text>
                <Text style={{ flex: 1, fontSize: 15, color: colors.text }}>{e.title}</Text>
              </View>
            ))}

            <Text style={[h, { marginTop: 6 }]}>Horário livre</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {slots.map((s) => {
                const off = s.busy || s.past;
                const on = s.time === time;
                return (
                  <Pressable
                    key={s.time}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.time}${s.busy ? ', ocupado' : s.past ? ', já passou' : ''}`}
                    accessibilityState={{ selected: on, disabled: off }}
                    disabled={off}
                    onPress={() => setTime(s.time)}
                    style={{
                      width: 72,
                      minHeight: 44,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: on ? colors.primary : off ? '#F1ECEA' : '#fff',
                      borderWidth: on || off ? 0 : 1.5,
                      borderColor: colors.border,
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '800', color: on ? '#fff' : off ? '#B9B0AE' : colors.text, textDecorationLine: s.busy ? 'line-through' : 'none' }}>
                      {s.time}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ fontSize: 13, color: colors.muted }}>Riscados: já têm compromisso na agenda.</Text>
          </View>

          {/* 3. Details */}
          {!moving && <View style={card}>
            <Text style={h}>Tipo</Text>
            <Chips options={[{ key: 'consulta', label: 'Consulta' }, { key: 'exame', label: 'Exame' }]} value={kind} onChange={(k) => setKind(k as BookingKind)} />
            <Text style={h}>Atendimento</Text>
            <Chips options={[{ key: 'presencial', label: 'Presencial' }, { key: 'online', label: 'Online (vídeo)' }]} value={online ? 'online' : 'presencial'} onChange={(k) => setOnline(k === 'online')} />
            {online && (
              <>
                <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>
                  O app cria o link do Google Meet sozinho. Se preferir outro link (Zoom, Meet seu), cole abaixo.
                </Text>
                <TextInput
                  value={link}
                  onChangeText={setLink}
                  placeholder="https://… (opcional)"
                  placeholderTextColor="#A9A1A1"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={input}
                />
              </>
            )}
            <Text style={h}>Duração</Text>
            <Chips options={LENGTHS.map((m) => ({ key: String(m), label: m === 60 ? '1 hora' : `${m} min` }))} value={String(minutes)} onChange={(k) => { setMinutes(Number(k)); setTime(null); }} />
            <Text style={h}>Título para o paciente (opcional)</Text>
            <TextInput value={title} onChangeText={setTitle} maxLength={80} placeholder={kind === 'exame' ? 'Ex.: Ecocardiograma' : 'Ex.: Retorno'} placeholderTextColor="#A9A1A1" style={input} />
            <Text style={h}>Recado para o paciente (opcional)</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              maxLength={500}
              multiline
              placeholder="Ex.: Trazer os exames recentes."
              placeholderTextColor="#A9A1A1"
              style={[input, { minHeight: 80, paddingTop: 12, textAlignVertical: 'top' }]}
            />
          </View>}

          {error && <Text style={{ fontSize: 15, lineHeight: 21, color: colors.danger, fontWeight: '600' }}>{error}</Text>}
          <Button
            title={moving ? (time ? `Remarcar para ${time}` : 'Escolha o novo horário') : time ? `Marcar às ${time}` : 'Marcar consulta'}
            onPress={() => submit()}
            loading={busy}
            disabled={moving ? !time : !patient || !time}
          />
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

function Chips({ options, value, onChange }: { options: { key: string; label: string }[]; value: string; onChange: (k: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.primary : '#F4EFEE' }}
          >
            <Text style={{ fontSize: 15, fontWeight: '800', color: on ? '#fff' : colors.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const card = elevated(20, 18, 12);
const h = { fontSize: 16, fontWeight: '800', color: colors.text } as const;
const input = { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, fontSize: 16, color: colors.text } as const;
