import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, colors } from '../components/ui';
import { clinic } from '../lib/clinic';
import { GUIDANCE, GUIDANCE_REVIEWED } from '../lib/guidance';

const HERO = '#9E1B2D';

export default function Orientacoes() {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<string | null>(GUIDANCE[0].id);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ backgroundColor: HERO, paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 88 }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>‹ Voltar</Text>
        </Pressable>
        <Text style={{ marginTop: 6, fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 }}>Orientações</Text>
        <Text style={{ marginTop: 4, fontSize: 16, color: 'rgba(255,255,255,0.85)' }}>
          Cuidados do dia a dia para o seu coração, do consultório do {clinic.doctorName}.
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -64, gap: 12 }}>
        {GUIDANCE.map((g) => {
          const isOpen = open === g.id;
          const urgent = g.id === 'urgencia';
          return (
            <View key={g.id} style={[card, urgent && { borderWidth: 1.5, borderColor: '#F3C5C9' }]}>
              <Pressable
                onPress={() => setOpen(isOpen ? null : g.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: urgent ? colors.primary : colors.text }}>{g.title}</Text>
                  <Text style={{ fontSize: 15, lineHeight: 21, color: colors.muted }}>{g.summary}</Text>
                </View>
                <Text style={{ fontSize: 26, color: colors.muted }}>{isOpen ? '−' : '+'}</Text>
              </Pressable>
              {isOpen && (
                <View style={{ gap: 10 }}>
                  {g.items.map((it) => (
                    <View key={it} style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 8 }} />
                      <Text style={{ flex: 1, fontSize: 17, lineHeight: 25, color: colors.text }}>{it}</Text>
                    </View>
                  ))}
                  {urgent && <Button variant="danger" title="Ligar 192" onPress={() => Linking.openURL('tel:192')} />}
                </View>
              )}
            </View>
          );
        })}

        <Text style={{ fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center', paddingHorizontal: 8, marginTop: 4 }}>
          {GUIDANCE_REVIEWED
            ? `Orientações revisadas por ${clinic.doctorName}, ${clinic.crm}.`
            : 'Orientações gerais. Siga sempre o que o seu médico indicou para o seu caso.'}
        </Text>
      </View>
    </ScrollView>
  );
}

const card = {
  backgroundColor: '#fff',
  borderRadius: 20,
  padding: 18,
  gap: 14,
  shadowColor: '#3B0A12',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;
