import { useEffect, useState, type ComponentProps } from 'react';
import { Alert, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CachedNote, LoadError, SkeletonCard } from '../../components/feedback';
import { dayKey, MonthCalendar } from '../../components/MonthCalendar';
import { Button, colors, elevated } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { clinicWhatsappUrl, consultRequestMessage } from '../../lib/clinicWhatsapp';
import { syncAppointmentReminders } from '../../lib/reminders';
import { supabase, type Appointment } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';
import { toast } from '../../components/toast';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const HERO = '#9E1B2D';
const GREEN = '#2E7D4F';

const QUICK: { title: string; kind: Appointment['kind'] }[] = [
  { title: 'Consulta com Dr. Thiago', kind: 'consulta' },
  { title: 'Retorno', kind: 'consulta' },
  { title: 'Eletrocardiograma', kind: 'exame' },
  { title: 'Ecocardiograma', kind: 'exame' },
  { title: 'Teste ergométrico', kind: 'exame' },
  { title: 'Holter 24h', kind: 'exame' },
  { title: 'MAPA 24h', kind: 'exame' },
  { title: 'Exame de sangue', kind: 'exame' },
  { title: 'Cateterismo', kind: 'exame' },
  { title: 'Cintilografia', kind: 'exame' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const maskDate = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('/');
};
const maskTime = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
};

function parseDateTime(date: string, time: string): Date | null {
  const dm = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
  const tm = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dm || !tm) return null;
  const [day, month, year, h, m] = [dm[1], dm[2], dm[3], tm[1], tm[2]].map(Number);
  if (h > 23 || m > 59) return null;
  const d = new Date(year, month - 1, day, h, m);
  if (d.getDate() !== day || d.getMonth() !== month - 1) return null;
  return d;
}

function whenLabel(iso: string) {
  const d = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(d) - start(new Date())) / 86400000);
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (diff === 0) return `Hoje, ${time}`;
  if (diff === 1) return `Amanhã, ${time}`;
  if (diff > 1 && diff < 7) return `Em ${diff} dias, ${time}`;
  return `${d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}, ${time}`;
}

export default function Agenda() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [formOpen, setFormOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [month, setMonth] = useState(() => new Date());
  const [day, setDay] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function pullRefresh() {
    setRefreshing(true);
    try {
      await remote.reload();
    } finally {
      setRefreshing(false);
    }
  }

  const remote = useLoad<Appointment[]>('appointments', async () => {
    // Bring in appointments the clinic booked in its Google Calendar (best effort).
    try {
      await supabase.functions.invoke('sync-clinic-calendar', { method: 'POST' });
    } catch {}
    return must(await supabase.from('appointments').select('*').order('scheduled_at'));
  });
  const items = remote.data ?? [];
  const load = (_sync?: boolean) => remote.reload();

  useEffect(() => {
    if (remote.data) syncAppointmentReminders(remote.data.filter((a) => new Date(a.scheduled_at).getTime() > Date.now()));
  }, [remote.data]);

  const now = Date.now();
  const upcoming = items.filter((a) => !a.done && new Date(a.scheduled_at).getTime() >= now - 2 * 3600e3);
  const past = items.filter((a) => !upcoming.includes(a)).reverse();
  const ofDay = day ? items.filter((a) => dayKey(new Date(a.scheduled_at)) === day) : [];
  const dayTitle = (() => {
    if (!day) return '';
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m, d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  })();
  const cardActions = (a: Appointment) => ({
    onDone: () => markDone(a),
    onEdit: () => {
      setEditing(a);
      setFormOpen(true);
    },
    onDelete: () => remove(a),
    onAttend: (v: Appointment['attendance']) => attend(a, v),
  });

  async function saveAttendance(a: Appointment, value: Appointment['attendance']) {
    const { error } = await supabase.from('appointments').update({ attendance: value ?? null }).eq('id', a.id);
    if (error) toast('Não foi possível enviar. Verifique a internet.', 'error');
    else if (value === 'confirmed') toast('Presença confirmada');
    else if (value === 'cancel_requested') toast('Consultório avisado', 'info');
    load(false);
  }

  function attend(a: Appointment, value: Appointment['attendance']) {
    if (value !== 'cancel_requested') return saveAttendance(a, value);
    Alert.alert('Não vai poder ir?', 'Vamos avisar o consultório, que vai entrar em contato para remarcar.', [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Avisar o consultório', style: 'destructive', onPress: () => saveAttendance(a, value) },
    ]);
  }

  async function markDone(a: Appointment) {
    const { error } = await supabase.from('appointments').update({ done: !a.done }).eq('id', a.id);
    if (error) return toast('Não foi possível salvar. Verifique a internet.', 'error');
    toast(a.done ? 'Marcado como pendente' : 'Marcado como realizado', a.done ? 'info' : 'success');
    load(false);
  }

  function remove(a: Appointment) {
    Alert.alert('Excluir', `Excluir "${a.title}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('appointments').delete().eq('id', a.id);
          if (error) return toast('Não foi possível excluir. Verifique a internet.', 'error');
          toast('Excluído', 'info');
          load(false);
        },
      },
    ]);
  }

  async function save(draft: Omit<Appointment, 'id' | 'user_id' | 'done' | 'created_at' | 'source' | 'external_id'>): Promise<string | null> {
    if (!session) return 'Sessão expirada. Entre de novo.';
    const { error } = editing
      ? await supabase.from('appointments').update(draft).eq('id', editing.id)
      : await supabase.from('appointments').insert({ ...draft, user_id: session.user.id });
    if (error) return 'Não foi possível salvar. Verifique a internet e tente de novo.';
    const wasEditing = !!editing;
    setFormOpen(false);
    setEditing(null);
    await load(false);
    toast(wasEditing ? 'Alterações salvas' : 'Agendado. Você será lembrado antes');
    return null;
  }

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullRefresh} tintColor="#fff" colors={[colors.primary]} />}
      >
        <View style={{ backgroundColor: HERO, paddingTop: insets.top + 20, paddingHorizontal: 24, paddingBottom: 88 }}>
          <Text style={{ fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Consultas e exames</Text>
          <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
            Anote suas datas. O app avisa um dia antes e 2 horas antes.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: -64, gap: 16 }}>
          <Pressable
            onPress={() => setRequestOpen(true)}
            accessibilityRole="button"
            style={({ pressed }) => [
              card,
              { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: pressed ? '#FBE9EB' : '#fff' },
            ]}
          >
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 32, fontWeight: '600', color: '#fff', marginTop: -3 }}>+</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 19, fontWeight: '800', color: colors.primary }}>Pedir consulta</Text>
              <Text style={{ fontSize: 14, color: colors.muted }}>Pelo WhatsApp. O consultório marca a data e o horário.</Text>
            </View>
          </Pressable>

          {remote.cachedAt && <CachedNote at={remote.cachedAt} onRetry={() => load()} />}

          <View style={card}>
            <MonthCalendar month={month} items={items} selected={day} onSelect={setDay} onMonthChange={setMonth} />
          </View>

          {day ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, gap: 12 }}>
                <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text, textTransform: 'capitalize' }}>{dayTitle}</Text>
                <Pressable onPress={() => setDay(null)} hitSlop={8} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: colors.primary }}>Ver todos</Text>
                </Pressable>
              </View>
              {ofDay.length === 0 ? (
                <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>Nada marcado neste dia.</Text>
              ) : (
                ofDay.map((a) => <ApptCard key={a.id} a={a} {...cardActions(a)} />)
              )}
            </>
          ) : (
          <>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 4 }}>Próximos</Text>
          {remote.status === 'loading' ? (
            <>
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </>
          ) : remote.status === 'error' ? (
            <LoadError onRetry={() => load()} offline={remote.offline} />
          ) : upcoming.length === 0 ? (
            <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>Nenhuma consulta ou exame marcado.</Text>
          ) : (
            upcoming.map((a, i) => (
              <ApptCard key={a.id} a={a} highlight={i === 0} {...cardActions(a)} />
            ))
          )}

          {past.length > 0 && (
            <>
              <Pressable accessibilityRole="button" onPress={() => setShowPast((v) => !v)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.muted }}>Anteriores ({past.length})</Text>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.primary }}>{showPast ? 'Esconder' : 'Mostrar'}</Text>
              </Pressable>
              {showPast &&
                past.map((a) => (
                  <ApptCard key={a.id} a={a} {...cardActions(a)} />
                ))}
            </>
          )}
          </>
          )}
        </View>
      </ScrollView>

      <ApptForm
        visible={formOpen}
        initial={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSave={save}
      />
      <RequestForm visible={requestOpen} onClose={() => setRequestOpen(false)} patientName={String(session?.user.user_metadata?.full_name ?? '')} />
    </>
  );
}

function ApptCard({
  a,
  highlight,
  onDone,
  onEdit,
  onDelete,
  onAttend,
}: {
  a: Appointment;
  highlight?: boolean;
  onDone: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAttend: (v: Appointment['attendance']) => void;
}) {
  const d = new Date(a.scheduled_at);
  // Every appointment still ahead gets the red date box; past or done ones stay gray.
  const ahead = !a.done && d.getTime() >= Date.now() - 2 * 3600e3;
  return (
    <View style={[card, highlight && { borderWidth: 2, borderColor: colors.primary }, a.done && { opacity: 0.6 }]}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <View style={{ width: 62, borderRadius: 14, backgroundColor: ahead ? colors.primary : '#F7F3F2', paddingVertical: 8, alignItems: 'center' }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: ahead ? '#fff' : colors.muted, textTransform: 'uppercase' }}>
            {d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
          </Text>
          <Text style={{ fontSize: 26, fontWeight: '800', color: ahead ? '#fff' : colors.text }}>{d.getDate()}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: a.kind === 'exame' ? '#1F5FA8' : colors.primary, letterSpacing: 0.5 }}>
            {a.kind === 'exame' ? 'EXAME' : 'CONSULTA'}
            {a.done ? ' · REALIZADO' : ''}
          </Text>
          {a.source === 'clinic' && (
            <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#EAF3EC', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginVertical: 2 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: GREEN }}>✓ Marcado pelo consultório</Text>
            </View>
          )}
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{a.title}</Text>
          <Text style={{ fontSize: 15, color: colors.text }}>{whenLabel(a.scheduled_at)}</Text>
          {a.location ? <Text style={{ fontSize: 14, color: colors.muted }}>📍 {a.location}</Text> : null}
        </View>
      </View>
      {a.meet_url && ahead ? (
        <View style={{ backgroundColor: '#EAF1FB', borderRadius: 14, padding: 12, gap: 10 }}>
          <Text style={{ fontSize: 15, lineHeight: 21, color: '#1F3F6B', fontWeight: '600' }}>
            🎥 Consulta online. No horário, toque no botão para entrar pelo Google Meet.
          </Text>
          <Pressable
            onPress={() => Linking.openURL(a.meet_url!)}
            accessibilityRole="link"
            accessibilityLabel="Entrar na consulta online"
            style={({ pressed }) => ({ minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#174C87' : '#1F5FA8' })}
          >
            <Text style={{ fontSize: 17, fontWeight: '800', color: '#fff' }}>Entrar na consulta</Text>
          </Pressable>
        </View>
      ) : null}
      {a.source === 'clinic' && ahead && <Attendance a={a} onAttend={onAttend} />}
      {a.source === 'clinic' && !a.done && !ahead && (
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>Para remarcar ou cancelar, fale com o consultório.</Text>
      )}
      {a.notes ? (
        <View style={{ backgroundColor: '#F7F3F2', borderRadius: 12, padding: 10 }}>
          <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{a.notes}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Small text={a.done ? 'Desfazer' : '✓ Realizado'} onPress={onDone} color={a.done ? undefined : GREEN} />
        {a.source !== 'clinic' && (
          <>
            <Small text="Editar" onPress={onEdit} />
            <Small text="Excluir" onPress={onDelete} color={colors.danger} />
          </>
        )}
      </View>
    </View>
  );
}

/** The patient's answer to a clinic appointment: confirm, or tell the clinic they can't come. */
function Attendance({ a, onAttend }: { a: Appointment; onAttend: (v: Appointment['attendance']) => void }) {
  if (a.attendance === 'confirmed' || a.attendance === 'cancel_requested') {
    const ok = a.attendance === 'confirmed';
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: ok ? '#EAF3EC' : '#FFF4E5', borderRadius: 14, padding: 12 }}>
        <Text style={{ flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '700', color: ok ? GREEN : '#8A5300' }}>
          {ok ? '✓ Presença confirmada' : 'Você avisou que não vai. O consultório vai entrar em contato para remarcar.'}
        </Text>
        <Pressable onPress={() => onAttend(null)} hitSlop={8} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary }}>{ok ? 'Mudar' : 'Desfazer'}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text, fontWeight: '600' }}>O consultório pede que você confirme sua presença.</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          onPress={() => onAttend('confirmed')}
          accessibilityRole="button"
          style={({ pressed }) => ({ flex: 1, minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#24663F' : GREEN })}
        >
          <Text style={{ fontSize: 16, fontWeight: '800', color: '#fff' }}>✓ Vou comparecer</Text>
        </Pressable>
        <Small text="Não vou poder ir" onPress={() => onAttend('cancel_requested')} color={colors.danger} />
      </View>
    </View>
  );
}

function Small({ text, onPress, color }: { text: string; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? '#F7F3F2' : '#fff',
      })}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: color ?? colors.text }}>{text}</Text>
    </Pressable>
  );
}

const REQUEST_OPTIONS = ['Consulta com Dr. Thiago', 'Retorno'];
const PERIODS = ['Manhã', 'Tarde', 'Qualquer horário'];

/** Asks the clinic for a consultation over WhatsApp. The clinic picks the date. */
function RequestForm({ visible, onClose, patientName }: { visible: boolean; onClose: () => void; patientName: string }) {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState(REQUEST_OPTIONS[0]);
  const [period, setPeriod] = useState(PERIODS[2]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const hasNumber = !!clinicWhatsappUrl('');

  async function send() {
    setError(null);
    if (!title.trim()) return setError('Escolha ou escreva o que você precisa.');
    const url = clinicWhatsappUrl(consultRequestMessage({ title, period, notes, patientName }));
    if (!url) return;
    try {
      await Linking.openURL(url);
      onClose();
      setNotes('');
    } catch {
      setError('Não foi possível abrir o WhatsApp. Verifique se ele está instalado.');
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12, paddingBottom: 12 }}>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            hitSlop={10}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: pressed ? '#F3C5C9' : '#FBE9EB' })}
          >
            <Text style={{ fontSize: 22, fontWeight: '700', color: colors.primary, marginTop: -2 }}>‹</Text>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.primary }}>Voltar</Text>
          </Pressable>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>Pedir consulta</Text>
          <View style={{ width: 96 }} />
        </View>

        <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 18 }}>
          <Text style={{ fontSize: 16, lineHeight: 23, color: colors.text }}>
            O pedido vai pelo WhatsApp do consultório. A data e o horário são marcados pelo consultório, e a consulta aparece aqui no app.
          </Text>

          <View style={{ gap: 10 }}>
            <Field label="O que você precisa" value={title} onChangeText={setTitle} placeholder="Ex.: Retorno" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {REQUEST_OPTIONS.map((o) => (
                <Chip key={o} text={o} on={title === o} onPress={() => setTitle(o)} />
              ))}
            </View>
          </View>

          <View style={{ gap: 10 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Período que prefere</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {PERIODS.map((o) => (
                <Chip key={o} text={o} on={period === o} onPress={() => setPeriod(o)} />
              ))}
            </View>
          </View>

          <Field
            label="Observações (opcional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Ex.: trazer resultado de exame"
            multiline
            style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: 14 }}
          />

          {error && (
            <View style={{ borderRadius: 12, padding: 12, backgroundColor: '#FCEBEA', borderLeftWidth: 4, borderLeftColor: colors.danger }}>
              <Text style={{ fontSize: 15, color: '#7A1B15', fontWeight: '500' }}>{error}</Text>
            </View>
          )}

          {hasNumber ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar o pedido ao consultório pelo WhatsApp"
              onPress={send}
              style={({ pressed }) => ({ minHeight: 56, borderRadius: 14, backgroundColor: pressed ? '#17683A' : '#1E8E4F', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 })}
            >
              <Text style={{ fontSize: 18, fontWeight: '800', color: '#fff', textAlign: 'center' }}>Enviar pelo WhatsApp</Text>
            </Pressable>
          ) : (
            <Text style={{ fontSize: 15, color: colors.muted }}>O WhatsApp do consultório ainda não foi configurado no app.</Text>
          )}
        </KeyboardAwareScrollView>
      </View>
    </Modal>
  );
}

function ApptForm({
  visible,
  initial,
  onClose,
  onSave,
}: {
  visible: boolean;
  initial: Appointment | null;
  onClose: () => void;
  onSave: (d: Omit<Appointment, 'id' | 'user_id' | 'done' | 'created_at' | 'source' | 'external_id'>) => Promise<string | null>;
}) {
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<Appointment['kind']>('consulta');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);

  // Current date/time from the fields, for the native picker.
  function pickerValue() {
    const d = new Date();
    const dm = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
    if (dm) d.setFullYear(Number(dm[3]), Number(dm[2]) - 1, Number(dm[1]));
    const tm = /^(\d{2}):(\d{2})$/.exec(time);
    if (tm) d.setHours(Number(tm[1]), Number(tm[2]), 0, 0);
    else d.setHours(9, 0, 0, 0);
    return d;
  }

  function onPick(e: DateTimePickerEvent, value?: Date) {
    if (Platform.OS === 'android') setPicker(null);
    if (e.type !== 'set' || !value) return;
    if (picker === 'date') setDate(`${pad(value.getDate())}/${pad(value.getMonth() + 1)}/${value.getFullYear()}`);
    else setTime(`${pad(value.getHours())}:${pad(value.getMinutes())}`);
  }

  useEffect(() => {
    if (!visible) return;
    const d = initial ? new Date(initial.scheduled_at) : null;
    setKind(initial?.kind ?? 'consulta');
    setTitle(initial?.title ?? '');
    setDate(d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '');
    setTime(d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '');
    setLocation(initial?.location ?? '');
    setNotes(initial?.notes ?? '');
    setError(null);
  }, [visible, initial]);

  function quickDay(offset: number) {
    const d = new Date(Date.now() + offset * 86400000);
    setDate(`${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`);
  }

  async function submit() {
    setError(null);
    if (!title.trim()) return setError('Escolha ou escreva o que é.');
    const when = parseDateTime(date, time);
    if (!when) return setError('Confira a data (dd/mm/aaaa) e o horário (hh:mm).');
    if (!initial && when.getTime() < Date.now() - 3600e3) return setError('Essa data já passou.');
    setBusy(true);
    const err = await onSave({
      kind,
      title: title.trim(),
      scheduled_at: when.toISOString(),
      location: location.trim() || null,
      notes: notes.trim() || null,
    });
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12, paddingBottom: 12 }}>
          <Pressable accessibilityRole="button"
            onPress={onClose}
            hitSlop={10}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: pressed ? '#F3C5C9' : '#FBE9EB' })}
          >
            <Text style={{ fontSize: 22, fontWeight: '700', color: colors.primary, marginTop: -2 }}>‹</Text>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.primary }}>Voltar</Text>
          </Pressable>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{initial ? 'Editar' : 'Agendar'}</Text>
          <View style={{ width: 96 }} />
        </View>

        <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 18 }}>
          <View style={{ flexDirection: 'row', backgroundColor: '#F1ECEA', borderRadius: 14, padding: 4 }}>
            {(['consulta', 'exame'] as const).map((k) => (
              <Pressable accessibilityRole="button"
                key={k}
                onPress={() => setKind(k)}
                style={{ flex: 1, minHeight: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === k ? '#fff' : 'transparent' }}
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: kind === k ? colors.text : colors.muted }}>{k === 'consulta' ? 'Consulta' : 'Exame'}</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ gap: 10 }}>
            <Field label="O que é" value={title} onChangeText={setTitle} placeholder="Ex.: Ecocardiograma" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {QUICK.filter((q) => q.kind === kind).map((q) => (
                <Chip key={q.title} text={q.title} on={title === q.title} onPress={() => setTitle(q.title)} />
              ))}
            </View>
          </View>

          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 3 }}>
                {Platform.OS === 'web' ? (
                  <Field label="Data" value={date} onChangeText={(t) => setDate(maskDate(t))} keyboardType="number-pad" placeholder="dd/mm/aaaa" />
                ) : (
                  <PickerField label="Data" value={date} placeholder="Escolher data" onPress={() => setPicker(picker === 'date' ? null : 'date')} />
                )}
              </View>
              <View style={{ flex: 2 }}>
                {Platform.OS === 'web' ? (
                  <Field label="Horário" value={time} onChangeText={(t) => setTime(maskTime(t))} keyboardType="number-pad" placeholder="hh:mm" />
                ) : (
                  <PickerField label="Horário" value={time} placeholder="Escolher" onPress={() => setPicker(picker === 'time' ? null : 'time')} />
                )}
              </View>
            </View>
            {picker && Platform.OS !== 'web' && (
              <DateTimePicker
                value={pickerValue()}
                mode={picker}
                display={Platform.OS === 'ios' ? (picker === 'date' ? 'inline' : 'spinner') : 'default'}
                is24Hour
                locale="pt-BR"
                minimumDate={picker === 'date' && !initial ? new Date(new Date().setHours(0, 0, 0, 0)) : undefined}
                minuteInterval={5}
                onChange={onPick}
              />
            )}
            {picker && Platform.OS === 'ios' && (
              <Pressable accessibilityRole="button" onPress={() => setPicker(null)} style={{ alignSelf: 'flex-end', paddingVertical: 6, paddingHorizontal: 4 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.primary }}>OK</Text>
              </Pressable>
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip text="Amanhã" on={false} onPress={() => quickDay(1)} />
              <Chip text="Em 1 semana" on={false} onPress={() => quickDay(7)} />
              <Chip text="Em 1 mês" on={false} onPress={() => quickDay(30)} />
            </View>
          </View>

          <Field label="Local (opcional)" value={location} onChangeText={setLocation} placeholder="Ex.: Hospital, clínica, laboratório" />
          <Field
            label="Observações (opcional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Ex.: jejum de 8 horas, levar exames anteriores"
            multiline
            style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: 14 }}
          />

          {error && (
            <View style={{ borderRadius: 12, padding: 12, backgroundColor: '#FCEBEA', borderLeftWidth: 4, borderLeftColor: colors.danger }}>
              <Text style={{ fontSize: 15, color: '#7A1B15', fontWeight: '500' }}>{error}</Text>
            </View>
          )}
          <Button title={initial ? 'Salvar alterações' : 'Salvar e ativar lembretes'} onPress={submit} loading={busy} />
        </KeyboardAwareScrollView>
      </View>
    </Modal>
  );
}

const card = elevated(20, 18, 14);

function Field({ label, style, ...props }: ComponentProps<typeof TextInput> & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{label}</Text>
      <TextInput
        placeholderTextColor="#A9A1A1"
        style={[
          { minHeight: 54, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 18, color: colors.text },
          style,
        ]}
        {...props}
      />
    </View>
  );
}

function Chip({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button"
      onPress={onPress}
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

function PickerField({ label, value, placeholder, onPress }: { label: string; value: string; placeholder: string; onPress: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{label}</Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || 'não escolhido'}`}
        style={({ pressed }) => ({ minHeight: 54, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: pressed ? '#F7F3F2' : '#fff', paddingHorizontal: 14, justifyContent: 'center' })}
      >
        <Text style={{ fontSize: 18, color: value ? colors.text : '#A9A1A1', fontWeight: value ? '700' : '400' }}>{value || placeholder}</Text>
      </Pressable>
    </View>
  );
}
