import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

export const colors = {
  primary: '#C62839',
  primaryDark: '#8E1020',
  bg: '#F7F5F4',
  card: '#FFFFFF',
  text: '#1D1A1A',
  muted: '#5E5757',
  border: '#E4DEDC',
  danger: '#B3261E',
  /** Deep red of the screen headers. */
  hero: '#9E1B2D',
  /** Pale red for pressed states and soft buttons. */
  primarySoft: '#FBE9EB',
  primaryPressed: '#F3C5C9',
  success: '#2E7D4F',
  successBg: '#EAF3EC',
  warning: '#8A5300',
  warningBg: '#FFF4E5',
  info: '#1F5FA8',
  infoBg: '#EAF1FB',
  dangerBg: '#FCEBEA',
  subtle: '#F7F3F2',
};

/** The soft shadow used by every card in the app. */
export const shadow = {
  shadowColor: '#3B0A12',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;

/** A white card with the app's shadow. One place to change how every card looks. */
export function elevated(radius = 20, padding = 20, gap?: number) {
  return { backgroundColor: '#fff', borderRadius: radius, padding, ...(gap !== undefined ? { gap } : {}), ...shadow } as const;
}

export function Screen({ children }: { children: ReactNode }) {
  return <View style={styles.screen}>{children}</View>;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
}) {
  const bg =
    variant === 'primary' ? colors.primary : variant === 'danger' ? colors.danger : 'transparent';
  const fg = variant === 'secondary' ? colors.primary : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: pressed || disabled ? 0.7 : 1 },
        variant === 'secondary' && { borderWidth: 1.5, borderColor: colors.primary },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor="#A9A1A1" style={styles.input} {...props} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 16 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 18,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  button: {
    minHeight: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonText: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: 16, color: colors.muted, fontWeight: '600' },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 20,
    color: colors.text,
  },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  h2: { fontSize: 21, fontWeight: '700', color: colors.text },
  body: { fontSize: 18, color: colors.text, lineHeight: 26 },
  muted: { fontSize: 16, color: colors.muted, lineHeight: 22 },
});
