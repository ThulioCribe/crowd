import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { CachedNote, LoadError, SkeletonCard } from '../components/feedback';
import { Button, colors, elevated } from '../components/ui';
import { useAuth } from '../lib/auth';
import { flushClinicPush } from '../lib/push';
import { supabase, type HealthLog } from '../lib/supabase';
import { must, useLoad, usePullRefresh } from '../lib/useLoad';
import { buzz } from '../components/toast';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const NO_LOGS: never[] = [];

const HERO = '#9E1B2D';
const DAY = 86400000;
const SYMPTOMS = [
  'Falta de ar',
  'Cansaço fora do normal',
  'Tontura',
  'Palpitação',
  'Tosse à noite',
  'Dormiu com mais travesseiros',
  'Dor no peito',
  'Desmaio',
];
const URGENT = ['Dor no peito', 'Desmaio'];

const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromLocal = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export default function Diario() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [weight, setWeight] = useState('');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [swelling, setSwelling] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info' | 'warn'; text: string } | null>(null);
  const today = localDate(new Date());

  const remote = useLoad<HealthLog[]>('health60', async () =>
    must(
      await supabase
        .from('health_logs')
        .select('*')
        .gte('logged_on', localDate(new Date(Date.now() - 60 * DAY)))
        .order('logged_on', { ascending: false }),
    ).map((l) => ({ ...l, weight_kg: l.weight_kg != null ? Number(l.weight_kg) : null })),
  );
  const logs = remote.data ?? NO_LOGS;
  const load = remote.reload;

  // Prefill today's form once, from what was already saved today.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !remote.data) return;
    prefilled.current = true;
    const t = remote.data.find((l) => l.logged_on === today);
    if (t) {
      setWeight(t.weight_kg != null ? String(t.weight_kg).replace('.', ',') : '');
      setSymptoms(t.symptoms);
      setSwelling(t.swelling);
      setNote(t.note ?? '');
    }
  }, [remote.data, today]);

  const todayLog = logs.find((l) => l.logged_on === today);

  async function save() {
    setMessage(null);
    const w = weight.trim() ? Number(weight.replace(',', '.')) : null;
    if (w != null && !(w >= 20 && w <= 350)) {
      setMessage({ kind: 'error', text: 'Confira o peso. Use quilos, por exemplo 78,5.' });
      return;
    }
    if (w == null && symptoms.length === 0 && !swelling && !note.trim()) {
      setMessage({ kind: 'error', text: 'Anote o peso ou marque como você está hoje.' });
      return;
    }
    if (!session) return;
    setBusy(true);
    const { error } = await supabase.from('health_logs').upsert(
      {
        user_id: session.user.id,
        logged_on: today,
        weight_kg: w != null ? Math.round(w * 10) / 10 : null,
        symptoms,
        swelling,
        note: note.trim() || null,
      },
      { onConflict: 'user_id,logged_on' },
    );
    setBusy(false);
    if (error) {
      setMessage({ kind: 'error', text: 'Não foi possível salvar. Verifique a internet e tente de novo; o que você marcou continua na tela.' });
      return;
    }
    // Chest pain or fainting alerts the doctor (queued by the database); send it now.
    if (symptoms.some((s) => URGENT.includes(s))) flushClinicPush();
    await load();
    buzz(symptoms.some((s) => URGENT.includes(s)) ? 'error' : 'success');

    if (symptoms.some((s) => URGENT.includes(s))) {
      Alert.alert(
        'Procure atendimento',
        'Dor no peito ou desmaio podem ser sinais de urgência. Ligue 192 (SAMU) ou vá a um pronto-socorro agora.',
      );
      return;
    }
    // Rapid weight gain can mean fluid retention.
    if (w != null) {
      const prev = logs.filter((l) => l.logged_on !== today && l.weight_kg != null);
      const yesterday = prev.find((l) => l.logged_on === localDate(new Date(Date.now() - DAY)));
      const threeDays = prev.filter((l) => fromLocal(l.logged_on).getTime() >= fromLocal(today).getTime() - 3 * DAY);
      const minRecent = threeDays.length ? Math.min(...threeDays.map((l) => l.weight_kg as number)) : null;
      if ((yesterday && w - (yesterday.weight_kg as number) >= 1) || (minRecent != null && w - minRecent >= 2)) {
        setMessage({
          kind: 'warn',
          text: 'Seu peso subiu rápido (mais de 1 kg em um dia ou 2 kg em 3 dias). Isso pode ser retenção de líquido: entre em contato com o consultório.',
        });
        return;
      }
    }
    setMessage({ kind: 'info', text: 'Diário de hoje salvo.' });
  }

  const weights = useMemo(
    () =>
      logs
        .filter((l) => l.weight_kg != null && fromLocal(l.logged_on).getTime() >= Date.now() - 30 * DAY)
        .map((l) => ({ t: fromLocal(l.logged_on).getTime(), w: l.weight_kg as number, key: l.logged_on }))
        .sort((a, b) => a.t - b.t),
    [logs],
  );

  const pull = usePullRefresh(load);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <KeyboardAwareScrollView bottomOffset={24} refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor="#fff" colors={[colors.primary]} />} style={{ flex: 1, backgroundColor: colors.bg }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 88 }}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>‹ Voltar</Text>
        </Pressable>
        <Text style={{ marginTop: 6, fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Diário de saúde</Text>
        <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
          Peso e sintomas do dia. Pese-se de manhã, depois de ir ao banheiro e antes do café.
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -64, gap: 16 }}>
        <View style={card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label text="Hoje" />
            {todayLog && <Text style={{ fontSize: 14, fontWeight: '700', color: '#2E7D4F' }}>✓ Já anotado</Text>}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text, flex: 1 }}>Peso</Text>
            <TextInput
              value={weight}
              onChangeText={(t) => setWeight(t.replace(/[^\d,\.]/g, '').slice(0, 5))}
              keyboardType="decimal-pad"
              placeholder="78,5"
              placeholderTextColor="#D3CCCA"
              style={{ width: 130, minHeight: 64, borderRadius: 16, borderWidth: 1, borderColor: colors.border, textAlign: 'center', fontSize: 30, fontWeight: '800', color: colors.text }}
            />
            <Text style={{ fontSize: 18, color: colors.muted }}>kg</Text>
          </View>

          <Pressable
            onPress={() => setSwelling((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: swelling }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: swelling ? colors.primary : colors.border, backgroundColor: swelling ? '#FBE9EB' : '#fff' }}
          >
            <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: swelling ? colors.primary : '#C9C1BF', backgroundColor: swelling ? colors.primary : '#fff', alignItems: 'center', justifyContent: 'center' }}>
              {swelling && <Text style={{ color: '#fff', fontWeight: '900', fontSize: 15 }}>✓</Text>}
            </View>
            <Text style={{ flex: 1, fontSize: 17, fontWeight: '600', color: colors.text }}>Pés ou pernas inchados</Text>
          </Pressable>

          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Como você está hoje?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip text="Estou bem" on={symptoms.length === 0 && !swelling} onPress={() => { setSymptoms([]); setSwelling(false); }} good />
            {SYMPTOMS.map((s) => (
              <Chip key={s} text={s} on={symptoms.includes(s)} onPress={() => setSymptoms((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))} />
            ))}
          </View>

          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Observação (opcional)"
            placeholderTextColor="#A9A1A1"
            maxLength={300}
            multiline
            style={{ minHeight: 70, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingTop: 12, fontSize: 17, color: colors.text, textAlignVertical: 'top' }}
          />

          {message && <Notice {...message} />}
          <Button title={todayLog ? 'Atualizar diário de hoje' : 'Salvar diário de hoje'} onPress={save} loading={busy} />
        </View>

        {remote.cachedAt && <CachedNote at={remote.cachedAt} onRetry={load} />}
        {remote.status === 'error' && <LoadError onRetry={load} offline={remote.offline} />}
        {remote.status === 'loading' ? (
          <SkeletonCard lines={5} />
        ) : (
        <View style={card}>
          <Label text="Peso nos últimos 30 dias" />
          {weights.length < 2 ? (
            <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>Anote o peso por alguns dias para ver a evolução aqui.</Text>
          ) : (
            <WeightChart points={weights} />
          )}
        </View>
        )}

        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 4 }}>Dias anteriores</Text>
        {logs.filter((l) => l.logged_on !== today).length === 0 ? (
          <Text style={{ fontSize: 16, color: colors.muted }}>Seus registros aparecem aqui.</Text>
        ) : (
          <View style={[card, { paddingVertical: 4, gap: 0 }]}>
            {logs
              .filter((l) => l.logged_on !== today)
              .slice(0, 30)
              .map((l, i) => {
                const issues = [...(l.swelling ? ['Inchaço'] : []), ...l.symptoms];
                return (
                  <View key={l.id} style={{ paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: '#F0EBE9', gap: 2 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.muted }}>
                        {fromLocal(l.logged_on).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                      </Text>
                      {l.weight_kg != null && (
                        <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{l.weight_kg.toFixed(1).replace('.', ',')} kg</Text>
                      )}
                    </View>
                    <Text style={{ fontSize: 15, color: issues.length ? colors.primary : '#2E7D4F' }}>{issues.length ? issues.join(' · ') : 'Bem'}</Text>
                    {l.note ? <Text style={{ fontSize: 14, color: colors.muted }}>{l.note}</Text> : null}
                  </View>
                );
              })}
          </View>
        )}
      </View>
    </KeyboardAwareScrollView>
    </View>
  );
}

function WeightChart({ points }: { points: { t: number; w: number; key: string }[] }) {
  const [width, setWidth] = useState(0);
  const H = 160;
  const pad = { l: 36, r: 16, t: 12, b: 22 };
  const min = Math.floor(Math.min(...points.map((p) => p.w)) - 1);
  const max = Math.ceil(Math.max(...points.map((p) => p.w)) + 1);
  const t0 = Date.now() - 30 * DAY;
  const x = (t: number) => pad.l + ((t - t0) / (Date.now() - t0)) * (width - pad.l - pad.r);
  const y = (w: number) => pad.t + (1 - (w - min) / (max - min)) * (H - pad.t - pad.b);
  const last = points[points.length - 1];
  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height: H }}>
      {width > 0 && (
        <Svg width={width} height={H}>
          {[min, (min + max) / 2, max].map((v) => (
            <Line key={v} x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} stroke="#ECE7E5" strokeWidth={1} />
          ))}
          {[min, max].map((v) => (
            <SvgText key={`l${v}`} x={pad.l - 6} y={y(v) + 4} fontSize={11} fill={colors.muted} textAnchor="end">
              {v}
            </SvgText>
          ))}
          <Polyline points={points.map((p) => `${x(p.t)},${y(p.w)}`).join(' ')} fill="none" stroke="#257de0" strokeWidth={2} strokeLinejoin="round" />
          {points.map((p) => (
            <Circle key={p.key} cx={x(p.t)} cy={y(p.w)} r={4} fill="#257de0" stroke="#fff" strokeWidth={2} />
          ))}
          <SvgText x={Math.min(x(last.t), width - pad.r)} y={y(last.w) - 10} fontSize={12} fontWeight="700" fill={colors.text} textAnchor="end">
            {last.w.toFixed(1).replace('.', ',')} kg
          </SvgText>
          <SvgText x={pad.l} y={H - 4} fontSize={11} fill={colors.muted}>
            30 dias atrás
          </SvgText>
          <SvgText x={width - pad.r} y={H - 4} fontSize={11} fill={colors.muted} textAnchor="end">
            Hoje
          </SvgText>
        </Svg>
      )}
    </View>
  );
}

const card = elevated(20, 20, 14);

function Label({ text }: { text: string }) {
  return <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{text}</Text>;
}

function Chip({ text, on, onPress, good }: { text: string; on: boolean; onPress: () => void; good?: boolean }) {
  const c = good ? '#2E7D4F' : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 40, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: on ? c : colors.border, backgroundColor: on ? (good ? '#EAF3EC' : '#FBE9EB') : '#fff' }}
    >
      <Text style={{ fontSize: 15, fontWeight: '600', color: on ? c : colors.text }}>{text}</Text>
    </Pressable>
  );
}

function Notice({ kind, text }: { kind: 'error' | 'info' | 'warn'; text: string }) {
  const bg = kind === 'info' ? '#EAF3EC' : kind === 'warn' ? '#FFF4E0' : '#FCEBEA';
  const bar = kind === 'info' ? '#2E7D4F' : kind === 'warn' ? '#C77700' : colors.danger;
  const fg = kind === 'info' ? '#1E5535' : kind === 'warn' ? '#6B4100' : '#7A1B15';
  return (
    <View accessibilityLiveRegion="polite" style={{ borderRadius: 12, padding: 12, backgroundColor: bg, borderLeftWidth: 4, borderLeftColor: bar }}>
      <Text style={{ fontSize: 15, lineHeight: 21, color: fg, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}
