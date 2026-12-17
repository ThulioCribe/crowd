import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Path, Polyline } from 'react-native-svg';
import { useAuth } from '../lib/auth';
import { TERMS_DOCUMENT, TERMS_VERSION } from '../lib/legal';
import { isStaff, useProfileAccess } from '../lib/role';
import { supabase } from '../lib/supabase';

const HERO = '#9E1B2D';
const MIN_SPLASH_MS = 1400;

// In-app opening screen: shown while the session loads, with a short heartbeat.
export default function Index() {
  const { session, loading } = useAuth();
  const { role } = useProfileAccess();
  // Where to go after the checks: terms accepted? staff verified with two steps?
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!session || !role) return;
    let cancelled = false;
    (async () => {
      let accepted = true;
      try {
        const { data, error } = await supabase
          .from('consents')
          .select('id')
          .eq('user_id', session.user.id)
          .eq('document', TERMS_DOCUMENT)
          .eq('version', TERMS_VERSION)
          .limit(1);
        if (!error && (data ?? []).length === 0) {
          // Accepted at sign-up (stored with the account): record it now.
          if (session.user.user_metadata?.terms_version === TERMS_VERSION) {
            await supabase.from('consents').insert({ user_id: session.user.id, document: TERMS_DOCUMENT, version: TERMS_VERSION });
          } else accepted = false;
        }
      } catch {
        // Offline: let the patient in; the check runs again next time.
      }
      let next = accepted ? (isStaff(role) ? '/medico' : '/inicio') : '/termos?aceite=1';
      if (accepted && isStaff(role)) {
        const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (data?.currentLevel !== 'aal2') next = '/verificacao';
      }
      if (!cancelled) setTarget(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [session, role]);
  const [minTimePassed, setMinTimePassed] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const beat = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.12, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 140, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1.08, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.delay(300),
      ]),
    );
    beat.start();
    const t = setTimeout(() => setMinTimePassed(true), MIN_SPLASH_MS);
    return () => {
      beat.stop();
      clearTimeout(t);
    };
  }, [scale]);

  if (!loading && minTimePassed) {
    if (!session) return <Redirect href="/login" />;
    if (target) return <Redirect href={target as '/inicio'} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: HERO, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
      <Animated.View
        style={{
          width: 112,
          height: 112,
          borderRadius: 30,
          backgroundColor: '#fff',
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale }],
        }}
      >
        <Svg width={80} height={80} viewBox="0 0 100 100">
          <Path
            d="M50 86 C22 66 8 50 8 33 C8 20 18 10 30 10 C39 10 46 15 50 22 C54 15 61 10 70 10 C82 10 92 20 92 33 C92 50 78 66 50 86 Z"
            fill="#C62839"
          />
          <Polyline points="14,46 34,46 40,36 47,60 55,26 62,52 67,46 86,46" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Animated.View>
      <Text style={{ fontSize: 36, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Ritmo</Text>
    </View>
  );
}
