import { useMemo, useRef, useState } from 'react';
import { Pressable, Text, View, type HostInstance, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { classifyPressure } from '../lib/pressure';
import type { PressureReading } from '../lib/supabase';
import { colors, styles } from './ui';

// Categorical slots 1 and 2 of the validated default palette (light surface).
const SYS = '#257de0';
const DIA = '#f47230';
const GRID = '#ECE7E5';
const REF = '#9C9393';

const RANGES = [
  { days: 7, label: '7 dias' },
  { days: 30, label: '30 dias' },
  { days: 90, label: '3 meses' },
];

const HEIGHT = 220;
const PAD = { top: 12, right: 34, bottom: 26, left: 34 };
const DAY = 24 * 60 * 60 * 1000;

type Point = { r: PressureReading; t: number };

export function PressureChart({ readings }: { readings: PressureReading[] }) {
  const [days, setDays] = useState(7);
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<Point | null>(null);
  const chartRef = useRef<HostInstance>(null);

  const now = Date.now();
  const start = now - days * DAY;

  const points: Point[] = useMemo(
    () =>
      readings
        .map((r) => ({ r, t: new Date(r.measured_at).getTime() }))
        .filter((p) => p.t >= start)
        .sort((a, b) => a.t - b.t),
    [readings, start],
  );

  const avg = useMemo(() => {
    if (points.length === 0) return null;
    const s = Math.round(points.reduce((n, p) => n + p.r.systolic, 0) / points.length);
    const d = Math.round(points.reduce((n, p) => n + p.r.diastolic, 0) / points.length);
    return { s, d, category: classifyPressure(s, d) };
  }, [points]);

  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;

  const yMin = Math.floor(Math.min(60, ...points.map((p) => p.r.diastolic)) / 20) * 20;
  const yMax = Math.ceil(Math.max(160, ...points.map((p) => p.r.systolic)) / 20) * 20;
  const x = (t: number) => PAD.left + ((t - start) / (now - start)) * plotW;
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * plotH;

  const ticks: number[] = [];
  for (let v = yMin; v <= yMax; v += 20) ticks.push(v);

  const dateTicks = [start, start + (now - start) / 2, now];
  const fmtDay = (t: number) =>
    new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

  function onLayout(e: LayoutChangeEvent) {
    setWidth(e.nativeEvent.layout.width);
  }

  function pick(locationX: number) {
    if (points.length === 0) return;
    let best = points[0];
    for (const p of points) {
      if (Math.abs(x(p.t) - locationX) < Math.abs(x(best.t) - locationX)) best = p;
    }
    setSelected(best);
  }

  const last = points[points.length - 1];
  const line = (key: 'systolic' | 'diastolic') =>
    points.map((p) => `${x(p.t)},${y(p.r[key])}`).join(' ');

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={styles.h2}>Evolução</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {RANGES.map((r) => (
            <Pressable
              key={r.days}
              accessibilityRole="button"
              accessibilityState={{ selected: days === r.days }}
              onPress={() => {
                setDays(r.days);
                setSelected(null);
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: days === r.days ? colors.text : 'transparent',
                borderWidth: 1,
                borderColor: days === r.days ? colors.text : colors.border,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: days === r.days ? '#fff' : colors.muted }}>
                {r.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {avg && (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <Text style={styles.muted}>Média do período</Text>
          <Text style={{ fontSize: 24, fontWeight: '700', color: colors.text }}>
            {avg.s}/{avg.d}
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '600', color: avg.category.color }}>{avg.category.label}</Text>
          <Text style={styles.muted}>
            {points.length} {points.length > 1 ? 'medições' : 'medição'}
          </Text>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Legend color={SYS} label="Máxima" />
        <Legend color={DIA} label="Mínima" />
        <Legend color={REF} label="Limite 140/90" dashed />
      </View>

      <View onLayout={onLayout} style={{ height: HEIGHT }}>
        {width > 0 && points.length === 0 && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={styles.muted}>Nenhuma medição neste período.</Text>
          </View>
        )}
        {width > 0 && points.length > 0 && (
          <View ref={chartRef}>
            <Svg width={width} height={HEIGHT}>
              {ticks.map((v) => (
                <G key={v}>
                  <Line x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth={1} />
                  <SvgText x={PAD.left - 6} y={y(v) + 4} fontSize={11} fill={colors.muted} textAnchor="end">
                    {v}
                  </SvgText>
                </G>
              ))}
              {[140, 90].map((v) => (
                <Line
                  key={`ref-${v}`}
                  x1={PAD.left}
                  x2={PAD.left + plotW}
                  y1={y(v)}
                  y2={y(v)}
                  stroke={REF}
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                />
              ))}
              {dateTicks.map((t, i) => (
                <SvgText
                  key={`d-${i}`}
                  x={x(t)}
                  y={HEIGHT - 6}
                  fontSize={11}
                  fill={colors.muted}
                  textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
                >
                  {i === 2 ? 'Hoje' : fmtDay(t)}
                </SvgText>
              ))}

              {selected && (
                <Line
                  x1={x(selected.t)}
                  x2={x(selected.t)}
                  y1={PAD.top}
                  y2={PAD.top + plotH}
                  stroke={colors.muted}
                  strokeWidth={1}
                />
              )}

              {points.length > 1 && (
                <>
                  <Polyline points={line('systolic')} fill="none" stroke={SYS} strokeWidth={2} strokeLinejoin="round" />
                  <Polyline points={line('diastolic')} fill="none" stroke={DIA} strokeWidth={2} strokeLinejoin="round" />
                </>
              )}
              {points.map((p) => {
                const active = selected?.r.id === p.r.id;
                const rad = active ? 6 : 4;
                return (
                  <G key={p.r.id}>
                    <Circle cx={x(p.t)} cy={y(p.r.systolic)} r={rad} fill={SYS} stroke="#fff" strokeWidth={2} />
                    <Circle cx={x(p.t)} cy={y(p.r.diastolic)} r={rad} fill={DIA} stroke="#fff" strokeWidth={2} />
                  </G>
                );
              })}

              {last && !selected && (
                <>
                  <SvgText x={x(last.t) + 8} y={y(last.r.systolic) + 4} fontSize={12} fontWeight="600" fill={colors.text}>
                    {last.r.systolic}
                  </SvgText>
                  <SvgText x={x(last.t) + 8} y={y(last.r.diastolic) + 4} fontSize={12} fontWeight="600" fill={colors.text}>
                    {last.r.diastolic}
                  </SvgText>
                </>
              )}
            </Svg>
            {/* Empty overlay so locationX is always measured from the chart's left edge. */}
            <Pressable accessibilityRole="button"
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              onPress={(e) => {
                const pageX = e.nativeEvent.pageX;
                chartRef.current?.measureInWindow((left) => pick(pageX - left));
              }}
              accessibilityLabel="Gráfico da pressão. Toque para ver os detalhes de uma medição."
            />
          </View>
        )}
      </View>

      {selected ? (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: colors.bg,
            borderRadius: 12,
            padding: 12,
          }}
        >
          <View>
            <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>
              {selected.r.systolic}/{selected.r.diastolic}
              {selected.r.pulse ? <Text style={styles.muted}>  ♥ {selected.r.pulse}</Text> : null}
            </Text>
            <Text style={styles.muted}>{new Date(selected.t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Text>
          </View>
          <Text style={{ fontWeight: '600', color: classifyPressure(selected.r.systolic, selected.r.diastolic).color }}>
            {classifyPressure(selected.r.systolic, selected.r.diastolic).label}
          </Text>
        </View>
      ) : (
        points.length > 0 && <Text style={styles.muted}>Toque no gráfico para ver cada medição.</Text>
      )}
    </View>
  );
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Svg width={16} height={8}>
        <Line x1={0} x2={16} y1={4} y2={4} stroke={color} strokeWidth={dashed ? 1.5 : 3} strokeDasharray={dashed ? '4 3' : undefined} strokeLinecap="round" />
      </Svg>
      <Text style={{ fontSize: 13, color: colors.text }}>{label}</Text>
    </View>
  );
}
