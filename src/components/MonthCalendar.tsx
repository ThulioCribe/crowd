import { Pressable, Text, View } from 'react-native';
import type { Appointment } from '../lib/supabase';
import { colors } from './ui';

const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const EXAM = '#1F5FA8';

export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Month grid with a dot on each day that has a consulta (red) or exame (blue). */
export function MonthCalendar({
  month,
  items,
  selected,
  onSelect,
  onMonthChange,
}: {
  month: Date; // any day inside the month shown
  items: Appointment[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  onMonthChange: (m: Date) => void;
}) {
  const y = month.getFullYear();
  const m = month.getMonth();
  const first = new Date(y, m, 1);
  const days = new Date(y, m + 1, 0).getDate();
  const today = dayKey(new Date());

  const byDay = new Map<string, { consulta: boolean; exame: boolean }>();
  for (const a of items) {
    const k = dayKey(new Date(a.scheduled_at));
    const v = byDay.get(k) ?? { consulta: false, exame: false };
    v[a.kind === 'exame' ? 'exame' : 'consulta'] = true;
    byDay.set(k, v);
  }

  const cells: (number | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));

  const title = first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Arrow label="Mês anterior" text="‹" onPress={() => onMonthChange(new Date(y, m - 1, 1))} />
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, textTransform: 'capitalize' }}>{title}</Text>
        <Arrow label="Próximo mês" text="›" onPress={() => onMonthChange(new Date(y, m + 1, 1))} />
      </View>

      <View style={{ flexDirection: 'row' }}>
        {WEEK.map((w, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 13, fontWeight: '700', color: colors.muted }}>
            {w}
          </Text>
        ))}
      </View>

      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {row.map((day, i) => {
            if (day === null) return <View key={i} style={{ flex: 1, height: 48 }} />;
            const k = dayKey(new Date(y, m, day));
            const marks = byDay.get(k);
            const isSel = selected === k;
            const isToday = today === k;
            const count = [marks?.consulta && 'consulta', marks?.exame && 'exame'].filter(Boolean).join(' e ');
            return (
              <Pressable
                key={i}
                onPress={() => onSelect(isSel ? null : k)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSel }}
                accessibilityLabel={`${day} de ${first.toLocaleDateString('pt-BR', { month: 'long' })}${count ? `, tem ${count}` : ''}`}
                style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isSel ? colors.primary : 'transparent',
                    borderWidth: isToday && !isSel ? 2 : 0,
                    borderColor: colors.primary,
                  }}
                >
                  <Text
                    maxFontSizeMultiplier={1.4}
                    style={{ fontSize: 16, fontWeight: marks || isToday ? '800' : '500', color: isSel ? '#fff' : colors.text }}
                  >
                    {day}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 3, height: 6, marginTop: 1 }}>
                  {marks?.consulta && <Dot color={colors.primary} />}
                  {marks?.exame && <Dot color={EXAM} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}

      <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center', marginTop: 2 }}>
        <Legend color={colors.primary} text="Consulta" />
        <Legend color={EXAM} text="Exame" />
      </View>
    </View>
  );
}

function Dot({ color }: { color: string }) {
  return <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />;
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Dot color={color} />
      <Text style={{ fontSize: 14, color: colors.muted }}>{text}</Text>
    </View>
  );
}

function Arrow({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#F3C5C9' : '#FBE9EB' })}
    >
      <Text style={{ fontSize: 26, fontWeight: '700', color: colors.primary, marginTop: -3 }}>{text}</Text>
    </Pressable>
  );
}
