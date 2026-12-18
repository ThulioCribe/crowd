import Svg, { Path, Polyline, Rect, Line } from 'react-native-svg';

type IconProps = { color: string; size?: number };

export function HomeIcon({ color, size = 26 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3 10.5 12 3l9 7.5" />
      <Path d="M5 9.5V20h5v-6h4v6h5V9.5" />
    </Svg>
  );
}

export function PulseIcon({ color, size = 26 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12 20.5C6 16.3 3 13 3 9.3 3 6.4 5.2 4.2 7.9 4.2c1.7 0 3.2.9 4.1 2.3.9-1.4 2.4-2.3 4.1-2.3C18.8 4.2 21 6.4 21 9.3c0 3.7-3 7-9 11.2Z" />
      <Polyline points="6.5,11.5 9.5,11.5 11,9 13,14 14.5,11.5 17.5,11.5" />
    </Svg>
  );
}

export function PillIcon({ color, size = 26 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={2.8} y={8.2} width={18.4} height={7.6} rx={3.8} transform="rotate(-45 12 12)" />
      <Line x1={9.3} y1={9.3} x2={14.7} y2={14.7} />
    </Svg>
  );
}

export function CalendarIcon({ color, size = 26 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={3.5} y={5} width={17} height={15} rx={2.5} />
      <Path d="M3.5 10h17M8 3v4M16 3v4" />
    </Svg>
  );
}

export function ScaleIcon({ color, size = 26 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={3.5} y={3.5} width={17} height={17} rx={4} />
      <Path d="M8 9a5 5 0 0 1 8 0M12 9l1.5-2" />
    </Svg>
  );
}
