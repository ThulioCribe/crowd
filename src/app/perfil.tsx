import { router } from 'expo-router';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, colors } from '../components/ui';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { buzz } from '../components/toast';

type Profile = {
  full_name: string;
  phone: string;
  cep: string;
  street: string;
  street_number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
};

const EMPTY: Profile = {
  full_name: '',
  phone: '',
  cep: '',
  street: '',
  street_number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
};

const digits = (s: string) => s.replace(/\D/g, '');

function formatPhone(value: string) {
  const d = digits(value).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function formatCep(value: string) {
  const d = digits(value).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export default function Perfil() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [form, setForm] = useState<Profile>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  const set = (key: keyof Profile) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (!session) return;
    supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        const p = { ...EMPTY };
        for (const k of Object.keys(EMPTY) as (keyof Profile)[]) p[k] = (data?.[k] as string | null) ?? '';
        if (!p.full_name) p.full_name = String(session.user.user_metadata?.full_name ?? '');
        p.phone = formatPhone(p.phone);
        p.cep = formatCep(p.cep);
        setForm(p);
        setLoading(false);
      });
  }, [session]);

  async function lookupCep(value: string) {
    const d = digits(value);
    if (d.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${d}/json/`);
      const data = await res.json();
      if (data.erro) {
        setMessage({ kind: 'error', text: 'CEP não encontrado. Confira os números ou preencha o endereço.' });
      } else {
        setMessage(null);
        setForm((f) => ({
          ...f,
          street: data.logradouro || f.street,
          district: data.bairro || f.district,
          city: data.localidade || f.city,
          state: data.uf || f.state,
        }));
      }
    } catch {
      // Offline or service down: the patient can still type the address.
    } finally {
      setCepLoading(false);
    }
  }

  async function save() {
    setMessage(null);
    if (form.full_name.trim().length < 3) {
      setMessage({ kind: 'error', text: 'Informe seu nome completo.' });
      return;
    }
    const phone = digits(form.phone);
    if (phone && (phone.length < 10 || phone.length > 11)) {
      setMessage({ kind: 'error', text: 'Telefone incompleto. Use o DDD, por exemplo (37) 99999-9999.' });
      return;
    }
    const cep = digits(form.cep);
    if (cep && cep.length !== 8) {
      setMessage({ kind: 'error', text: 'O CEP tem 8 números.' });
      return;
    }
    const state = form.state.trim().toUpperCase();
    if (state && !/^[A-Z]{2}$/.test(state)) {
      setMessage({ kind: 'error', text: 'Use a sigla do estado, por exemplo MG.' });
      return;
    }
    if (!session) return;
    setBusy(true);
    const clean = (s: string) => s.trim() || null;
    const { error } = await supabase.from('profiles').upsert({
      id: session.user.id,
      full_name: form.full_name.trim(),
      phone: phone || null,
      cep: cep || null,
      street: clean(form.street),
      street_number: clean(form.street_number),
      complement: clean(form.complement),
      district: clean(form.district),
      city: clean(form.city),
      state: state || null,
      updated_at: new Date().toISOString(),
    });
    if (!error && form.full_name.trim() !== session.user.user_metadata?.full_name) {
      await supabase.auth.updateUser({ data: { full_name: form.full_name.trim() } });
    }
    setBusy(false);
    if (error) {
      setMessage({ kind: 'error', text: 'Não foi possível salvar. Verifique a internet e tente de novo.' });
      return;
    }
    buzz();
    setMessage({ kind: 'info', text: 'Dados salvos.' });
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32, gap: 18 }}
      >
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.primary }}>‹ Voltar</Text>
        </Pressable>

        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text }}>Meus dados</Text>
          <Text style={{ fontSize: 17, lineHeight: 24, color: colors.muted }}>
            Mantenha seu telefone e endereço atualizados para o consultório falar com você quando precisar.
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            <Section title="Contato">
              <Input label="Nome completo" value={form.full_name} onChangeText={set('full_name')} autoCapitalize="words" autoComplete="name" />
              <Input label="E-mail" value={session?.user.email ?? ''} editable={false} hint="O e-mail é usado para entrar no app." />
              <Input
                label="Telefone (celular ou fixo)"
                value={form.phone}
                onChangeText={(t) => set('phone')(formatPhone(t))}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                placeholder="(37) 99999-9999"
              />
            </Section>

            <Section title="Endereço">
              <Input
                label="CEP"
                value={form.cep}
                onChangeText={(t) => {
                  const v = formatCep(t);
                  set('cep')(v);
                  lookupCep(v);
                }}
                keyboardType="number-pad"
                autoComplete="postal-code"
                textContentType="postalCode"
                placeholder="00000-000"
                hint={cepLoading ? 'Buscando endereço…' : 'Digite o CEP e o endereço é preenchido sozinho.'}
              />
              <Input label="Rua" value={form.street} onChangeText={set('street')} autoComplete="street-address" />
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Input label="Número" value={form.street_number} onChangeText={set('street_number')} keyboardType="numbers-and-punctuation" />
                </View>
                <View style={{ flex: 2 }}>
                  <Input label="Complemento" value={form.complement} onChangeText={set('complement')} placeholder="Apto, casa…" />
                </View>
              </View>
              <Input label="Bairro" value={form.district} onChangeText={set('district')} />
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 3 }}>
                  <Input label="Cidade" value={form.city} onChangeText={set('city')} />
                </View>
                <View style={{ flex: 1 }}>
                  <Input
                    label="UF"
                    value={form.state}
                    onChangeText={(t) => set('state')(t.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2))}
                    autoCapitalize="characters"
                    maxLength={2}
                    placeholder="MG"
                  />
                </View>
              </View>
            </Section>

            {message && <Notice {...message} />}
            <Button title="Salvar dados" onPress={save} loading={busy} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 20,
        gap: 14,
        shadowColor: '#3B0A12',
        shadowOpacity: 0.08,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
        elevation: 3,
      }}
    >
      <Text style={{ fontSize: 14, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{title}</Text>
      {children}
    </View>
  );
}

function Input({ label, hint, editable = true, ...props }: ComponentProps<typeof TextInput> & { label: string; hint?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{label}</Text>
      <TextInput
        {...props}
        editable={editable}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor="#A9A1A1"
        style={{
          minHeight: 54,
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? colors.primary : colors.border,
          borderRadius: 14,
          backgroundColor: editable ? '#fff' : '#F4F0EF',
          paddingHorizontal: focused ? 13 : 14,
          fontSize: 18,
          color: editable ? colors.text : colors.muted,
        }}
      />
      {hint ? <Text style={{ fontSize: 14, color: colors.muted }}>{hint}</Text> : null}
    </View>
  );
}

function Notice({ kind, text }: { kind: 'error' | 'info'; text: string }) {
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
