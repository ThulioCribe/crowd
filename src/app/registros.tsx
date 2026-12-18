import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CachedNote, LoadError, SkeletonCard } from '../components/feedback';
import { buzz } from '../components/toast';
import { Button, colors, elevated } from '../components/ui';
import { useAuth } from '../lib/auth';
import {
  assessMeasure,
  contextLabel,
  formatMeasure,
  KIND_ORDER,
  latestByKind,
  MEASURE_KINDS,
  parseMeasure,
  type HealthMeasure,
  type MeasureKind,
  type MeasureNote,
} from '../lib/measures';
import { newId, useQueue, writeOrQueue } from '../lib/offlineQueue';
import { supabase } from '../lib/supabase';
import { must, useLoad, usePullRefresh } from '../lib/useLoad';

const DAY = 86400000;
const NO_MEASURES: never[] = [];

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - DAY);
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Hoje, ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `Ontem, ${time}`;
  return `${d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}, ${time}`;
}

export default function Registros() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const params = useLocalSearchParams<{ tipo?: string }>();
  const [kind, setKind] = useState<MeasureKind>(KIND_ORDER.includes(params.tipo as MeasureKind) ? (params.tipo as MeasureKind) : 'glicemia');
  const [value, setValue] = useState('');
  const [context, setContext] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info' | 'warn'; text: string } | null>(null);

  const remote = useLoad<HealthMeasure[]>('measures90', async () =>
    must(
      await supabase
        .from('health_measures')
        .select('*')
        .gte('measured_at', new Date(Date.now() - 90 * DAY).toISOString())
        .order('measured_at', { ascending: false }),
    ).map((m) => ({ ...m, value: Number(m.value) })),
  );
  const queue = useQueue();
  const measures = useMemo(() => {
    const pending = queue
      .filter((q) => q.kind === 'insert' && q.table === 'health_measures')
      .map((q) => (q as unknown as { row: HealthMeasure }).row);
    const deleted = new Set(queue.filter((q) => q.kind === 'delete' && q.table === 'health_measures').map((q) => (q as { rowId: string }).rowId));
    return [...pending, ...(remote.data ?? NO_MEASURES)]
      .filter((m) => !deleted.has(m.id))
      .sort((a, b) => (a.measured_at < b.measured_at ? 1 : -1));
  }, [remote.data, queue]);
  const latest = useMemo(() => latestByKind(measures), [measures]);
  const history = measures.filter((m) => m.kind === kind).slice(0, 30);
  const info = MEASURE_KINDS[kind];
  const pull = usePullRefresh(remote.reload);

  function choose(k: MeasureKind) {
    setKind(k);
    setValue('');
    setContext(null);
    setNote('');
    setMessage(null);
  }

  async function save() {
    setMessage(null);
    const parsed = parseMeasure(kind, value);
    if ('error' in parsed) return setMessage({ kind: 'error', text: parsed.error });
    if (!session) return;
    setBusy(true);
    const now = new Date().toISOString();
    const row = {
      id: newId(),
      user_id: session.user.id,
      kind,
      value: parsed.value,
      context,
      note: note.trim() || null,
      measured_at: now,
      created_at: now,
    };
    const result = await writeOrQueue({ kind: 'insert', table: 'health_measures', row });
    setBusy(false);
    if (typeof result === 'object') {
      return setMessage({ kind: 'error', text: 'Não foi possível salvar. Confira o valor e tente de novo.' });
    }
    const assessed: MeasureNote | null = assessMeasure(kind, parsed.value, context);
    buzz(assessed?.level === 'urgent' ? 'error' : 'success');
    setValue('');
    setNote('');
    if (result === 'sent') remote.reload();
    if (assessed?.level === 'urgent') Alert.alert('Atenção', assessed.text);
    setMessage(
      assessed
        ? { kind: 'warn', text: assessed.text }
        : { kind: 'info', text: result === 'queued' ? 'Salvo no celular. Vai para o servidor quando a internet voltar.' : `${info.label} salva.` },
    );
  }

  function remove(m: HealthMeasure) {
    Alert.alert('Apagar registro?', `${MEASURE_KINDS[m.kind].label}: ${formatMeasure(m.kind, m.value)} ${MEASURE_KINDS[m.kind].unit}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: async () => {
          const r = await writeOrQueue({ kind: 'delete', table: 'health_measures', rowId: m.id });
          if (r === 'sent') remote.reload();
        },
      },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAwareScrollView
        bottomOffset={24}
        refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor="#fff" colors={[colors.primary]} />}
        style={{ flex: 1, backgroundColor: colors.bg }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        <View style={{ backgroundColor: colors.hero, paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 88 }}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>‹ Voltar</Text>
          </Pressable>
          <Text style={{ marginTop: 6, fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Outros registros</Text>
          <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
            Glicemia, batimentos, sono e atividade física. Tudo fica junto para o seu médico acompanhar.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: -64, gap: 16 }}>
          {/* Choose what to record: each tile shows the latest value */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {KIND_ORDER.map((k) => {
              const on = k === kind;
              const last = latest[k];
              return (
                <Pressable
                  key={k}
                  onPress={() => choose(k)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${MEASURE_KINDS[k].label}${last ? `, último ${formatMeasure(k, last.value)} ${MEASURE_KINDS[k].unit}` : ''}`}
                  style={[
                    elevated(16, 14, 2),
                    { width: '47.5%', flexGrow: 1, borderWidth: 2, borderColor: on ? colors.primary : 'transparent', backgroundColor: on ? colors.primarySoft : '#fff' },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', color: on ? colors.primary : colors.muted, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                    {MEASURE_KINDS[k].short}
                  </Text>
                  <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }} numberOfLines={1} adjustsFontSizeToFit>
                    {last ? `${formatMeasure(k, last.value)} ${MEASURE_KINDS[k].unit}` : '–'}
                  </Text>
                  <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={1}>
                    {last ? when(last.measured_at) : 'Sem registro'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Form */}
          <View style={card}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>Registrar {info.label}</Text>
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.muted }}>{info.hint}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <TextInput
                value={value}
                onChangeText={(t) => setValue(t.replace(info.decimals ? /[^\d,.]/g : /[^\d]/g, '').slice(0, 5))}
                keyboardType={info.decimals ? 'decimal-pad' : 'number-pad'}
                placeholder={info.placeholder}
                placeholderTextColor="#D3CCCA"
                accessibilityLabel={`${info.label} em ${info.unit}`}
                style={{ flex: 1, minHeight: 68, borderRadius: 16, borderWidth: 1, borderColor: colors.border, textAlign: 'center', fontSize: 34, fontWeight: '800', color: colors.text }}
              />
              <Text style={{ fontSize: 18, color: colors.muted, minWidth: 56 }}>{info.unit}</Text>
            </View>

            {info.contexts && (
              <>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{kind === 'glicemia' ? 'Quando você mediu?' : 'Qual atividade?'}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {info.contexts.map((c) => (
                    <Chip key={c.key} text={c.label} on={context === c.key} onPress={() => setContext((cur) => (cur === c.key ? null : c.key))} />
                  ))}
                </View>
              </>
            )}

            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Observação (opcional)"
              placeholderTextColor="#A9A1A1"
              maxLength={300}
              multiline
              style={{ minHeight: 60, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingTop: 12, fontSize: 17, color: colors.text, textAlignVertical: 'top' }}
            />

            {message && <Notice {...message} />}
            <Button title={`Salvar ${info.label.toLowerCase()}`} onPress={save} loading={busy} />
          </View>

          {remote.cachedAt && <CachedNote at={remote.cachedAt} onRetry={remote.reload} />}
          {remote.status === 'error' && <LoadError onRetry={remote.reload} offline={remote.offline} />}

          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 4 }}>Histórico de {info.label.toLowerCase()}</Text>
          {remote.status === 'loading' ? (
            <SkeletonCard lines={4} />
          ) : history.length === 0 ? (
            <Text style={{ fontSize: 16, color: colors.muted }}>Seus registros aparecem aqui.</Text>
          ) : (
            <View style={[card, { paddingVertical: 4, gap: 0 }]}>
              {history.map((m, i) => {
                const ctx = contextLabel(m.kind, m.context);
                const flag = assessMeasure(m.kind, m.value, m.context);
                return (
                  <Pressable
                    key={m.id}
                    onLongPress={() => remove(m)}
                    accessibilityHint="Toque e segure para apagar"
                    style={{ paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: '#F0EBE9', flexDirection: 'row', alignItems: 'center', gap: 12 }}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.muted }}>{when(m.measured_at)}</Text>
                      {ctx || m.note ? (
                        <Text style={{ fontSize: 14, color: colors.muted }} numberOfLines={2}>
                          {[ctx, m.note].filter(Boolean).join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ fontSize: 19, fontWeight: '800', color: flag ? colors.primary : colors.text }}>
                      {formatMeasure(m.kind, m.value)} <Text style={{ fontSize: 14, fontWeight: '600', color: colors.muted }}>{MEASURE_KINDS[m.kind].unit}</Text>
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {history.length > 0 && <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>Para apagar um registro, toque nele e segure.</Text>}

          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center', paddingHorizontal: 8 }}>
            Os avisos usam valores de referência gerais e não substituem a orientação do seu médico. Em caso de emergência, ligue 192.
          </Text>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const card = elevated(20, 20, 14);

function Chip({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 12, minHeight: 40, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : '#fff' }}
    >
      <Text style={{ fontSize: 15, fontWeight: '600', color: on ? colors.primary : colors.text }}>{text}</Text>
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
