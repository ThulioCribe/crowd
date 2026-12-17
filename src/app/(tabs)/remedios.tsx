import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CachedNote, LoadError, SkeletonCard } from '../../components/feedback';
import { MedForm, type MedDraft } from '../../components/MedForm';
import { Button, colors, elevated } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { syncReminders } from '../../lib/reminders';
import { newId, useQueue, writeOrQueue } from '../../lib/offlineQueue';
import { supabase, type Medication, type MedicationLog } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';
import { toast } from '../../components/toast';

const HERO = '#9E1B2D';
const GREEN = '#2E7D4F';
const DAY = 24 * 60 * 60 * 1000;

const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export default function Remedios() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Medication | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  const remote = useLoad<{ meds: Medication[]; logs: MedicationLog[] }>('meds', async () => {
    const since = localDate(new Date(Date.now() - 7 * DAY));
    const [m, l] = await Promise.all([
      supabase.from('medications').select('*').order('created_at'),
      supabase.from('medication_logs').select('*').gte('taken_on', since),
    ]);
    return { meds: must(m), logs: must(l) };
  });
  const load = remote.reload;
  const queue = useQueue();

  // Apply writes still waiting for internet on top of the server data.
  const { meds, logs } = useMemo(() => {
    let meds = remote.data?.meds ?? [];
    let logs = remote.data?.logs ?? [];
    for (const q of queue) {
      if (q.table === 'medication_logs') {
        if (q.kind === 'insert' && !logs.some((l) => l.id === q.row.id)) logs = [...logs, q.row as unknown as MedicationLog];
        if (q.kind === 'delete') logs = logs.filter((l) => l.id !== q.rowId);
      }
      if (q.table === 'medications' && q.kind === 'update') meds = meds.map((m) => (m.id === q.rowId ? { ...m, ...q.patch } : m));
    }
    return { meds, logs };
  }, [remote.data, queue]);

  useEffect(() => {
    if (remote.data) syncReminders(remote.data.meds);
  }, [remote.data]);

  const today = localDate(new Date());
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const active = meds.filter((m) => m.active);

  const doses = useMemo(() => {
    const list = active.flatMap((m) =>
      m.times.map((t) => {
        const log = logs.find((l) => l.medication_id === m.id && l.scheduled_time === t && l.taken_on === today);
        return { key: `${m.id}-${t}`, med: m, time: t, minutes: toMinutes(t), log };
      }),
    );
    return list.sort((a, b) => a.minutes - b.minutes);
  }, [active, logs, today]);

  const takenToday = doses.filter((d) => d.log).length;

  const adherence = useMemo(() => {
    let scheduled = 0;
    let taken = 0;
    for (let i = 0; i < 7; i++) {
      const day = new Date(Date.now() - i * DAY);
      const key = localDate(day);
      for (const m of active) {
        if (localDate(new Date(m.created_at)) > key) continue;
        for (const t of m.times) {
          if (i === 0 && toMinutes(t) > nowMin) continue;
          scheduled++;
          if (logs.some((l) => l.medication_id === m.id && l.scheduled_time === t && l.taken_on === key)) taken++;
        }
      }
    }
    return scheduled ? Math.round((taken / scheduled) * 100) : null;
  }, [active, logs, nowMin]);

  async function toggleDose(d: (typeof doses)[number]) {
    if (!session) return;
    setPending(d.key);
    const step = Number(d.med.pills_per_dose) || 1;
    if (d.log) {
      await writeOrQueue({ kind: 'delete', table: 'medication_logs', rowId: d.log.id });
      if (d.med.stock != null)
        await writeOrQueue({ kind: 'update', table: 'medications', rowId: d.med.id, patch: { stock: Math.round(d.med.stock + step) } });
    } else {
      const result = await writeOrQueue({
        kind: 'insert',
        table: 'medication_logs',
        row: {
          id: newId(),
          user_id: session.user.id,
          medication_id: d.med.id,
          scheduled_time: d.time,
          taken_on: today,
          taken_at: new Date().toISOString(),
        },
      });
      if (typeof result !== 'object' && d.med.stock != null)
        await writeOrQueue({ kind: 'update', table: 'medications', rowId: d.med.id, patch: { stock: Math.max(0, Math.round(d.med.stock - step)) } });
    }
    await load();
    setPending(null);
    toast(d.log ? 'Dose desmarcada' : `${d.med.name}: dose registrada`, d.log ? 'info' : 'success');
  }

  async function saveMed(draft: MedDraft): Promise<string | null> {
    if (!session) return 'Sessão expirada. Entre de novo.';
    const { error } = editing
      ? await supabase.from('medications').update(draft).eq('id', editing.id)
      : await supabase.from('medications').insert({ ...draft, user_id: session.user.id });
    if (error) return 'Não foi possível salvar. Verifique a internet e tente de novo.';
    const wasEditing = !!editing;
    setFormOpen(false);
    setEditing(null);
    await load();
    toast(wasEditing ? 'Remédio atualizado' : 'Remédio adicionado e lembretes ativados');
    return null;
  }

  async function togglePause(m: Medication) {
    await supabase.from('medications').update({ active: !m.active }).eq('id', m.id);
    load();
  }

  function remove(m: Medication) {
    Alert.alert('Excluir remédio', `Excluir ${m.name} e parar os lembretes? O histórico de doses dele também será apagado.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('medications').delete().eq('id', m.id);
          load();
        },
      },
    ]);
  }

  function openNew() {
    setEditing(null);
    setFormOpen(true);
  }

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingBottom: 100 }}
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
          <Text style={{ fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Meus remédios</Text>
          <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
            Marque cada dose ao tomar. O app avisa na hora certa.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: -64, gap: 16 }}>
          {remote.cachedAt && <CachedNote at={remote.cachedAt} onRetry={load} />}
          {remote.status === 'loading' ? (
            <>
              <SkeletonCard lines={4} />
              <SkeletonCard lines={2} />
            </>
          ) : remote.status === 'error' ? (
            <LoadError onRetry={load} offline={remote.offline} />
          ) : (
          <>
          {/* Today */}
          <View style={card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Label text="Doses de hoje" />
              {doses.length > 0 && (
                <Text style={{ fontSize: 15, fontWeight: '700', color: takenToday === doses.length ? GREEN : colors.muted }}>
                  {takenToday} de {doses.length}
                </Text>
              )}
            </View>
            {doses.length > 0 && (
              <View style={{ height: 8, borderRadius: 4, backgroundColor: '#F0EBE9', overflow: 'hidden' }}>
                <View style={{ width: `${(takenToday / doses.length) * 100}%`, height: '100%', backgroundColor: GREEN, borderRadius: 4 }} />
              </View>
            )}

            {doses.length === 0 ? (
              <>
                <Text style={{ fontSize: 17, lineHeight: 24, color: colors.muted }}>
                  Nenhum remédio cadastrado. Cadastre os remédios da sua receita para receber os lembretes.
                </Text>
                <Button title="Adicionar remédio" onPress={openNew} />
              </>
            ) : (
              <View>
                {doses.map((d, i) => {
                  const late = !d.log && d.minutes < nowMin - 30;
                  return (
                    <View
                      key={d.key}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: '#F0EBE9' }}
                    >
                      <Text style={{ width: 56, fontSize: 18, fontWeight: '800', color: late ? colors.primary : colors.text }}>{d.time}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{d.med.name}</Text>
                        <Text style={{ fontSize: 14, color: late ? colors.primary : colors.muted }}>
                          {d.log
                            ? `Tomado às ${new Date(d.log.taken_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                            : late
                              ? 'Atrasado'
                              : [d.med.dose, d.med.instructions].filter(Boolean).join(' · ') || 'Pendente'}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => toggleDose(d)}
                        disabled={pending === d.key}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: !!d.log }}
                        accessibilityLabel={`${d.med.name} às ${d.time}`}
                        style={{
                          minWidth: 84,
                          minHeight: 44,
                          paddingHorizontal: 12,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: d.log ? GREEN : '#fff',
                          borderWidth: 1.5,
                          borderColor: d.log ? GREEN : colors.primary,
                          opacity: pending === d.key ? 0.6 : 1,
                        }}
                      >
                        <Text style={{ fontSize: 16, fontWeight: '800', color: d.log ? '#fff' : colors.primary }}>{d.log ? '✓ Tomei' : 'Tomei'}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Adherence */}
          {adherence != null && (
            <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: 16 }]}>
              <Text style={{ fontSize: 36, fontWeight: '800', color: adherence >= 80 ? GREEN : adherence >= 50 ? '#C99A06' : colors.primary }}>
                {adherence}%
              </Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>Doses tomadas em 7 dias</Text>
                <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>
                  {adherence >= 80
                    ? 'Muito bem! Tomar no horário certo protege seu coração.'
                    : 'Tente não esquecer. Se tiver dificuldade, converse com seu médico.'}
                </Text>
              </View>
            </View>
          )}

          {/* List */}
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 4 }}>Minha lista</Text>
          <Pressable
            onPress={openNew}
            accessibilityRole="button"
            accessibilityLabel="Adicionar remédio"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              padding: 16,
              borderRadius: 20,
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: colors.primary,
              backgroundColor: pressed ? '#FBE9EB' : '#FFF8F8',
            })}
          >
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 32, fontWeight: '600', color: '#fff', marginTop: -3 }}>+</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 19, fontWeight: '800', color: colors.primary }}>Adicionar remédio</Text>
              <Text style={{ fontSize: 14, color: colors.muted }}>Escolha da lista ou digite o nome da receita</Text>
            </View>
          </Pressable>

          {meds.map((m) => {
            const perDay = m.times.length * (Number(m.pills_per_dose) || 1);
            const daysLeft = m.stock != null && perDay > 0 ? Math.floor(m.stock / perDay) : null;
            const low = daysLeft != null && daysLeft <= 5;
            return (
              <View key={m.id} style={[card, !m.active && { opacity: 0.6 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{m.name}</Text>
                    {m.dose ? <Text style={{ fontSize: 16, color: colors.text }}>{m.dose}</Text> : null}
                    {m.instructions ? <Text style={{ fontSize: 15, color: colors.muted }}>{m.instructions}</Text> : null}
                  </View>
                  {!m.active && (
                    <View style={{ backgroundColor: '#F0EBE9', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>PAUSADO</Text>
                    </View>
                  )}
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {m.times.map((t) => (
                    <View key={t} style={{ backgroundColor: '#F7F3F2', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>⏰ {t}</Text>
                    </View>
                  ))}
                </View>

                {daysLeft != null && (
                  <View
                    style={{
                      borderRadius: 12,
                      padding: 10,
                      backgroundColor: low ? '#FCEBEA' : '#F7F3F2',
                      borderLeftWidth: low ? 4 : 0,
                      borderLeftColor: colors.danger,
                    }}
                  >
                    <Text style={{ fontSize: 15, color: low ? '#7A1B15' : colors.muted, fontWeight: low ? '700' : '500' }}>
                      {m.stock} comprimido{m.stock === 1 ? '' : 's'} em casa · dá para {daysLeft} dia{daysLeft === 1 ? '' : 's'}
                      {low ? '. Providencie mais!' : ''}
                    </Text>
                  </View>
                )}

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <SmallButton
                    text="Editar"
                    onPress={() => {
                      setEditing(m);
                      setFormOpen(true);
                    }}
                  />
                  <SmallButton text={m.active ? 'Pausar' : 'Retomar'} onPress={() => togglePause(m)} />
                  <SmallButton text="Excluir" danger onPress={() => remove(m)} />
                </View>
              </View>
            );
          })}
          </>
          )}

          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center', paddingHorizontal: 8 }}>
            Os lembretes funcionam mesmo com o app fechado. Não interrompa nem mude um remédio sem falar com seu médico.
          </Text>
        </View>
      </ScrollView>

      {meds.length > 0 && (
        <Pressable
          onPress={openNew}
          accessibilityRole="button"
          accessibilityLabel="Adicionar remédio"
          style={({ pressed }) => ({
            position: 'absolute',
            right: 20,
            bottom: 20,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 20,
            height: 58,
            borderRadius: 29,
            backgroundColor: pressed ? '#8E1020' : colors.primary,
            shadowColor: '#3B0A12',
            shadowOpacity: 0.3,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          })}
        >
          <Text style={{ fontSize: 28, fontWeight: '600', color: '#fff', marginTop: -3 }}>+</Text>
          <Text style={{ fontSize: 17, fontWeight: '800', color: '#fff' }}>Remédio</Text>
        </Pressable>
      )}

      <MedForm
        visible={formOpen}
        initial={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSave={saveMed}
      />
    </>
  );
}

const card = elevated(20, 20, 14);

function Label({ text }: { text: string }) {
  return <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{text}</Text>;
}

function SmallButton({ text, onPress, danger }: { text: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: danger ? '#F3C5C9' : colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? '#F7F3F2' : '#fff',
      })}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: danger ? colors.danger : colors.text }}>{text}</Text>
    </Pressable>
  );
}
