import * as DocumentPicker from 'expo-document-picker';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { logAccess } from '../../lib/accessLog';
import { DOC_KIND_LABEL, openDocument } from '../../lib/clinicDocs';
import { newId } from '../../lib/offlineQueue';
import { supabase, type ClinicDocument } from '../../lib/supabase';
import { flushClinicPush } from '../../lib/push';
import { Button, colors } from '../ui';

const KINDS = Object.keys(DOC_KIND_LABEL) as ClinicDocument['kind'][];

/** Doctor sends a copy of a prescription / exam order (PDF or photo) to the patient's app. */
export function DocumentsPanel({ patientId }: { patientId: string }) {
  const [docs, setDocs] = useState<ClinicDocument[]>([]);
  const [kind, setKind] = useState<ClinicDocument['kind']>('receita');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('clinic_documents').select('*').eq('patient_id', patientId).order('created_at', { ascending: false });
    setDocs(data ?? []);
  }, [patientId]);

  useEffect(() => {
    load();
  }, [load]);

  async function pickAndSend() {
    setMsg(null);
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets?.[0]) return;
    const file = picked.assets[0];
    if (file.size && file.size > 10 * 1024 * 1024) return setMsg({ ok: false, text: 'Arquivo maior que 10 MB.' });
    const mime = file.mimeType ?? (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
    const path = `${patientId}/${newId()}.${ext}`;
    setBusy(true);
    try {
      const bytes = await (await fetch(file.uri)).arrayBuffer();
      const up = await supabase.storage.from('documents').upload(path, bytes, { contentType: mime, upsert: false });
      if (up.error) throw up.error;
      const ins = await supabase.from('clinic_documents').insert({
        patient_id: patientId,
        kind,
        title: title.trim() || `${DOC_KIND_LABEL[kind]} de ${new Date().toLocaleDateString('pt-BR')}`,
        file_path: path,
      });
      if (ins.error) {
        await supabase.storage.from('documents').remove([path]);
        throw ins.error;
      }
      logAccess(patientId, 'enviou_documento');
      flushClinicPush();
      setTitle('');
      setMsg({ ok: true, text: 'Enviado. O paciente já vê em "Meu consultório".' });
      load();
    } catch {
      setMsg({ ok: false, text: 'Não foi possível enviar. Verifique a internet e se o paciente ainda compartilha os dados.' });
    } finally {
      setBusy(false);
    }
  }

  function remove(d: ClinicDocument) {
    Alert.alert('Remover documento', `Remover "${d.title}" do app do paciente?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          await supabase.storage.from('documents').remove([d.file_path]);
          await supabase.from('clinic_documents').delete().eq('id', d.id);
          load();
        },
      },
    ]);
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {KINDS.map((k) => (
          <Pressable accessibilityRole="button"
            key={k}
            onPress={() => setKind(k)}
            style={{ paddingHorizontal: 12, minHeight: 38, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: kind === k ? colors.primary : colors.border, backgroundColor: kind === k ? '#FBE9EB' : '#fff' }}
          >
            <Text style={{ fontSize: 14, fontWeight: '700', color: kind === k ? colors.primary : colors.text }}>{DOC_KIND_LABEL[k]}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Título (opcional), ex.: Receita Losartana"
        placeholderTextColor="#A9A1A1"
        maxLength={160}
        style={{ minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, fontSize: 16, color: colors.text }}
      />
      <Button title="Escolher arquivo e enviar" onPress={pickAndSend} loading={busy} />
      {msg && <Text style={{ fontSize: 15, fontWeight: '600', color: msg.ok ? '#1E5535' : colors.danger }}>{msg.text}</Text>}
      <Text style={{ fontSize: 12, lineHeight: 17, color: colors.muted }}>
        Envie a cópia em PDF da receita já emitida e assinada no seu sistema de prescrição. O app guarda e mostra o arquivo; ele não assina digitalmente.
      </Text>
      {docs.map((d) => (
        <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{d.title}</Text>
            <Text style={{ fontSize: 13, color: colors.muted }}>
              {DOC_KIND_LABEL[d.kind]} · {new Date(d.created_at).toLocaleDateString('pt-BR')}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => { logAccess(patientId, 'abriu_documento'); openDocument(d); }} hitSlop={8}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.primary }}>Abrir</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => remove(d)} hitSlop={8}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.danger }}>Remover</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
