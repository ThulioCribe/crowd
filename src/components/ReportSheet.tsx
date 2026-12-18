import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './ui';

export type ReportDestination = 'clinic' | 'email' | 'save' | 'share';

/**
 * Bottom panel for the pressure report: the period and where it goes
 * (clinic WhatsApp, clinic e-mail, saved on the phone, or any other app).
 */
export function ReportSheet({
  visible,
  canSendToClinic,
  canEmailClinic,
  onClose,
  onChoose,
}: {
  visible: boolean;
  canSendToClinic: boolean;
  canEmailClinic: boolean;
  onClose: () => void;
  onChoose: (days: number, to: ReportDestination) => void;
}) {
  const insets = useSafeAreaInsets();
  const [days, setDays] = useState(30);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable accessibilityLabel="Fechar" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} />
      <View
        style={{
          backgroundColor: colors.bg,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: insets.bottom + 16,
          gap: 16,
        }}
      >
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>Relatório para o médico</Text>
          <Text style={{ fontSize: 15, lineHeight: 21, color: colors.muted }}>PDF com médias, gráfico, remédios e todas as medições.</Text>
        </View>

        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Período</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[30, 90].map((d) => (
              <Pressable
                key={d}
                accessibilityRole="radio"
                accessibilityState={{ selected: days === d }}
                onPress={() => setDays(d)}
                style={{
                  flex: 1,
                  minHeight: 46,
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderRadius: 999,
                  borderWidth: 1.5,
                  borderColor: days === d ? colors.primary : colors.border,
                  backgroundColor: days === d ? colors.primary : '#fff',
                }}
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: days === d ? '#fff' : colors.text }}>Últimos {d} dias</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ gap: 10 }}>
          {canSendToClinic && (
            <SheetButton text="Enviar ao consultório (WhatsApp)" bg="#1E8E4F" pressedBg="#17683A" color="#fff" onPress={() => onChoose(days, 'clinic')} />
          )}
          {canEmailClinic && (
            <SheetButton text="Enviar ao consultório (e-mail)" bg={colors.primary} pressedBg="#A61F2F" color="#fff" onPress={() => onChoose(days, 'email')} />
          )}
          <SheetButton text="Baixar no celular" bg="#fff" pressedBg="#F2F2F2" color={colors.primary} border onPress={() => onChoose(days, 'save')} />
          <SheetButton text="Compartilhar (e-mail, outros apps)" bg="#fff" pressedBg="#F2F2F2" color={colors.primary} border onPress={() => onChoose(days, 'share')} />
          <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.muted }}>Cancelar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function SheetButton({ text, bg, pressedBg, color, border, onPress }: { text: string; bg: string; pressedBg: string; color: string; border?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 54,
        borderRadius: 14,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? pressedBg : bg,
        borderWidth: border ? 1.5 : 0,
        borderColor: colors.border,
      })}
    >
      <Text style={{ fontSize: 17, fontWeight: '800', color, textAlign: 'center' }}>{text}</Text>
    </Pressable>
  );
}
