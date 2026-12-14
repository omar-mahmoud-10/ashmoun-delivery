import { Fragment, type PropsWithChildren, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { css } from "react-native-reanimated";
import { Circle, G, Path, Rect } from "react-native-svg";
import { AppText } from "@/components/app-text";
import { Art, Moving } from "@/components/start/art";
import { colors, fonts } from "@/theme";

// Everything stands on the ground line, so y is negative above it.
const far = "#F3E8DB";
const START_AT = "-5.35s";

type Piece = { unit: number; speed: number };

export function Clouds({ unit, speed }: Piece) {
  return (
    <Passing unit={unit} speed={speed * 0.05} period={390} top={-372} height={78}>
      <G fill={colors.surface}>
        <Cloud transform="translate(60, -356) scale(1.1)" />
        <Cloud transform="translate(270, -310) scale(0.8)" />
      </G>
    </Passing>
  );
}

function Cloud({ transform }: { transform: string }) {
  return (
    <G transform={transform}>
      <Rect width={74} height={20} rx={10} />
      <Circle cx={26} r={14} />
      <Circle cx={46} cy={3} r={10} />
    </G>
  );
}

const BUILDINGS = [
  { x: 0, width: 72, height: 188 },
  { x: 60, width: 50, height: 256 },
  { x: 120, width: 84, height: 150 },
  { x: 214, width: 40, height: 213 },
  { x: 268, width: 92, height: 115 },
  { x: 366, width: 60, height: 281 },
  { x: 418, width: 86, height: 175 },
  { x: 500, width: 62, height: 225 },
] as const;

export function Skyline({ unit, speed }: Piece) {
  return (
    <Passing unit={unit} speed={speed * 0.14} period={560} overlap={2} top={-322} height={322}>
      <G fill={far}>
        {BUILDINGS.map(({ x, width, height }) => (
          <Rect key={x} x={x} y={-height} width={width} height={height} />
        ))}
        <Circle cx={314} cy={-115} r={38.75} />
        <Rect x={312.5} y={-168.75} width={3} height={17.5} />
        <Rect x={249} y={-290} width={11} height={290} />
        <Rect x={245} y={-212.5} width={19} height={5} />
        <Path d="M247.5,-290 L254.5,-320 L261.5,-290 Z" />
      </G>
      <Palm x={196} height={160} trunk={far} leaf={far} width={5} />
      <Palm x={486} height={245} trunk={far} leaf={far} width={5} />
    </Passing>
  );
}

const PALM_LEAVES = [
  [-34, 6],
  [-26, -18],
  [-6, -30],
  [18, -24],
  [32, -4],
  [26, 16],
  [-24, 20],
] as const;

function Palm({ x, height, trunk, leaf, width }: { x: number; height: number; trunk: string; leaf: string; width: number }) {
  const crown = `M${x + 2},${-height}`;
  return (
    <G fill="none" strokeWidth={width} strokeLinecap="round">
      <Path d={`M${x},0 Q${x + 7},${-height / 2} ${x + 2},${-height}`} stroke={trunk} />
      <Path d={PALM_LEAVES.map(([dx, dy]) => `${crown} q${dx * 0.55},${dy - 10} ${dx},${dy}`).join(" ")} stroke={leaf} />
    </G>
  );
}

const SHOPS = {
  bakery: {
    x: 18,
    width: 150,
    height: 150,
    wall: colors.warningSoft,
    door: "#EBD396",
    awning: ["#F6E2AE", "#E7BE62"],
    ink: colors.warningInk,
    sign: "مخبز",
  },
  pharmacy: {
    x: 226,
    width: 140,
    height: 200,
    wall: colors.successSoft,
    door: "#BDE2C4",
    awning: ["#CDEBD3", "#8CCB99"],
    ink: colors.successInk,
    sign: "صيدلية",
  },
  grocery: {
    x: 506,
    width: 158,
    height: 144,
    wall: colors.primarySoft,
    door: "#F4C6AD",
    awning: ["#FBD5C2", "#EE9469"],
    ink: colors.primaryInk,
    sign: "بقالة",
  },
} as const;

type ShopLook = (typeof SHOPS)[keyof typeof SHOPS];

export function Street({ unit, speed }: Piece) {
  const signs = Object.values(SHOPS).map(({ x, width, ink, sign }) => (
    <View key={sign} style={[styles.sign, { left: (x + 12) * unit, top: -112 * unit, width: (width - 24) * unit, height: 32 * unit }]}>
      <AppText allowFontScaling={false} style={{ fontFamily: fonts.bold, fontSize: 19 * unit, lineHeight: 32 * unit, color: ink }}>
        {sign}
      </AppText>
    </View>
  ));
  return (
    <Passing unit={unit} speed={speed * 0.42} period={720} top={-246} height={246} over={signs}>
      <Shop look={SHOPS.bakery} />
      <G fill="#E2B56E">
        <Rect x={38} y={-27} width={26} height={8} rx={4} />
        <Rect x={68} y={-27} width={14} height={8} rx={4} />
        <Rect x={44} y={-39} width={30} height={8} rx={4} />
      </G>
      <Palm x={196} height={150} trunk="#E3D0B8" leaf="#B5DCBC" width={7} />
      <Windows x={226} width={140} top={-200} fill={SHOPS.pharmacy.door} wall={SHOPS.pharmacy.wall} />
      <Shop look={SHOPS.pharmacy} />
      <Rect x={368} y={-166} width={22} height={22} rx={5} fill={colors.surface} />
      <Path d="M376.5,-161 h5 v3.5 h3.5 v5 h-3.5 v3.5 h-5 v-3.5 h-3.5 v-5 h3.5 z" fill={colors.success} />
      <Windows x={398} width={96} top={-244} fill={colors.border} wall={colors.surface} />
      <Rect x={432} y={-50} width={28} height={50} rx={3} fill="#E2D4C3" />
      <Shop look={SHOPS.grocery} />
      <Rect x={524} y={-16} width={26} height={16} rx={3} fill="#F2B48F" />
      <Rect x={554} y={-16} width={26} height={16} rx={3} fill="#B5DCBC" />
      <Rect x={539} y={-30} width={26} height={14} rx={3} fill="#EFCF86" />
      <Path d="M694,0 V-158 Q694,-172 680,-172" fill="none" stroke="#DCCDBB" strokeWidth={3.4} strokeLinecap="round" />
      <Circle cx={678} cy={-168} r={6} fill="#EFCF86" />
    </Passing>
  );
}

function Shop({ look: { x, width, height, wall, door, awning } }: { look: ShopLook }) {
  const scallops = Math.round((width - 12) / 17);
  const scallop = (width - 12) / scallops;
  return (
    <>
      {height < 170 ? <Rect x={x} y={-height} width={width} height={height} rx={5} fill={wall} /> : null}
      <Rect x={x + 12} y={-112} width={width - 24} height={32} rx={7} fill={colors.surface} />
      <Rect x={x + 6} y={-74} width={width - 12} height={13} fill={awning[1]} />
      {Array.from({ length: scallops }, (_, i) => (
        <Circle key={i} cx={x + 6 + scallop * (i + 0.5)} cy={-61} r={scallop / 2} fill={awning[i % 2]} />
      ))}
      <Rect x={x + 14} y={-48} width={width * 0.46} height={34} rx={4} fill={colors.surface} opacity={0.75} />
      <Rect x={x + width * 0.66} y={-46} width={28} height={46} rx={3} fill={door} />
    </>
  );
}

/** A wall tall enough to have rows of windows above the shop. */
function Windows({ x, width, top, fill, wall }: { x: number; width: number; top: number; fill: string; wall: string }) {
  const columns = Math.floor((width - 20) / 40);
  const rows = Math.ceil((-130 - top - 16) / 40);
  const gap = (width - columns * 24) / (columns + 1);
  return (
    <>
      <Rect x={x} y={top} width={width} height={-top} rx={5} fill={wall} />
      {Array.from({ length: rows * columns }, (_, i) => (
        <Rect
          key={i}
          x={x + gap + (i % columns) * (24 + gap)}
          y={top + 16 + Math.floor(i / columns) * 40}
          width={24}
          height={26}
          rx={3}
          fill={fill}
        />
      ))}
    </>
  );
}

export function Ground({ unit, speed }: Piece) {
  return (
    <>
      <View style={[styles.road, { height: 30 * unit }]} />
      <View style={[styles.kerb, { top: -1.5 * unit, height: 3 * unit }]} />
      <Passing unit={unit} speed={speed} period={390} top={12} height={12}>
        <G fill="#DCCBB8">
          <Rect x={22} y={13} width={24} height={3.4} rx={1.7} />
          <Rect x={96} y={18} width={7} height={3.4} rx={1.7} />
          <Rect x={158} y={13} width={30} height={3.4} rx={1.7} />
          <Rect x={236} y={18} width={9} height={3.4} rx={1.7} />
          <Rect x={262} y={13} width={5} height={3.4} rx={1.7} />
          <Rect x={318} y={18} width={22} height={3.4} rx={1.7} />
        </G>
      </Passing>
    </>
  );
}

type PassingProps = PropsWithChildren<
  Piece & { period: number; top: number; height: number; overlap?: number; over?: ReactNode }
>;

/** Repeats a stretch of scenery across the screen and slides it by one stretch, so the loop has no seam. */
function Passing({ unit, speed, period, top, height, overlap = 0, over, children }: PassingProps) {
  const { width } = useWindowDimensions();
  const stretches = Math.ceil(width / (period * unit)) + 1;
  return (
    <Moving motion={{ ...motion.pass, animationDuration: `${period / speed}s` }} style={{ width: period * unit }}>
      {Array.from({ length: stretches }, (_, i) => (
        <Fragment key={i}>
          <Art unit={unit} box={[0, top, period + overlap, height]} offset={i * period}>
            {children}
          </Art>
          {over ? <View style={[styles.at, { left: i * period * unit }]}>{over}</View> : null}
        </Fragment>
      ))}
    </Moving>
  );
}

const styles = StyleSheet.create({
  at: { position: "absolute", left: 0, top: 0 },
  sign: { position: "absolute", alignItems: "center", justifyContent: "center" },
  road: { position: "absolute", left: 0, right: 0, backgroundColor: "#F1E6D9" },
  kerb: { position: "absolute", left: 0, right: 0, backgroundColor: "#E2D4C3" },
});

const motion = css.create({
  pass: {
    animationName: { from: { transform: [{ translateX: "-100%" }] }, to: { transform: [{ translateX: "0%" }] } },
    animationDelay: START_AT,
    animationIterationCount: "infinite",
    animationTimingFunction: "linear",
  },
});
