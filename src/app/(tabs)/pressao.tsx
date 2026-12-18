import { useMemo, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CachedNote, LoadError, SkeletonCard } from '../../components/feedback';
import { PressureChart } from '../../components/PressureChart';
import { Button, colors, elevated } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { classifyPressure, isPlausibleReading } from '../../lib/pressure';
import { newId, useQueue, writeOrQueue } from '../../lib/offlineQueue';
import { canEmailReportToClinic, canSendReportToClinic, emailReportToClinic, saveReportPdf, sendReportToClinic, shareReportPdf } from '../../lib/reportPdf';
import { ReportSheet, type ReportDestination } from '../../components/ReportSheet';
import { supabase, type PressureReading } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';
import { buzz } from '../../components/toast';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const HERO = '#9E1B2D';
const DAY = 24 * 60 * 60 * 1000;

const CONTEXTS = ['Em repouso', 'Ao acordar', 'Antes do remédio', 'Depois do remédio', 'Após exercício'];
const SYMPTOMS = ['Dor de cabeça', 'Tontura', 'Palpitação', 'Falta de ar', 'Dor no peito', 'Visão embaçada'];

const TIPS = [
  'Fique sentado e em silêncio por 5 minutos antes de medir.',
  'Costas apoiadas, pés no chão e pernas descruzadas.',
  'Braço apoiado na altura do coração, sem roupa apertada.',
  'Não fume, nem tome café, nem faça exercício 30 minutos antes.',
  'Faça 2 medições com 1 minuto de intervalo e registre as duas.',
];

const LEGEND = [
  { label: 'Ótima', range: 'abaixo de 120/80', color: '#2E8B57' },
  { label: 'Normal', range: '120–129 / 80–84', color: '#2E8B57' },
  { label: 'Pré-hipertensão', range: '130–139 / 85–89', color: '#C99A06' },
  { label: 'Hipertensão estágio 1', range: '140–159 / 90–99', color: '#E0662B' },
  { label: 'Hipertensão estágio 2', range: '160–179 / 100–109', color: '#C62839' },
  { label: 'Hipertensão estágio 3', range: '180/110 ou mais', color: '#8E1020' },
];

function dayLabel(d: Date) {
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / DAY);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  const s = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function Pressao() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [pulse, setPulse] = useState('');
  const [context, setContext] = useState<string | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [showTips, setShowTips] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportSheet, setReportSheet] = useState(false);
  const diaRef = useRef<TextInputInstance>(null);
  const pulseRef = useRef<TextInputInstance>(null);

  const remote = useLoad<PressureReading[]>('pressure90', async () =>
    must(
      await supabase
        .from('pressure_readings')
        .select('*')
        .gte('measured_at', new Date(Date.now() - 90 * DAY).toISOString())
        .order('measured_at', { ascending: false })
        .limit(500),
    ),
  );
  const load = remote.reload;
  const queue = useQueue();

  // Server data plus readings saved offline that are still waiting to be sent.
  const readings = useMemo(() => {
    const pending = queue
      .filter((q) => q.kind === 'insert' && q.table === 'pressure_readings')
      .map((q) => ({ ...((q as unknown as { row: PressureReading }).row), pending: true }));
    const deleted = new Set(queue.filter((q) => q.kind === 'delete' && q.table === 'pressure_readings').map((q) => (q as { rowId: string }).rowId));
    const server = (remote.data ?? []).filter((r) => !deleted.has(r.id) && !pending.some((p) => p.id === r.id));
    return [...pending, ...server].sort((a, b) => (a.measured_at < b.measured_at ? 1 : -1)) as (PressureReading & { pending?: boolean })[];
  }, [remote.data, queue]);

  const s = Number(systolic);
  const d = Number(diastolic);
  const preview = systolic.length >= 2 && diastolic.length >= 2 && isPlausibleReading(s, d) ? classifyPressure(s, d) : null;

  async function save() {
    setMessage(null);
    const p = pulse.trim() ? Number(pulse) : null;
    if (!isPlausibleReading(s, d, p)) {
      setMessage({ kind: 'error', text: 'Confira os números. Digite como aparece no aparelho, por exemplo 120 e 80.' });
      return;
    }
    if (!session) return;
    const parts = [context, symptoms.length ? `Sintomas: ${symptoms.join(', ')}` : null, note.trim() || null].filter(Boolean);
    setBusy(true);
    const result = await writeOrQueue({
      kind: 'insert',
      table: 'pressure_readings',
      row: {
        id: newId(),
        user_id: session.user.id,
        systolic: s,
        diastolic: d,
        pulse: p,
        note: parts.length ? parts.join(' · ') : null,
        measured_at: new Date().toISOString(),
      },
    });
    setBusy(false);
    if (typeof result === 'object') {
      setMessage({ kind: 'error', text: 'Não foi possível salvar. Tente de novo.' });
      return;
    }
    const queued = result === 'queued';
    const category = classifyPressure(s, d);
    const worrying = symptoms.some((x) => ['Dor no peito', 'Falta de ar', 'Visão embaçada'].includes(x));
    setSystolic('');
    setDiastolic('');
    setPulse('');
    setContext(null);
    setSymptoms([]);
    setNote('');
    load();
    buzz(category.urgent || worrying ? 'error' : 'success');
    if (category.urgent || worrying) {
      Alert.alert(
        category.urgent ? 'Pressão muito alta' : 'Atenção aos sintomas',
        'Descanse 5 minutos e meça de novo. Se continuar alta, ou se houver dor no peito, falta de ar, ' +
          'visão embaçada, tontura forte ou dor de cabeça intensa, ligue 192 (SAMU) ou procure um pronto-socorro.',
      );
    } else {
      setMessage({
        kind: 'info',
        text: queued
          ? `Medição ${s}/${d} guardada no celular. Ela será enviada sozinha quando a internet voltar.`
          : `Medição salva: ${s}/${d}, ${category.label.toLowerCase()}.`,
      });
    }
  }

  function confirmDelete(r: PressureReading) {
    Alert.alert('Excluir medição', `Excluir ${r.systolic}/${r.diastolic} de ${new Date(r.measured_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await writeOrQueue({ kind: 'delete', table: 'pressure_readings', rowId: r.id });
          load();
        },
      },
    ]);
  }

  function askReport() {
    if (readings.length === 0) {
      setMessage({ kind: 'error', text: 'Ainda não há medições para enviar. Registre a primeira acima.' });
      return;
    }
    setReportSheet(true);
  }

  async function makeReport(days: number, to: ReportDestination) {
    setReportSheet(false);
    if (!session || reporting) return;
    const inPeriod = readings.filter((r) => Date.now() - new Date(r.measured_at).getTime() <= days * DAY);
    if (inPeriod.length === 0) {
      setMessage({ kind: 'error', text: `Não há medições nos últimos ${days} dias.` });
      return;
    }
    setReporting(true);
    try {
      const opts = {
        userId: session.user.id,
        fallbackName: String(session.user.user_metadata?.full_name ?? 'Paciente'),
        days,
        readings,
      };
      if (to === 'clinic') {
        const via = await sendReportToClinic(opts);
        if (via === 'whatsapp') setMessage({ kind: 'info', text: 'Confira no WhatsApp e toque em enviar para o consultório receber o PDF.' });
      } else if (to === 'email') {
        const via = await emailReportToClinic(opts);
        if (via === 'email') setMessage({ kind: 'info', text: 'Confira o e-mail com o PDF anexado e toque em enviar.' });
      } else if (to === 'save') {
        const saved = await saveReportPdf(opts);
        if (saved === 'saved') {
          buzz('success');
          setMessage({ kind: 'info', text: 'Relatório salvo no celular. Ele fica na pasta que você escolheu, normalmente Downloads.' });
        }
      } else {
        await shareReportPdf(opts);
      }
    } catch {
      buzz('error');
      setMessage({ kind: 'error', text: 'Não foi possível criar o PDF. Tente de novo.' });
    } finally {
      setReporting(false);
    }
  }

  const groups = useMemo(() => {
    const map = new Map<string, PressureReading[]>();
    for (const r of readings) {
      const key = dayLabel(new Date(r.measured_at));
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return [...map.entries()];
  }, [readings]);

  return (
    <KeyboardAwareScrollView bottomOffset={24}
      style={{ flex: 1, backgroundColor: colors.bg }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor="#fff"
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 20, paddingHorizontal: 24, paddingBottom: 88 }}>
        <Text style={{ fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Minha pressão</Text>
        <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
          Registre suas medições. O Dr. Thiago acompanha a evolução com você.
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -64, gap: 16 }}>
        {/* New reading */}
        <View style={card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label text="Nova medição" />
            <Pressable accessibilityRole="button" onPress={() => setShowTips((v) => !v)} hitSlop={8}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary }}>{showTips ? 'Fechar dicas' : 'Como medir?'}</Text>
            </Pressable>
          </View>

          {showTips && (
            <View style={{ backgroundColor: '#F7F3F2', borderRadius: 14, padding: 14, gap: 8 }}>
              {TIPS.map((t, i) => (
                <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.primary, width: 16 }}>{i + 1}</Text>
                  <Text style={{ flex: 1, fontSize: 15, lineHeight: 21, color: colors.text }}>{t}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <BigNumber
              label="Máxima"
              value={systolic}
              onChangeText={(t) => {
                const v = t.replace(/\D/g, '');
                setSystolic(v);
                if (v.length === 3 || (v.length === 2 && Number(v) >= 50 && v[0] !== '1')) diaRef.current?.focus();
              }}
              placeholder="120"
              returnKeyType="next"
              onSubmitEditing={() => diaRef.current?.focus()}
            />
            <Text style={{ fontSize: 40, fontWeight: '300', color: '#C9C1BF', marginBottom: 12 }}>/</Text>
            <BigNumber
              inputRef={diaRef}
              label="Mínima"
              value={diastolic}
              onChangeText={(t) => {
                const v = t.replace(/\D/g, '');
                setDiastolic(v);
                if (v.length === 3 || (v.length === 2 && v[0] !== '1')) pulseRef.current?.focus();
              }}
              placeholder="80"
              returnKeyType="next"
              onSubmitEditing={() => pulseRef.current?.focus()}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 16, color: colors.muted }}>mmHg</Text>
            <View style={{ flex: 1 }} />
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>♥ Batimentos</Text>
            <TextInput
              ref={pulseRef}
              value={pulse}
              onChangeText={(t) => setPulse(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={3}
              placeholder="70"
              placeholderTextColor="#A9A1A1"
              style={{ width: 80, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, textAlign: 'center', fontSize: 20, fontWeight: '700', color: colors.text }}
            />
          </View>

          {preview && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F7F3F2', borderRadius: 12, padding: 12 }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: preview.color }} />
              <Text style={{ fontSize: 16, color: colors.text }}>
                Classificação: <Text style={{ fontWeight: '800' }}>{preview.label}</Text>
              </Text>
            </View>
          )}

          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Momento da medição</Text>
          <Chips options={CONTEXTS} selected={context ? [context] : []} onToggle={(o) => setContext(context === o ? null : o)} />

          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Está sentindo algo?</Text>
          <Chips
            options={SYMPTOMS}
            selected={symptoms}
            onToggle={(o) => setSymptoms((cur) => (cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]))}
          />

          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Observação (opcional)"
            placeholderTextColor="#A9A1A1"
            maxLength={200}
            style={{ minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, fontSize: 17, color: colors.text }}
          />

          {message && <Notice {...message} />}
          <Button title="Salvar medição" onPress={save} loading={busy} />
        </View>

        {remote.cachedAt && <CachedNote at={remote.cachedAt} onRetry={load} />}

        {/* Chart */}
        {remote.status === 'loading' ? (
          <SkeletonCard lines={6} />
        ) : remote.status === 'error' ? (
          <LoadError onRetry={load} offline={remote.offline} />
        ) : (
          <View style={card}>
            <PressureChart readings={readings} />
          </View>
        )}

        {/* Legend */}
        <View style={card}>
          <Pressable accessibilityRole="button" onPress={() => setShowLegend((v) => !v)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label text="Entenda a classificação" />
            <Text style={{ fontSize: 22, color: colors.muted }}>{showLegend ? '−' : '+'}</Text>
          </Pressable>
          {showLegend && (
            <View style={{ gap: 10 }}>
              {LEGEND.map((l) => (
                <View key={l.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: l.color }} />
                  <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.text }}>{l.label}</Text>
                  <Text style={{ fontSize: 15, color: colors.muted }}>{l.range}</Text>
                </View>
              ))}
              <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>
                Baseado na Diretriz Brasileira de Hipertensão (2020). Uma medição isolada não fecha diagnóstico; quem
                avalia é o seu médico.
              </Text>
            </View>
          )}
        </View>

        {/* History */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>Histórico</Text>
          <Pressable
            onPress={askReport}
            disabled={reporting}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Enviar relatório em PDF ao médico"
            accessibilityState={{ busy: reporting }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            {reporting && <ActivityIndicator size="small" color={colors.primary} />}
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary }}>{reporting ? 'Criando PDF…' : 'Relatório em PDF'}</Text>
          </Pressable>
        </View>

        {remote.status === 'loading' ? (
          <SkeletonCard lines={4} />
        ) : remote.status === 'error' ? null : groups.length === 0 ? (
          <Text style={{ fontSize: 16, color: colors.muted }}>Suas medições aparecem aqui.</Text>
        ) : (
          groups.map(([day, items]) => (
            <View key={day} style={{ gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.5, textTransform: 'uppercase' }}>{day}</Text>
              <View style={[card, { paddingVertical: 4, gap: 0 }]}>
                {items.map((r, i) => {
                  const c = classifyPressure(r.systolic, r.diastolic);
                  return (
                    <Pressable accessibilityRole="button"
                      key={r.id}
                      onLongPress={() => confirmDelete(r)}
                      delayLongPress={400}
                      style={{ paddingVertical: 14, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: '#F0EBE9', gap: 4 }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <Text style={{ width: 52, fontSize: 15, fontWeight: '600', color: colors.muted }}>
                          {new Date(r.measured_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </Text>
                        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>
                          {r.systolic}/{r.diastolic}
                        </Text>
                        {r.pulse ? <Text style={{ fontSize: 15, color: colors.muted }}>♥ {r.pulse}</Text> : null}
                        <View style={{ flex: 1 }} />
                        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
                      </View>
                      <Text style={{ marginLeft: 64, fontSize: 14, color: colors.muted }}>
                        {c.label}
                        {r.note ? ` · ${r.note}` : ''}
                        {(r as { pending?: boolean }).pending ? ' · ⏳ aguardando internet' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
        {groups.length > 0 && (
          <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>Toque e segure uma medição para excluir.</Text>
        )}
      </View>
      <ReportSheet visible={reportSheet} canSendToClinic={canSendReportToClinic} canEmailClinic={canEmailReportToClinic} onClose={() => setReportSheet(false)} onChoose={makeReport} />
    </KeyboardAwareScrollView>
  );
}

const card = elevated(20, 20, 14);

function Label({ text }: { text: string }) {
  return <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{text}</Text>;
}

function BigNumber({
  label,
  inputRef,
  ...props
}: ComponentProps<typeof TextInput> & { label: string; inputRef?: RefObject<TextInputInstance | null> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{label}</Text>
      <TextInput
        ref={inputRef}
        {...props}
        keyboardType="number-pad"
        maxLength={3}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor="#D3CCCA"
        style={{
          minHeight: 76,
          borderRadius: 16,
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? colors.primary : colors.border,
          textAlign: 'center',
          fontSize: 40,
          fontWeight: '800',
          color: colors.text,
        }}
      />
    </View>
  );
}

function Chips({ options, selected, onToggle }: { options: string[]; selected: string[]; onToggle: (o: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = selected.includes(o);
        return (
          <Pressable
            key={o}
            onPress={() => onToggle(o)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{
              paddingHorizontal: 12,
              minHeight: 38,
              justifyContent: 'center',
              borderRadius: 999,
              borderWidth: 1.5,
              borderColor: on ? colors.primary : colors.border,
              backgroundColor: on ? '#FBE9EB' : '#fff',
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: on ? colors.primary : colors.text }}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Notice({ kind, text }: { kind: 'error' | 'info'; text: string }): ReactNode {
  const error = kind === 'error';
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        borderRadius: 12,
        padding: 12,
        backgroundColor: error ? '#FCEBEA' : '#EAF3EC',
        borderLeftWidth: 4,
        borderLeftColor: error ? colors.danger : '#2E7D4F',
      }}
    >
      <Text style={{ fontSize: 15, lineHeight: 21, color: error ? '#7A1B15' : '#1E5535', fontWeight: '500' }}>{text}</Text>
    </View>
  );
}
