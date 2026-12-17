import { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnline } from '../lib/net';
import { useQueue } from '../lib/offlineQueue';
import { colors } from './ui';

/** Grey block that gently pulses while content loads. */
export function Skeleton({ width = '100%', height = 16, radius = 8, style }: { width?: number | `${number}%`; height?: number; radius?: number; style?: ViewStyle }) {
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: '#EAE4E2', opacity }, style]} />;
}

/** Card-shaped placeholder with a title line and a few text lines. */
export function SkeletonCard({ lines = 3, big = false }: { lines?: number; big?: boolean }) {
  return (
    <View
      accessibilityLabel="Carregando"
      style={{ backgroundColor: '#fff', borderRadius: 20, padding: 20, gap: 12, shadowColor: '#3B0A12', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 }}
    >
      <Skeleton width="40%" height={12} />
      {big && <Skeleton width="65%" height={44} radius={10} />}
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} width={i === lines - 1 ? '70%' : '100%'} height={14} />
      ))}
    </View>
  );
}

/** Shown when a screen could not load and has nothing saved to fall back on. */
export function LoadError({ onRetry, offline }: { onRetry: () => void; offline?: boolean }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 20, padding: 20, gap: 10, borderWidth: 1.5, borderColor: '#F3C5C9' }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{offline ? 'Sem conexão com a internet' : 'Não foi possível carregar'}</Text>
      <Text style={{ fontSize: 16, lineHeight: 23, color: colors.muted }}>
        {offline
          ? 'Seus dados não foram perdidos. Confira o Wi-Fi ou os dados móveis e tente de novo.'
          : 'Algo deu errado ao buscar seus dados. Seus registros continuam guardados. Tente de novo em instantes.'}
      </Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        style={({ pressed }) => ({ minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#8E1020' : colors.primary })}
      >
        <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>Tentar de novo</Text>
      </Pressable>
    </View>
  );
}

/** Small line telling the patient the screen shows saved (possibly old) data. */
export function CachedNote({ at, onRetry }: { at: number; onRetry: () => void }) {
  const when = new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF4E0', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 }}>
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: '#6B4100', fontWeight: '600' }}>Sem conexão. Mostrando dados salvos em {when}.</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: '#6B4100' }}>Atualizar</Text>
      </Pressable>
    </View>
  );
}

/** Floating pill shown app-wide while offline or while writes are waiting to be sent. */
export function ConnectionBanner() {
  const online = useOnline();
  const queue = useQueue();
  const insets = useSafeAreaInsets();
  if (online && queue.length === 0) return null;
  const text = !online
    ? queue.length
      ? `Sem internet · ${queue.length} ${queue.length === 1 ? 'registro será enviado' : 'registros serão enviados'} quando voltar`
      : 'Sem internet · seus registros ficam salvos no celular'
    : `Enviando ${queue.length} ${queue.length === 1 ? 'registro' : 'registros'}…`;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 78, alignItems: 'center' }}
    >
      <View style={{ backgroundColor: online ? '#1E5535' : '#2A2324', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5 }}>
        <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700', textAlign: 'center' }}>{text}</Text>
      </View>
    </View>
  );
}
