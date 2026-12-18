import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import { clinic } from '../lib/clinic';
import { clearUserCache } from '../lib/cache';
import { supabase } from '../lib/supabase';
import { unregisterClinicPush } from '../lib/push';
import { colors } from './ui';

export function MenuButton({ onPress, color = '#fff' }: { onPress: () => void; color?: string }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Abrir menu"
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)',
      })}
    >
      <Svg width={24} height={24} viewBox="0 0 24 24" stroke={color} strokeWidth={2.2} strokeLinecap="round">
        <Line x1={4} y1={7} x2={20} y2={7} />
        <Line x1={4} y1={12} x2={20} y2={12} />
        <Line x1={4} y1={17} x2={20} y2={17} />
      </Svg>
    </Pressable>
  );
}

export function AppMenu({
  visible,
  onClose,
  name,
  email,
}: {
  visible: boolean;
  onClose: () => void;
  name: string;
  email: string;
}) {
  const insets = useSafeAreaInsets();
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .join('')
    .toUpperCase();

  function go(path: '/consultorio' | '/perfil' | '/agenda' | '/diario' | '/registros' | '/orientacoes' | '/privacidade' | '/recuperar-senha' | '/pressao' | '/remedios') {
    onClose();
    router.push(path);
  }

  async function signOut() {
    onClose();
    const { data } = await supabase.auth.getUser();
    if (data.user) await clearUserCache(data.user.id);
    await unregisterClinicPush();
    await supabase.auth.signOut();
    router.replace('/login');
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" style={{ flex: 1, backgroundColor: 'rgba(20,8,10,0.45)' }} onPress={onClose} accessibilityLabel="Fechar menu" />
      <View
        style={{
          backgroundColor: '#fff',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          paddingTop: 10,
          maxHeight: '88%',
        }}
      >
        <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#E2DCDA', marginBottom: 12 }} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20, gap: 6 }}>

        {/* Profile */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#F0EBE9' }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#FBE9EB', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.primary }}>{initials || '?'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 19, fontWeight: '800', color: colors.text }} numberOfLines={1}>
              {name || 'Paciente'}
            </Text>
            <Text style={{ fontSize: 15, color: colors.muted }} numberOfLines={1}>
              {email}
            </Text>
          </View>
        </View>

        <Item icon={<PersonIcon />} label="Meus dados" hint="Telefone e endereço" onPress={() => go('/perfil')} />
        <Item icon={<CalendarIcon />} label="Consultas e exames" hint="Datas e lembretes" onPress={() => go('/agenda')} />
        <Item icon={<BookIcon />} label="Meu consultório" hint="Recados, plano, receitas e pedidos" onPress={() => go('/consultorio')} />
        <Item icon={<ScaleIcon />} label="Diário de saúde" hint="Peso e sintomas" onPress={() => go('/diario')} />
        <Item icon={<ChartIcon />} label="Outros registros" hint="Glicemia, batimentos, sono e atividade" onPress={() => go('/registros')} />
        <Item icon={<BookIcon />} label="Orientações" hint="Cuidados com o coração" onPress={() => go('/orientacoes')} />
        <Item icon={<ChartIcon />} label="Minha pressão" onPress={() => go('/pressao')} />
        <Item icon={<PillGlyph />} label="Meus remédios" onPress={() => go('/remedios')} />
        <Item icon={<KeyIcon />} label="Alterar senha" onPress={() => go('/recuperar-senha')} />
        <Item icon={<ShieldIcon />} label="Privacidade e dados" onPress={() => go('/privacidade')} />
        <Item
          icon={<PhoneIcon />}
          label="Emergência: ligar 192"
          onPress={() => {
            onClose();
            Linking.openURL('tel:192');
          }}
        />

        {/* Doctor */}
        <View style={{ marginTop: 8, backgroundColor: '#F7F3F2', borderRadius: 16, padding: 14, gap: 2 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 0.6 }}>SEU MÉDICO</Text>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{clinic.doctorName}</Text>
          <Text style={{ fontSize: 14, color: colors.muted }}>
            {clinic.specialty} · {clinic.crm} · RQE {clinic.rqe}
          </Text>
        </View>

        <Pressable
          onPress={signOut}
          accessibilityRole="button"
          style={({ pressed }) => ({
            marginTop: 10,
            minHeight: 54,
            borderRadius: 14,
            borderWidth: 1.5,
            borderColor: '#F3C5C9',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? '#FCEBEA' : '#fff',
          })}
        >
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.danger }}>Sair da conta</Text>
        </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Item({ icon, label, hint, onPress }: { icon: ReactNode; label: string; hint?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        minHeight: 56,
        paddingHorizontal: 6,
        borderRadius: 12,
        backgroundColor: pressed ? '#F7F3F2' : 'transparent',
      })}
    >
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#FBE9EB', alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 18, fontWeight: '600', color: colors.text }}>{label}</Text>
        {hint ? <Text style={{ fontSize: 14, color: colors.muted }}>{hint}</Text> : null}
      </View>
      <Text style={{ fontSize: 22, color: '#C9C1BF' }}>›</Text>
    </Pressable>
  );
}

const stroke = { stroke: colors.primary, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

function PersonIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" {...stroke} />
      <Path d="M4.5 20a7.5 7.5 0 0 1 15 0" {...stroke} />
    </Svg>
  );
}
function CalendarIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Rect x={3.5} y={5} width={17} height={15} rx={2.5} {...stroke} />
      <Path d="M3.5 10h17M8 3v4M16 3v4" {...stroke} />
    </Svg>
  );
}
function ScaleIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Rect x={3.5} y={3.5} width={17} height={17} rx={4} {...stroke} />
      <Path d="M8 9a5 5 0 0 1 8 0M12 9l1.5-2" {...stroke} />
    </Svg>
  );
}
function BookIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5Z" {...stroke} />
      <Path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5Z" {...stroke} />
    </Svg>
  );
}
function ShieldIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6Z" {...stroke} />
      <Path d="m9 12 2 2 4-4" {...stroke} />
    </Svg>
  );
}
function ChartIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M4 19h16" {...stroke} />
      <Path d="M5 15l4-5 4 3 6-7" {...stroke} />
    </Svg>
  );
}
function PillGlyph() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Rect x={2.8} y={8.2} width={18.4} height={7.6} rx={3.8} transform="rotate(-45 12 12)" {...stroke} />
      <Line x1={9.3} y1={9.3} x2={14.7} y2={14.7} {...stroke} />
    </Svg>
  );
}
function KeyIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M14.5 9.5a4 4 0 1 1-1.2-2.8 4 4 0 0 1 1.2 2.8Z" {...stroke} />
      <Path d="M13.3 12.3 20 19m-3-3 2-2m-4.5-.5 2-2" {...stroke} />
    </Svg>
  );
}
function PhoneIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path
        d="M5 4h3l1.5 4-2 1.2a11 11 0 0 0 5.3 5.3L14 12.5l4 1.5v3a2 2 0 0 1-2 2A13 13 0 0 1 3 6a2 2 0 0 1 2-2Z"
        {...stroke}
      />
    </Svg>
  );
}
