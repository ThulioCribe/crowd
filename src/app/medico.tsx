import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ClinicAgendaPanel } from '../components/clinic/ClinicAgendaPanel';
import { NoticesPanel } from '../components/clinic/NoticesPanel';
import { RequestsPanel } from '../components/clinic/RequestsPanel';
import { colors, elevated } from '../components/ui';
import { localDate } from '../lib/adherence';
import { buildAlerts, type PatientSummary } from '../lib/doctor';
import { useAuth } from '../lib/auth';
import { clinic } from '../lib/clinic';
import { classifyPressure } from '../lib/pressure';
import { clearUserCache } from '../lib/cache';
import { logAccess } from '../lib/accessLog';
import { useProfileAccess } from '../lib/role';
import { supabase } from '../lib/supabase';
import { registerForClinicPush, unregisterClinicPush } from '../lib/push';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const HERO = '#9E1B2D';
const DAY = 86400000;

export default function Medico() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [items, setItems] = useState<PatientSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const { role } = useProfileAccess();
  const isDoctor = role === 'doctor';
  const [tab, setTab] = useState<'pacientes' | 'agenda' | 'pedidos' | 'recados' | null>(null);
  // A "new request" notification opens this screen on the Pedidos tab.
  const { aba } = useLocalSearchParams<{ aba?: string }>();
  const [openRequests, setOpenRequests] = useState<number | null>(null);
  const current = tab ?? (role === 'secretary' || aba === 'pedidos' ? 'pedidos' : 'pacientes');

  // The clinic area requires two-step verification (the database enforces it too).
  useEffect(() => {
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (data && data.currentLevel !== 'aal2') router.replace('/verificacao');
      // Alerts about patients only reach a phone that finished two-step verification.
      else if (data) registerForClinicPush('staff');
    });
  }, []);

  const load = useCallback(async () => {
    if (!session) return;
    const since30 = new Date(Date.now() - 30 * DAY).toISOString();
    const since14 = localDate(new Date(Date.now() - 14 * DAY));
    const [p, r, h, m, l, a] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, phone').eq('share_with_doctor', true).neq('id', session.user.id),
      supabase.from('pressure_readings').select('*').gte('measured_at', since30).order('measured_at', { ascending: false }),
      supabase.from('health_logs').select('*').gte('logged_on', since14),
      supabase.from('medications').select('*').eq('active', true),
      supabase.from('medication_logs').select('*').gte('taken_on', since14),
      supabase.from('appointments').select('*').eq('done', false).gte('scheduled_at', new Date().toISOString()).order('scheduled_at'),
    ]);
    const by = <T extends { user_id: string }>(rows: T[] | null, id: string) => (rows ?? []).filter((x) => x.user_id === id);
    const list = (p.data ?? []).map((patient) => {
      const readings = by(r.data, patient.id);
      const { alerts, avg7, adherence7 } = buildAlerts(readings, by(h.data, patient.id), by(m.data, patient.id), by(l.data, patient.id));
      return { patient, last: readings[0] ?? null, avg7, adherence7, nextAppt: by(a.data, patient.id)[0] ?? null, alerts };
    });
    logAccess(null, 'viu_lista');
    list.sort((x, y) => (y.alerts[0]?.level ?? -1) - (x.alerts[0]?.level ?? -1) || (x.patient.full_name ?? '').localeCompare(y.patient.full_name ?? ''));
    setItems(list);
    setLoaded(true);
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => (i.patient.full_name ?? '').toLowerCase().includes(q) || (i.patient.email ?? '').toLowerCase().includes(q)) : items;
  }, [items, query]);

  const urgent = items.filter((i) => i.alerts[0]?.level === 2).length;
  const attention = items.filter((i) => i.alerts[0]?.level === 1).length;

  async function signOut() {
    const { data } = await supabase.auth.getUser();
    if (data.user) await clearUserCache(data.user.id);
    await unregisterClinicPush();
    await supabase.auth.signOut();
    router.replace('/login');
  }

  return (
    <KeyboardAwareScrollView bottomOffset={24}
      style={{ flex: 1, backgroundColor: colors.bg }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor="#fff" onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 20, paddingHorizontal: 24, paddingBottom: 84 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: 'rgba(255,255,255,0.8)', letterSpacing: 0.8 }}>{isDoctor ? 'ÁREA DO MÉDICO' : 'ÁREA DO CONSULTÓRIO'}</Text>
          <Pressable accessibilityRole="button" onPress={signOut} hitSlop={10}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#fff' }}>Sair</Text>
          </Pressable>
        </View>
        <Text style={{ marginTop: 8, fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>{clinic.doctorName}</Text>
        <Text style={{ marginTop: 2, fontSize: 15, color: 'rgba(255,255,255,0.85)' }}>
          {clinic.specialty} · {clinic.crm} · RQE {clinic.rqe}
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -60, gap: 14 }}>
        <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, padding: 4, shadowColor: '#3B0A12', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
          {(
            [
              ...(isDoctor ? [{ key: 'pacientes', label: 'Pacientes' }] : []),
              { key: 'agenda', label: 'Agenda' },
              { key: 'pedidos', label: openRequests ? `Pedidos (${openRequests})` : 'Pedidos' },
              { key: 'recados', label: 'Recados' },
            ] as { key: 'pacientes' | 'agenda' | 'pedidos' | 'recados'; label: string }[]
          ).map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: current === t.key }}
              style={{ flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: current === t.key ? colors.primary : 'transparent' }}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 14, fontWeight: '800', color: current === t.key ? '#fff' : colors.text }}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        {current === 'pedidos' && <RequestsPanel onCount={setOpenRequests} />}
        {current === 'recados' && <NoticesPanel />}
        {current === 'agenda' && <ClinicAgendaPanel />}

        {current === 'pacientes' && isDoctor && (
        <>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat value={items.length} label="Pacientes" />
          <Stat value={urgent} label="Urgentes" color={urgent ? '#8E1020' : undefined} />
          <Stat value={attention} label="Atenção" color={attention ? '#C77700' : undefined} />
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar paciente por nome ou e-mail"
          placeholderTextColor="#A9A1A1"
          style={{ minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 17, color: colors.text }}
        />

        {loaded && items.length === 0 && (
          <View style={card}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>Nenhum paciente compartilhando ainda</Text>
            <Text style={{ fontSize: 15, lineHeight: 22, color: colors.muted }}>
              Os pacientes aparecem aqui depois que tocam em “Permitir” no cartão “Compartilhar com o seu médico”, na tela inicial do app deles.
            </Text>
          </View>
        )}

        {filtered.map((it) => {
          const top = it.alerts[0];
          const c = it.last ? classifyPressure(it.last.systolic, it.last.diastolic) : null;
          return (
            <Pressable
              key={it.patient.id}
              onPress={() => router.push({ pathname: '/paciente/[id]', params: { id: it.patient.id } })}
              accessibilityRole="button"
              style={({ pressed }) => [
                card,
                top?.level === 2 && { borderWidth: 2, borderColor: '#8E1020' },
                pressed && { backgroundColor: '#FBF6F5' },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#FBE9EB', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: colors.primary }}>
                    {(it.patient.full_name ?? '?')
                      .split(' ')
                      .filter(Boolean)
                      .map((w) => w[0])
                      .filter((_, i, a) => i === 0 || i === a.length - 1)
                      .join('')
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }} numberOfLines={1}>
                    {it.patient.full_name || it.patient.email}
                  </Text>
                  <Text style={{ fontSize: 14, color: colors.muted }} numberOfLines={1}>
                    {it.last
                      ? `Última ${it.last.systolic}/${it.last.diastolic} · ${new Date(it.last.measured_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
                      : 'Sem medições'}
                    {it.adherence7 != null ? ` · Adesão ${it.adherence7}%` : ''}
                  </Text>
                </View>
                {c && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.color }} />}
                <Text style={{ fontSize: 24, color: '#C9C1BF' }}>›</Text>
              </View>
              {it.alerts.filter((a) => a.level > 0).length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {it.alerts
                    .filter((a) => a.level > 0)
                    .map((a) => (
                      <View key={a.text} style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: a.level === 2 ? '#FCEBEA' : '#FFF4E0' }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: a.level === 2 ? '#8E1020' : '#6B4100' }}>
                          {a.level === 2 ? '⚠ ' : ''}
                          {a.text}
                        </Text>
                      </View>
                    ))}
                </View>
              )}
              {it.nextAppt && (
                <Text style={{ fontSize: 14, color: colors.muted }}>
                  Próximo: {it.nextAppt.title},{' '}
                  {new Date(it.nextAppt.scheduled_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </Text>
              )}
            </Pressable>
          );
        })}

        <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center', paddingHorizontal: 8, marginTop: 4 }}>
          Somente pacientes que autorizaram o compartilhamento aparecem aqui. Os alertas são automáticos e não substituem a avaliação clínica.
        </Text>
        </>
        )}
      </View>
    </KeyboardAwareScrollView>
  );
}

const card = elevated(18, 16, 10);

function Stat({ value, label, color }: { value: number; label: string; color?: string }) {
  return (
    <View style={[card, { flex: 1, alignItems: 'center', gap: 0, paddingVertical: 14 }]}>
      <Text style={{ fontSize: 26, fontWeight: '800', color: color ?? colors.text }}>{value}</Text>
      <Text style={{ fontSize: 13, color: colors.muted }}>{label}</Text>
    </View>
  );
}
