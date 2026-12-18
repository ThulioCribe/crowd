import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CachedNote, LoadError, SkeletonCard } from '../components/feedback';
import { Button, colors, elevated } from '../components/ui';
import { useAuth } from '../lib/auth';
import { clinic } from '../lib/clinic';
import { activeNotices, DOC_KIND_LABEL, openDocument, REQUEST_KIND_LABEL, REQUEST_STATUS } from '../lib/clinicDocs';
import { flushClinicPush } from '../lib/push';
import { supabase, type CarePlan, type ClinicDocument, type ClinicNotice, type PatientRequest } from '../lib/supabase';
import { must, useLoad, usePullRefresh } from '../lib/useLoad';
import { buzz } from '../components/toast';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const HERO = '#9E1B2D';

type Data = { notices: ClinicNotice[]; plan: CarePlan | null; docs: ClinicDocument[]; requests: PatientRequest[] };

export default function Consultorio() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [kind, setKind] = useState<PatientRequest['kind'] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  const remote = useLoad<Data>('clinic', async () => {
    const uid = session!.user.id;
    const [n, p, d, r] = await Promise.all([
      supabase.from('clinic_notices').select('*').order('created_at', { ascending: false }).limit(20),
      supabase.from('care_plans').select('*').eq('patient_id', uid).maybeSingle(),
      supabase.from('clinic_documents').select('*').eq('patient_id', uid).order('created_at', { ascending: false }),
      supabase.from('patient_requests').select('*').eq('patient_id', uid).order('created_at', { ascending: false }).limit(20),
    ]);
    if (p.error) throw p.error;
    return { notices: activeNotices(must(n)), plan: p.data, docs: must(d), requests: must(r) };
  });
  const data = remote.data;

  async function sendRequest() {
    setMessage(null);
    if (!kind) return setMessage({ kind: 'error', text: 'Escolha o que você precisa.' });
    if (!session) return;
    setBusy(true);
    const { data: prof } = await supabase.from('profiles').select('full_name, phone').eq('id', session.user.id).maybeSingle();
    const { error } = await supabase.from('patient_requests').insert({
      patient_id: session.user.id,
      patient_name: prof?.full_name ?? session.user.user_metadata?.full_name ?? session.user.email,
      patient_phone: prof?.phone ?? null,
      kind,
      message: text.trim() || null,
    });
    setBusy(false);
    if (error) return setMessage({ kind: 'error', text: 'Não foi possível enviar. Verifique a internet e tente de novo.' });
    flushClinicPush(); // the clinic team is notified of the new request
    buzz();
    setKind(null);
    setText('');
    setMessage({ kind: 'info', text: 'Pedido enviado ao consultório. A resposta aparece aqui embaixo.' });
    remote.reload();
  }

  const pull = usePullRefresh(remote.reload);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <KeyboardAwareScrollView bottomOffset={24} refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor="#fff" colors={[colors.primary]} />} style={{ flex: 1, backgroundColor: colors.bg }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 84 }}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>‹ Voltar</Text>
        </Pressable>
        <Text style={{ marginTop: 6, fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Meu consultório</Text>
        <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
          Recados, seu plano de cuidado, receitas e pedidos ao consultório do {clinic.doctorName}.
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -60, gap: 16 }}>
        {remote.cachedAt && <CachedNote at={remote.cachedAt} onRetry={remote.reload} />}
        {remote.status === 'loading' ? (
          <>
            <SkeletonCard lines={3} />
            <SkeletonCard lines={4} />
          </>
        ) : remote.status === 'error' || !data ? (
          <LoadError onRetry={remote.reload} offline={remote.offline} />
        ) : (
          <>
            {/* Notices */}
            {data.notices.map((n) => (
              <View key={n.id} style={[card, { borderLeftWidth: 5, borderLeftColor: colors.primary }]}>
                <Label text="Recado do consultório" />
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{n.title}</Text>
                <Text style={{ fontSize: 16, lineHeight: 23, color: colors.text }}>{n.body}</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>{new Date(n.created_at).toLocaleDateString('pt-BR')}</Text>
              </View>
            ))}

            {/* Care plan */}
            <View style={card}>
              <Label text="Meu plano de cuidado" />
              {data.plan ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {data.plan.target_systolic && data.plan.target_diastolic ? (
                      <Target value={`${data.plan.target_systolic}/${data.plan.target_diastolic}`} label="Meta de pressão (abaixo de)" />
                    ) : null}
                    {data.plan.target_weight_kg ? (
                      <Target value={`${Number(data.plan.target_weight_kg).toFixed(1).replace('.', ',')} kg`} label="Meta de peso" />
                    ) : null}
                  </View>
                  {data.plan.measure_freq ? (
                    <Text style={{ fontSize: 16, color: colors.text }}>
                      <Text style={{ fontWeight: '800' }}>Medir a pressão: </Text>
                      {data.plan.measure_freq}
                    </Text>
                  ) : null}
                  {data.plan.instructions ? <Text style={{ fontSize: 16, lineHeight: 24, color: colors.text }}>{data.plan.instructions}</Text> : null}
                  <Text style={{ fontSize: 13, color: colors.muted }}>
                    Definido por {clinic.doctorName} em {new Date(data.plan.updated_at).toLocaleDateString('pt-BR')}.
                  </Text>
                </>
              ) : (
                <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>
                  O seu médico ainda não definiu um plano para você. Ele aparece aqui depois da consulta.
                </Text>
              )}
            </View>

            {/* Documents */}
            <View style={card}>
              <Label text="Receitas e pedidos de exame" />
              {data.docs.length === 0 ? (
                <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>Os documentos que o consultório enviar aparecem aqui.</Text>
              ) : (
                data.docs.map((d) => (
                  <Pressable
                    key={d.id}
                    onPress={async () => {
                      const err = await openDocument(d);
                      if (err) setMessage({ kind: 'error', text: err });
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: pressed ? '#F1ECEA' : '#F7F3F2' })}
                  >
                    <View style={{ width: 42, height: 42, borderRadius: 10, backgroundColor: '#FBE9EB', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 12, fontWeight: '900', color: colors.primary }}>PDF</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{d.title}</Text>
                      <Text style={{ fontSize: 14, color: colors.muted }}>
                        {DOC_KIND_LABEL[d.kind]} · {new Date(d.created_at).toLocaleDateString('pt-BR')}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary }}>Abrir</Text>
                  </Pressable>
                ))
              )}
            </View>

            {/* Requests */}
            <View style={card}>
              <Label text="Pedir ao consultório" />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(Object.keys(REQUEST_KIND_LABEL) as PatientRequest['kind'][]).map((k) => (
                  <Pressable accessibilityRole="button"
                    key={k}
                    onPress={() => setKind(k)}
                    style={{ paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: kind === k ? colors.primary : colors.border, backgroundColor: kind === k ? colors.primary : '#fff' }}
                  >
                    <Text style={{ fontSize: 15, fontWeight: '700', color: kind === k ? '#fff' : colors.text }}>{REQUEST_KIND_LABEL[k]}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Detalhes (opcional): qual remédio, melhor horário…"
                placeholderTextColor="#A9A1A1"
                multiline
                maxLength={1000}
                style={{ minHeight: 80, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingTop: 12, fontSize: 17, color: colors.text, textAlignVertical: 'top' }}
              />
              {message && (
                <View style={{ borderRadius: 12, padding: 12, backgroundColor: message.kind === 'error' ? '#FCEBEA' : '#EAF3EC' }}>
                  <Text style={{ fontSize: 15, color: message.kind === 'error' ? '#7A1B15' : '#1E5535', fontWeight: '600' }}>{message.text}</Text>
                </View>
              )}
              <Button title="Enviar pedido" onPress={sendRequest} loading={busy} />
              <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted }}>
                Não use para urgências. Em caso de dor no peito, falta de ar ou desmaio, ligue 192.
              </Text>
            </View>

            {data.requests.length > 0 && (
              <View style={card}>
                <Label text="Meus pedidos" />
                {data.requests.map((r) => {
                  const st = REQUEST_STATUS[r.status];
                  return (
                    <View key={r.id} style={{ gap: 4, paddingVertical: 6 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{REQUEST_KIND_LABEL[r.kind]}</Text>
                        <View style={{ backgroundColor: st.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: st.color }}>{st.label}</Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 13, color: colors.muted }}>{new Date(r.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Text>
                      {r.message ? <Text style={{ fontSize: 15, color: colors.text }}>{r.message}</Text> : null}
                      {r.reply ? (
                        <View style={{ backgroundColor: '#F7F3F2', borderRadius: 12, padding: 10 }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>RESPOSTA DO CONSULTÓRIO</Text>
                          <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{r.reply}</Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </View>
    </KeyboardAwareScrollView>
    </View>
  );
}

const card = elevated(20, 20, 12);

function Label({ text }: { text: string }) {
  return <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{text}</Text>;
}

function Target({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#F7F3F2', borderRadius: 14, padding: 12, gap: 2 }}>
      <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>{value}</Text>
      <Text style={{ fontSize: 13, color: colors.muted }}>{label}</Text>
    </View>
  );
}
