import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppMenu, MenuButton } from '../../components/AppMenu';
import { CachedNote, LoadError, SkeletonCard } from '../../components/feedback';
import { PulseIcon, ScaleIcon } from '../../components/icons';
import { Button, colors, elevated } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setSharing, useProfileAccess } from '../../lib/role';
import { clinic } from '../../lib/clinic';
import { classifyPressure } from '../../lib/pressure';
import { useQueue } from '../../lib/offlineQueue';
import { activeNotices } from '../../lib/clinicDocs';
import { localDate } from '../../lib/adherence';
import { supabase, type Appointment, type CarePlan, type ClinicNotice, type HealthLog, type PressureReading } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';
import { formatKg, weightSummary, weightWeek } from '../../lib/weight';
import { formatMeasure, KIND_ORDER, latestByKind, MEASURE_KINDS, type HealthMeasure } from '../../lib/measures';

const HERO = '#9E1B2D';
const DAY = 24 * 60 * 60 * 1000;

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export default function Inicio() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { sharing, refresh: refreshAccess } = useProfileAccess();
  const [sharingBusy, setSharingBusy] = useState(false);
  const firstName = String(session?.user.user_metadata?.full_name ?? '').split(' ')[0];

  type Home = { readings: PressureReading[]; health?: HealthLog[]; measures?: HealthMeasure[]; nextAppt: Appointment | null; notices?: ClinicNotice[]; plan?: CarePlan | null };
  const remote = useLoad<Home>('home', async () => {
    const [a, r, h] = await Promise.all([
      supabase
        .from('appointments')
        .select('*')
        .eq('done', false)
        .gte('scheduled_at', new Date(Date.now() - 2 * 3600e3).toISOString())
        .order('scheduled_at')
        .limit(1),
      supabase
        .from('pressure_readings')
        .select('*')
        .gte('measured_at', new Date(Date.now() - 7 * DAY).toISOString())
        .order('measured_at', { ascending: false }),
      supabase
        .from('health_logs')
        .select('*')
        .not('weight_kg', 'is', null)
        .gte('logged_on', localDate(new Date(Date.now() - 30 * DAY)))
        .order('logged_on', { ascending: false }),
    ]);
    const [n, p, ms] = await Promise.all([
      supabase.from('clinic_notices').select('*').order('created_at', { ascending: false }).limit(5),
      supabase.from('care_plans').select('*').eq('patient_id', session!.user.id).maybeSingle(),
      supabase
        .from('health_measures')
        .select('*')
        .gte('measured_at', new Date(Date.now() - 30 * DAY).toISOString())
        .order('measured_at', { ascending: false })
        .limit(200),
    ]);
    let readings = must(r);
    // Keep the latest reading even if it is older than a week.
    if (readings.length === 0) readings = must(await supabase.from('pressure_readings').select('*').order('measured_at', { ascending: false }).limit(1));
    return { readings, health: must(h), nextAppt: must(a)[0] ?? null, notices: activeNotices(n.data ?? []), plan: p.data ?? null, measures: (ms.data ?? []).map((m) => ({ ...m, value: Number(m.value) })) };
  });
  const load = remote.reload;
  const queue = useQueue();
  const pendingReadings = queue
    .filter((q) => q.kind === 'insert' && q.table === 'pressure_readings')
    .map((q) => (q as unknown as { row: PressureReading }).row);
  const readings = useMemo(
    () => [...pendingReadings, ...(remote.data?.readings ?? [])].sort((a, b) => (a.measured_at < b.measured_at ? 1 : -1)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [remote.data, queue],
  );
  const weight = useMemo(() => weightSummary(remote.data?.health ?? [], localDate(new Date())), [remote.data]);
  const lastMeasures = useMemo(() => latestByKind(remote.data?.measures ?? []), [remote.data]);
  const weightStats = useMemo(() => weightWeek(remote.data?.health ?? [], localDate(new Date())), [remote.data]);
  const nextAppt = remote.data?.nextAppt ?? null;
  const notice = remote.data?.notices?.[0] ?? null;
  const plan = remote.data?.plan ?? null;

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const last = readings[0] ?? null;
  const category = last ? classifyPressure(last.systolic, last.diastolic) : null;

  const week = useMemo(() => {
    const inWeek = readings.filter((r) => Date.now() - new Date(r.measured_at).getTime() <= 7 * DAY);
    if (inWeek.length === 0) return null;
    const avg = (k: 'systolic' | 'diastolic') => Math.round(inWeek.reduce((n, r) => n + r[k], 0) / inWeek.length);
    const pulses = inWeek.map((r) => r.pulse).filter((p): p is number => p != null);
    return {
      count: inWeek.length,
      sys: avg('systolic'),
      dia: avg('diastolic'),
      pulse: pulses.length ? Math.round(pulses.reduce((a, b) => a + b, 0) / pulses.length) : null,
    };
  }, [readings]);

  const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" />}
    >
      {/* Header */}
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 20, paddingHorizontal: 24, paddingBottom: 96 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 15, color: 'rgba(255,255,255,0.8)', fontWeight: '600' }}>{today.charAt(0).toUpperCase() + today.slice(1)}</Text>
          <MenuButton onPress={() => setMenuOpen(true)} />
        </View>
        <Text style={{ marginTop: 10, fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>
          {greeting()}
          {firstName ? `, ${firstName}` : ''}
        </Text>
        <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
          Acompanhamento com {clinic.doctorName}
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -72, gap: 16 }}>
        {/* Latest clinic notice */}
        {notice && (
          <Pressable
            onPress={() => router.push('/consultorio')}
            accessibilityRole="button"
            style={({ pressed }) => [card, { borderLeftWidth: 5, borderLeftColor: colors.primary, gap: 4, backgroundColor: pressed ? '#FBF6F5' : '#fff' }]}
          >
            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary, letterSpacing: 0.6 }}>RECADO DO CONSULTÓRIO</Text>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{notice.title}</Text>
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.muted }} numberOfLines={2}>
              {notice.body}
            </Text>
          </Pressable>
        )}

        {/* Last reading */}
        {remote.status === 'loading' ? (
          <SkeletonCard lines={2} big />
        ) : remote.status === 'error' ? (
          <LoadError onRetry={load} offline={remote.offline} />
        ) : (
        <View style={card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <SectionLabel icon={<PulseIcon color={colors.primary} size={20} />} text="Última pressão" />
            {last && <Text style={{ fontSize: 14, color: colors.muted }}>{relativeTime(last.measured_at)}</Text>}
          </View>
          {last && category ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <Text style={{ fontSize: 52, fontWeight: '800', color: colors.text, letterSpacing: -1, lineHeight: 58 }}>
                  {last.systolic}/{last.diastolic}
                </Text>
                <Text style={{ fontSize: 17, color: colors.muted, marginBottom: 10 }}>mmHg</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <StatusChip color={category.color} label={category.label} />
                {last.pulse ? <Text style={{ fontSize: 15, color: colors.muted }}>♥ {last.pulse} bpm</Text> : null}
              </View>
              {plan?.target_systolic && plan?.target_diastolic ? (
                <Text style={{ fontSize: 15, color: colors.muted }}>
                  Sua meta: abaixo de {plan.target_systolic}/{plan.target_diastolic}
                  {last.systolic < plan.target_systolic && last.diastolic < plan.target_diastolic ? ' · ✓ dentro da meta' : ' · acima da meta'}
                </Text>
              ) : null}
            </>
          ) : (
            <Text style={{ fontSize: 17, lineHeight: 24, color: colors.muted }}>
              Você ainda não registrou nenhuma medição. Meça sentado, depois de 5 minutos de descanso.
            </Text>
          )}
          <Button title={last ? 'Registrar nova medição' : 'Registrar primeira medição'} onPress={() => router.push('/pressao')} />
        </View>
        )}
        {remote.cachedAt && <CachedNote at={remote.cachedAt} onRetry={load} />}

        {/* Consent to share with the doctor */}
        {sharing === false && (
          <View style={[card, { borderWidth: 1.5, borderColor: '#F3C5C9' }]}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>Compartilhar com o seu médico?</Text>
            <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>
              Permita que o {clinic.doctorName} veja suas medições de pressão, remédios, diário e consultas para acompanhar você entre
              as consultas. Ele só consegue ver, não altera nada. Você pode desligar quando quiser em Privacidade e dados.
            </Text>
            <Button
              title="Permitir"
              loading={sharingBusy}
              onPress={async () => {
                if (!session) return;
                setSharingBusy(true);
                await setSharing(session.user.id, true);
                await refreshAccess();
                setSharingBusy(false);
              }}
            />
          </View>
        )}

        {/* Week summary */}
        {week && (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat value={`${week.sys}/${week.dia}`} label="Média 7 dias" />
            <Stat value={String(week.count)} label={week.count === 1 ? 'Medição' : 'Medições'} />
            <Stat value={week.pulse ? String(week.pulse) : '–'} label="Batimentos" />
          </View>
        )}

        {/* Weight (from the health diary), same layout as the last pressure */}
        {remote.status === 'loading' ? (
          <SkeletonCard lines={2} big />
        ) : remote.status === 'error' ? null : (
        <View style={card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <SectionLabel icon={<ScaleIcon color={colors.primary} size={20} />} text="Último peso" />
            {weight && (
              <Text style={{ fontSize: 14, color: colors.muted }}>
                {weight.isToday ? 'hoje' : relativeTime(`${weight.loggedOn}T12:00:00`)}
              </Text>
            )}
          </View>
          {weight ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <Text style={{ fontSize: 52, fontWeight: '800', color: colors.text, letterSpacing: -1, lineHeight: 58 }}>{formatKg(weight.kg)}</Text>
                <Text style={{ fontSize: 17, color: colors.muted, marginBottom: 10 }}>kg</Text>
              </View>
              {weight.change != null && (
                <View style={{ flexDirection: 'row' }}>
                  <StatusChip
                    color={weight.rapidGain ? '#E08A00' : weight.change > 0 ? '#C9C1BF' : '#2E9D5B'}
                    label={
                      weight.change === 0
                        ? 'Igual à pesagem anterior'
                        : `${weight.change > 0 ? '+' : '−'}${formatKg(Math.abs(weight.change))} kg desde a anterior`
                    }
                  />
                </View>
              )}
              {plan?.target_weight_kg ? (
                <Text style={{ fontSize: 15, color: colors.muted }}>
                  Sua meta: {formatKg(Number(plan.target_weight_kg))} kg
                  {weight.kg <= Number(plan.target_weight_kg) ? ' · ✓ dentro da meta' : ` · faltam ${formatKg(weight.kg - Number(plan.target_weight_kg))} kg`}
                </Text>
              ) : null}
              {weight.rapidGain && (
                <View style={{ backgroundColor: '#FFF4E0', borderRadius: 12, padding: 12 }}>
                  <Text style={{ fontSize: 15, lineHeight: 21, color: '#7A4B00', fontWeight: '600' }}>
                    Seu peso subiu rápido (mais de 1 kg em um dia ou 2 kg em 3 dias). Isso pode ser retenção de líquido: entre em contato com o consultório.
                  </Text>
                </View>
              )}
            </>
          ) : (
            <Text style={{ fontSize: 17, lineHeight: 24, color: colors.muted }}>
              Você ainda não anotou o seu peso. Pese-se de manhã, depois de ir ao banheiro e antes do café.
            </Text>
          )}
          <Button
            title={!weight ? 'Registrar primeiro peso' : weight.isToday ? 'Atualizar peso de hoje' : 'Registrar peso de hoje'}
            onPress={() => router.push('/diario')}
          />
        </View>
        )}

        {/* Weight week summary */}
        {weightStats && (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat value={`${formatKg(weightStats.avg)} kg`} label="Média 7 dias" />
            <Stat value={`${weightStats.count}/7`} label="Dias com peso" />
            <Stat
              value={weightStats.change == null ? '–' : `${weightStats.change > 0 ? '+' : weightStats.change < 0 ? '−' : ''}${formatKg(Math.abs(weightStats.change))}`}
              label="Variação 7 dias"
            />
          </View>
        )}

        {/* Other measurements: glucose, heart rate, sleep, activity */}
        {remote.status === 'ready' && (
          <View style={card}>
            <SectionLabel icon={<PulseIcon color={colors.primary} size={20} />} text="Outros registros" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {KIND_ORDER.map((k) => {
                const m = lastMeasures[k];
                return (
                  <Pressable
                    key={k}
                    onPress={() => router.push({ pathname: '/registros', params: { tipo: k } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${MEASURE_KINDS[k].label}: ${m ? `${formatMeasure(k, m.value)} ${MEASURE_KINDS[k].unit}` : 'sem registro'}`}
                    style={({ pressed }) => ({
                      width: '47%',
                      flexGrow: 1,
                      borderRadius: 14,
                      padding: 12,
                      gap: 2,
                      backgroundColor: pressed ? colors.primarySoft : '#F6F2F1',
                    })}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 0.5, textTransform: 'uppercase' }}>{MEASURE_KINDS[k].short}</Text>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }} numberOfLines={1} adjustsFontSizeToFit>
                      {m ? formatMeasure(k, m.value) : '–'}
                      {m ? <Text style={{ fontSize: 14, fontWeight: '600', color: colors.muted }}> {MEASURE_KINDS[k].unit}</Text> : null}
                    </Text>
                    <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={1}>{m ? relativeTime(m.measured_at) : 'Sem registro'}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Button title="Continuar registros" onPress={() => router.push('/registros')} />
          </View>
        )}

        {/* Next appointment */}
        <Pressable onPress={() => router.push('/agenda')} accessibilityRole="button" style={({ pressed }) => [card, { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: pressed ? '#FBF6F5' : '#fff' }]}>
          {nextAppt ? (
            <>
              <View style={{ width: 58, borderRadius: 14, backgroundColor: colors.primary, paddingVertical: 8, alignItems: 'center' }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#fff', textTransform: 'uppercase' }}>
                  {new Date(nextAppt.scheduled_at).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                </Text>
                <Text style={{ fontSize: 24, fontWeight: '800', color: '#fff' }}>{new Date(nextAppt.scheduled_at).getDate()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 0.5 }}>
                  {nextAppt.kind === 'exame' ? 'PRÓXIMO EXAME' : 'PRÓXIMA CONSULTA'}
                </Text>
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{nextAppt.title}</Text>
                <Text style={{ fontSize: 15, color: colors.muted }}>
                  {new Date(nextAppt.scheduled_at).toLocaleString('pt-BR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
            </>
          ) : (
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 0.5 }}>CONSULTAS E EXAMES</Text>
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>Anote a próxima consulta e receba um lembrete</Text>
            </View>
          )}
          <Text style={{ fontSize: 26, color: '#C9C1BF' }}>›</Text>
        </Pressable>

        {/* Shortcuts */}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Shortcut title="Diário de saúde" hint="Sintomas e peso" onPress={() => router.push('/diario')} />
          <Shortcut title="Orientações" hint="Cuidados do dia a dia" onPress={() => router.push('/orientacoes')} />
        </View>
        <Shortcut title="Meu consultório" hint="Plano de cuidado, receitas e pedidos ao consultório" onPress={() => router.push('/consultorio')} />

        {/* Emergency */}
        <View style={[card, { borderWidth: 1.5, borderColor: '#F3C5C9', shadowOpacity: 0, elevation: 0 }]}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>Sinais de alerta</Text>
          <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>
            Dor ou aperto no peito, falta de ar, desmaio ou fraqueza de um lado do corpo: não espere. Ligue
            para o SAMU.
          </Text>
          <Button variant="danger" title="Ligar 192" onPress={() => Linking.openURL('tel:192')} />
        </View>

        <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center', paddingHorizontal: 8 }}>
          {clinic.doctorName} · {clinic.specialty} · {clinic.crm} · RQE {clinic.rqe}
          {'\n'}O Ritmo não substitui a consulta médica.
        </Text>
      </View>
      <AppMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        name={String(session?.user.user_metadata?.full_name ?? '')}
        email={session?.user.email ?? ''}
      />
    </ScrollView>
  );
}

const card = elevated(20, 20, 14);

function SectionLabel({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {icon}
      <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{text}</Text>
    </View>
  );
}

function StatusChip({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F6F2F1', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{label}</Text>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={[card, { flex: 1, padding: 14, gap: 2, alignItems: 'center' }]}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

function Shortcut({ title, hint, onPress }: { title: string; hint: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [card, { flex: 1, padding: 16, gap: 4, backgroundColor: pressed ? '#FBF6F5' : '#fff' }]}
    >
      <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{title}</Text>
      <Text style={{ fontSize: 14, color: colors.muted }}>{hint}</Text>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary, marginTop: 4 }}>Abrir ›</Text>
    </Pressable>
  );
}
