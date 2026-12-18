import { router } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Image,
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Polyline, Rect } from 'react-native-svg';
import { Button, colors, elevated } from '../components/ui';
import { clinic } from '../lib/clinic';
import { TERMS_VERSION } from '../lib/legal';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

type TextInputHandle = ComponentRef<typeof TextInput>;

const HERO = '#9E1B2D';

function translateError(message: string) {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar. Veja sua caixa de entrada.';
  if (m.includes('already registered')) return 'Este e-mail já tem cadastro. Use "Entrar".';
  if (m.includes('rate limit') || m.includes('too many')) return 'Muitas tentativas. Aguarde alguns minutos.';
  if (m.includes('network') || m.includes('fetch')) return 'Sem conexão com a internet. Tente de novo.';
  return message;
}

export default function Login() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'entrar' | 'cadastrar'>('entrar');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const emailRef = useRef<TextInputHandle>(null);
  const passwordRef = useRef<TextInputHandle>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  async function submit() {
    Keyboard.dismiss();
    setMessage(null);
    if (mode === 'cadastrar' && !acceptTerms) {
      setMessage({ kind: 'error', text: 'Para criar a conta, aceite os termos de uso e a política de privacidade.' });
      return;
    }
    if (mode === 'cadastrar' && name.trim().length < 3) {
      setMessage({ kind: 'error', text: 'Informe seu nome completo.' });
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setMessage({ kind: 'error', text: 'Informe um e-mail válido.' });
      return;
    }
    if (password.length < 6) {
      setMessage({ kind: 'error', text: 'A senha precisa ter pelo menos 6 caracteres.' });
      return;
    }
    setBusy(true);
    try {
      if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        router.replace('/');
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim(), terms_version: TERMS_VERSION } },
        });
        if (error) throw error;
        if (data.session) router.replace('/');
        else {
          setMode('entrar');
          setMessage({
            kind: 'info',
            text: `Enviamos um link de confirmação para ${email.trim()}. Confirme e depois entre.`,
          });
        }
      }
    } catch (e) {
      setMessage({ kind: 'error', text: translateError(e instanceof Error ? e.message : String(e)) });
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: 'entrar' | 'cadastrar') {
    setMode(next);
    setMessage(null);
  }

  const initials = clinic.doctorName
    .replace(/^Dra?\.\s*/, '')
    .split(' ')
    .filter((w) => w.length > 2)
    .map((w) => w[0])
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .join('');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }}>
        {/* Hero */}
        <View style={{ backgroundColor: HERO, paddingTop: insets.top + 36, paddingBottom: 84, paddingHorizontal: 24, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <LogoMark />
            <Text style={{ fontSize: 34, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Ritmo</Text>
          </View>
          <Text style={{ marginTop: 14, fontSize: 19, lineHeight: 26, color: 'rgba(255,255,255,0.92)', fontWeight: '500' }}>
            Seu acompanhamento cardiológico,{'\n'}entre uma consulta e outra.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: -60, gap: 16 }}>
          {/* Doctor */}
          <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }]}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#FBE9EB', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.primary }}>{initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted, letterSpacing: 0.6 }}>SEU MÉDICO</Text>
              <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{clinic.doctorName}</Text>
              <Text style={{ fontSize: 15, color: colors.primary, fontWeight: '600' }}>{clinic.specialty}</Text>
              <Text style={{ fontSize: 14, color: colors.muted }}>
                {clinic.crm} · RQE {clinic.rqe}
              </Text>
            </View>
          </View>

          {/* Form */}
          <View style={[card, { gap: 16 }]}>
            <View style={{ flexDirection: 'row', backgroundColor: '#F1ECEA', borderRadius: 14, padding: 4 }}>
              {(['entrar', 'cadastrar'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => switchMode(m)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === m }}
                  style={{
                    flex: 1,
                    minHeight: 46,
                    borderRadius: 11,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: mode === m ? '#fff' : 'transparent',
                    shadowColor: '#000',
                    shadowOpacity: mode === m ? 0.08 : 0,
                    shadowRadius: 4,
                    shadowOffset: { width: 0, height: 1 },
                    elevation: mode === m ? 2 : 0,
                  }}
                >
                  <Text style={{ fontSize: 16, fontWeight: '700', color: mode === m ? colors.text : colors.muted }}>
                    {m === 'entrar' ? 'Entrar' : 'Primeiro acesso'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {!isSupabaseConfigured && (
              <Notice kind="error" text="O servidor ainda não foi configurado. Veja o README." />
            )}

            {mode === 'cadastrar' && (
              <Input
                label="Nome completo"
                value={name}
                onChangeText={setName}
                autoComplete="name"
                textContentType="name"
                autoCapitalize="words"
                placeholder="Como está na sua identidade"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => emailRef.current?.focus()}
              />
            )}
            <Input
              label="E-mail"
              inputRef={emailRef}
              value={email}
              onChangeText={(t) => setEmail(t.replace(/\s/g, ''))}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
              autoComplete="email"
              textContentType="emailAddress"
              keyboardType="email-address"
              placeholder="voce@email.com"
            />
            <Input
              label="Senha"
              inputRef={passwordRef}
              value={password}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
              textContentType={mode === 'entrar' ? 'password' : 'newPassword'}
              placeholder={mode === 'entrar' ? 'Sua senha' : 'Mínimo de 6 caracteres'}
              onSubmitEditing={submit}
              returnKeyType="go"
              trailing={
                <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={showPassword ? 'Ocultar a senha' : 'Mostrar a senha'}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary }}>{showPassword ? 'Ocultar' : 'Mostrar'}</Text>
                </Pressable>
              }
            />

            {mode === 'cadastrar' && (
              <Pressable
                onPress={() => setAcceptTerms((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptTerms }}
                style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}
              >
                <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, marginTop: 1, borderColor: acceptTerms ? colors.primary : '#C9C1BF', backgroundColor: acceptTerms ? colors.primary : '#fff', alignItems: 'center', justifyContent: 'center' }}>
                  {acceptTerms && <Text style={{ color: '#fff', fontWeight: '900', fontSize: 14 }}>✓</Text>}
                </View>
                <Text style={{ flex: 1, fontSize: 15, lineHeight: 21, color: colors.text }}>
                  Li e aceito os{' '}
                  <Text onPress={() => router.push('/termos')} style={{ color: colors.primary, fontWeight: '700', textDecorationLine: 'underline' }}>
                    termos de uso e a política de privacidade
                  </Text>
                  , inclusive o uso dos meus dados de saúde para o meu acompanhamento.
                </Text>
              </Pressable>
            )}

            {message && <Notice kind={message.kind} text={message.text} />}

            <Button title={mode === 'entrar' ? 'Entrar' : 'Criar minha conta'} onPress={submit} loading={busy} />

            {mode === 'entrar' && (
              <Pressable
                onPress={() => router.push('/recuperar-senha')}
                accessibilityRole="link"
                hitSlop={8}
                style={{ alignSelf: 'center', paddingVertical: 4 }}
              >
                <Text style={{ fontSize: 16, fontWeight: '600', color: colors.primary }}>Esqueci minha senha</Text>
              </Pressable>
            )}

          </View>

          {/* Trust */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 }}>
            <LockIcon />
            <Text style={{ fontSize: 14, color: colors.muted }}>Dados protegidos e de acesso exclusivo seu</Text>
          </View>
          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center', paddingHorizontal: 8 }}>
            O Ritmo não substitui a consulta médica. Em emergência, ligue 192 (SAMU).
          </Text>
          {/* Developer credit: CRIB.co (the app developer) */}
          <View
            accessible
            accessibilityLabel="Criado por CRIB.co"
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: 0.6, marginTop: 4 }}
          >
            <Image
              source={require('../../assets/cribco-logo-white.png')}
              style={{ width: 30, height: 30, tintColor: colors.muted }}
              resizeMode="contain"
            />
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, letterSpacing: 0.4 }}>Criado por CRIB.co</Text>
          </View>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const card = elevated(20, 20);

function Input({ label, trailing, inputRef, ...props }: TextInputProps & { label: string; trailing?: ReactNode; inputRef?: Ref<TextInputHandle> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? colors.primary : colors.border,
          borderRadius: 14,
          backgroundColor: '#fff',
          paddingHorizontal: focused ? 13 : 14,
          minHeight: 56,
        }}
      >
        <TextInput
          {...props}
          ref={inputRef}
          accessibilityLabel={props.accessibilityLabel ?? label}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          placeholderTextColor="#A9A1A1"
          style={{ flex: 1, minWidth: 0, fontSize: 18, color: colors.text, paddingVertical: 12, marginRight: 8 }}
        />
        {trailing}
      </View>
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

function LogoMark() {
  return (
    <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={34} height={34} viewBox="0 0 100 100">
        <Path
          d="M50 86 C22 66 8 50 8 33 C8 20 18 10 30 10 C39 10 46 15 50 22 C54 15 61 10 70 10 C82 10 92 20 92 33 C92 50 78 66 50 86 Z"
          fill={colors.primary}
        />
        <Polyline points="14,46 34,46 40,36 47,60 55,26 62,52 67,46 86,46" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}


function LockIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round">
      <Rect x={4} y={10} width={16} height={11} rx={2.5} />
      <Path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </Svg>
  );
}
