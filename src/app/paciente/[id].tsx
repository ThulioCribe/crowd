import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CarePlanEditor } from '../../components/clinic/CarePlanEditor';
import { DocumentsPanel } from '../../components/clinic/DocumentsPanel';
import { PressureChart } from '../../components/PressureChart';
import { colors, elevated } from '../../components/ui';
import { adherence, localDate } from '../../lib/adherence';
import { logAccess } from '../../lib/accessLog';
import { buildAlerts } from '../../lib/doctor';
import { assessMeasure, contextLabel, formatMeasure, KIND_ORDER, MEASURE_KINDS, type HealthMeasure } from '../../lib/measures';
import { classifyPressure } from '../../lib/pressure';
import {
  supabase,
  type Appointment,
  type HealthLog,
  type Medication,
  type MedicationLog,
  type PressureReading,
} from '../../lib/supabase';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const HERO = '#9E1B2D';
const DAY = 86400000;

type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  street: string | null;
  street_number: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  share_consent_at: string | null;
};

export default function Paciente() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [readings, setReadings] = useState<PressureReading[]>([]);
  const [meds, setMeds] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [health, setHealth] = useState<HealthLog[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [measures, setMeasures] = useState<HealthMeasure[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    logAccess(id, 'abriu_ficha');
    (async () => {
      const [p, r, m, l, h, a, hm] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
        supabase.from('pressure_readings').select('*').eq('user_id', id).gte('measured_at', new Date(Date.now() - 90 * DAY).toISOString()).order('measured_at', { ascending: false }),
        supabase.from('medications').select('*').eq('user_id', id).order('created_at'),
        supabase.from('medication_logs').select('*').eq('user_id', id).gte('taken_on', localDate(new Date(Date.now() - 30 * DAY))),
        supabase.from('health_logs').select('*').eq('user_id', id).gte('logged_on', localDate(new Date(Date.now() - 30 * DAY))).order('logged_on', { ascending: false }),
        supabase.from('appointments').select('*').eq('user_id', id).order('scheduled_at'),
        supabase.from('health_measures').select('*').eq('user_id', id).gte('measured_at', new Date(Date.now() - 30 * DAY).toISOString()).order('measured_at', { ascending: false }),
      ]);
      setProfile(p.data);
      setReadings(r.data ?? []);
      setMeds(m.data ?? []);
      setLogs(l.data ?? []);
      setHealth((h.data ?? []).map((x) => ({ ...x, weight_kg: x.weight_kg != null ? Number(x.weight_kg) : null })));
      setAppts(a.data ?? []);
      setMeasures((hm.data ?? []).map((x) => ({ ...x, value: Number(x.value) })));
      setLoading(false);
    })();
  }, [id]);

  const { alerts, avg7, adherence7 } = useMemo(() => buildAlerts(readings, health, meds.filter((m) => m.active), logs), [readings, health, meds, logs]);
  const adherence30 = useMemo(() => adherence(meds.filter((m) => m.active), logs, 30), [meds, logs]);
  const upcoming = appts.filter((a) => !a.done && new Date(a.scheduled_at).getTime() >= Date.now());

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={{ flex: 1, padding: 24, paddingTop: insets.top + 24, backgroundColor: colors.bg, gap: 12 }}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.primary }}>‹ Voltar</Text>
        </Pressable>
        <Text style={{ fontSize: 18, color: colors.text }}>Paciente não encontrado ou sem autorização de compartilhamento.</Text>
      </View>
    );
  }

  const phoneDigits = (profile.phone ?? '').replace(/\D/g, '');
  const address = [
    [profile.street, profile.street_number].filter(Boolean).join(', '),
    profile.complement,
    profile.district,
    [profile.city, profile.state].filter(Boolean).join('/'),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <KeyboardAwareScrollView bottomOffset={24} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 84 }}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>‹ Pacientes</Text>
        </Pressable>
        <Text style={{ marginTop: 6, fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>{profile.full_name || profile.email}</Text>
        <Text style={{ fontSize: 14, color: 'rgba(255,255,255,0.8)' }}>
          Compartilhando desde {profile.share_consent_at ? new Date(profile.share_consent_at).toLocaleDateString('pt-BR') : '—'}
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -60, gap: 14 }}>
        {/* Contact */}
        <View style={card}>
          <Label text="Contato" />
          {profile.email ? <Text style={{ fontSize: 16, color: colors.text }}>{profile.email}</Text> : null}
          {address ? <Text style={{ fontSize: 15, lineHeight: 21, color: colors.muted }}>{address}</Text> : null}
          {phoneDigits ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Action text={`Ligar ${profile.phone}`} onPress={() => Linking.openURL(`tel:${phoneDigits}`)} />
              <Action text="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/55${phoneDigits}`)} />
            </View>
          ) : (
            <Text style={{ fontSize: 15, color: colors.muted }}>Telefone não cadastrado.</Text>
          )}
        </View>

        {/* Alerts */}
        {alerts.filter((a) => a.level > 0).length > 0 && (
          <View style={[card, { borderWidth: 1.5, borderColor: alerts[0].level === 2 ? '#8E1020' : '#F0D9A8' }]}>
            <Label text="Alertas" />
            {alerts
              .filter((a) => a.level > 0)
              .map((a) => (
                <Text key={a.text} style={{ fontSize: 16, fontWeight: '700', color: a.level === 2 ? '#8E1020' : '#6B4100' }}>
                  {a.level === 2 ? '⚠ ' : '• '}
                  {a.text}
                </Text>
              ))}
          </View>
        )}

        {/* Care plan */}
        <View style={card}>
          <Label text="Plano de cuidado (o paciente vê)" />
          <CarePlanEditor patientId={profile.id} />
        </View>

        {/* Summary */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat value={avg7 ? `${avg7.s}/${avg7.d}` : '–'} label="Média 7 dias" />
          <Stat value={adherence7 != null ? `${adherence7}%` : '–'} label="Adesão 7 dias" />
          <Stat value={adherence30 != null ? `${adherence30}%` : '–'} label="Adesão 30 dias" />
        </View>

        {/* Pressure */}
        <View style={card}>
          <PressureChart readings={readings} />
        </View>

        <View style={card}>
          <Label text="Últimas medições" />
          {readings.length === 0 ? (
            <Text style={{ fontSize: 15, color: colors.muted }}>Nenhuma medição nos últimos 90 dias.</Text>
          ) : (
            readings.slice(0, 12).map((r) => {
              const c = classifyPressure(r.systolic, r.diastolic);
              return (
                <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={{ width: 92, fontSize: 14, color: colors.muted }}>
                    {new Date(r.measured_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>
                    {r.systolic}/{r.diastolic}
                  </Text>
                  {r.pulse ? <Text style={{ fontSize: 14, color: colors.muted }}>♥ {r.pulse}</Text> : null}
                  <View style={{ flex: 1 }} />
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
                </View>
              );
            })
          )}
        </View>

        {/* Medications */}
        <View style={card}>
          <Label text="Remédios" />
          {meds.length === 0 ? (
            <Text style={{ fontSize: 15, color: colors.muted }}>Nenhum remédio cadastrado pelo paciente.</Text>
          ) : (
            meds.map((m) => {
              const adh = adherence([m], logs, 7);
              return (
                <View key={m.id} style={{ gap: 2, opacity: m.active ? 1 : 0.5 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>
                      {m.name}
                      {!m.active ? ' (pausado)' : ''}
                    </Text>
                    {adh != null && m.active && (
                      <Text style={{ fontSize: 15, fontWeight: '700', color: adh >= 80 ? '#2E7D4F' : '#C77700' }}>{adh}%</Text>
                    )}
                  </View>
                  <Text style={{ fontSize: 14, color: colors.muted }}>
                    {[m.dose, m.instructions, m.times.join(' · ')].filter(Boolean).join(' — ')}
                  </Text>
                </View>
              );
            })
          )}
          <Text style={{ fontSize: 12, color: colors.muted }}>Lista informada pelo paciente. A porcentagem é a adesão em 7 dias.</Text>
        </View>

        {/* Diary */}
        <View style={card}>
          <Label text="Diário (30 dias)" />
          {health.length === 0 ? (
            <Text style={{ fontSize: 15, color: colors.muted }}>Sem registros.</Text>
          ) : (
            health.slice(0, 14).map((h) => {
              const issues = [...(h.swelling ? ['Inchaço'] : []), ...h.symptoms];
              return (
                <View key={h.id} style={{ gap: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: colors.muted }}>
                      {new Date(`${h.logged_on}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                    </Text>
                    {h.weight_kg != null && <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{h.weight_kg.toFixed(1).replace('.', ',')} kg</Text>}
                  </View>
                  <Text style={{ fontSize: 14, color: issues.length ? colors.primary : '#2E7D4F' }}>{issues.length ? issues.join(' · ') : 'Bem'}</Text>
                  {h.note ? <Text style={{ fontSize: 13, color: colors.muted }}>{h.note}</Text> : null}
                </View>
              );
            })
          )}
        </View>

        {/* Other measurements */}
        <View style={card}>
          <Label text="Outros registros (30 dias)" />
          {measures.length === 0 ? (
            <Text style={{ fontSize: 15, color: colors.muted }}>Sem registros.</Text>
          ) : (
            KIND_ORDER.filter((k) => measures.some((x) => x.kind === k)).map((k) => {
              const rows = measures.filter((x) => x.kind === k);
              const avg = rows.reduce((n, x) => n + x.value, 0) / rows.length;
              return (
                <View key={k} style={{ gap: 2 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{MEASURE_KINDS[k].label}</Text>
                    <Text style={{ fontSize: 14, color: colors.muted }}>
                      média {formatMeasure(k, avg)} {MEASURE_KINDS[k].unit} · {rows.length} {rows.length === 1 ? 'registro' : 'registros'}
                    </Text>
                  </View>
                  {rows.slice(0, 5).map((x) => {
                    const flag = assessMeasure(x.kind, x.value, x.context);
                    const ctx = contextLabel(x.kind, x.context);
                    return (
                      <Text key={x.id} style={{ fontSize: 14, color: flag ? colors.primary : colors.muted }}>
                        {new Date(x.measured_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {formatMeasure(x.kind, x.value)} {MEASURE_KINDS[x.kind].unit}
                        {ctx ? ` · ${ctx}` : ''}
                      </Text>
                    );
                  })}
                </View>
              );
            })
          )}
        </View>

        {/* Documents */}
        <View style={card}>
          <Label text="Receitas e pedidos de exame" />
          <DocumentsPanel patientId={profile.id} />
        </View>

        {/* Appointments */}
        <View style={card}>
          <Label text="Próximas consultas e exames" />
          {upcoming.length === 0 ? (
            <Text style={{ fontSize: 15, color: colors.muted }}>Nada agendado.</Text>
          ) : (
            upcoming.map((a) => (
              <Text key={a.id} style={{ fontSize: 15, color: colors.text }}>
                {new Date(a.scheduled_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {a.title}
                {a.source === 'clinic' ? ' (consultório)' : ''}
              </Text>
            ))
          )}
        </View>
      </View>
    </KeyboardAwareScrollView>
  );
}

const card = elevated(18, 16, 10);

function Label({ text }: { text: string }) {
  return <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{text}</Text>;
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={[card, { flex: 1, alignItems: 'center', gap: 0, paddingVertical: 12 }]}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

function Action({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#F7F3F2' : '#fff' })}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary }} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}
