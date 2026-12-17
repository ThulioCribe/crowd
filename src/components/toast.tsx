import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './ui';

type Kind = 'success' | 'error' | 'info';
type Message = { id: number; text: string; kind: Kind };

let show: ((m: Message) => void) | null = null;
let nextId = 1;

/**
 * Short confirmation at the bottom of the screen ("Pressão salva"), with a light vibration.
 * Can be called from anywhere; it does nothing until <ToastHost /> is mounted.
 */
export function toast(text: string, kind: Kind = 'success') {
  if (Platform.OS !== 'web') {
    const type =
      kind === 'error' ? Haptics.NotificationFeedbackType.Error : kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning;
    Haptics.notificationAsync(type).catch(() => {});
  }
  AccessibilityInfo.announceForAccessibility(text);
  show?.({ id: nextId++, text, kind });
}

/** Success or error vibration alone, for screens that already show a message. */
export function buzz(kind: 'success' | 'error' = 'success') {
  if (Platform.OS !== 'web')
    Haptics.notificationAsync(kind === 'error' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** A light tap for selections (chips, days, tabs). */
export function tap() {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
}

const LOOK: Record<Kind, { bg: string; icon: string }> = {
  success: { bg: '#1F4E35', icon: '✓' },
  error: { bg: '#7A1B15', icon: '!' },
  info: { bg: '#2B2626', icon: 'i' },
};

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<Message | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    show = (m) => {
      if (timer.current) clearTimeout(timer.current);
      setMsg(m);
      anim.setValue(0);
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
      timer.current = setTimeout(() => {
        Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMsg(null));
      }, 2400);
    };
    return () => {
      show = null;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [anim]);

  if (!msg) return null;
  const look = LOOK[msg.kind];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 84, alignItems: 'center' }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          maxWidth: 480,
          backgroundColor: look.bg,
          borderRadius: 16,
          paddingVertical: 14,
          paddingHorizontal: 18,
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
        }}
      >
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>{look.icon}</Text>
        </View>
        <Text style={{ flexShrink: 1, color: '#fff', fontSize: 16, fontWeight: '700' }}>{msg.text}</Text>
      </Animated.View>
    </View>
  );
}

