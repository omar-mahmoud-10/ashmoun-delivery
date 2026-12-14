import { StyleSheet, View } from "react-native";
import { css, type CSSAnimationProperties } from "react-native-reanimated";
import { Circle, G, Line, Path, Rect } from "react-native-svg";
import { Art, Moving } from "@/components/start/art";
import { colors } from "@/theme";

// The rider faces left. One unit is about a centimetre, and 0,0 is the ground under the middle of the bike.
export const TURN_SECONDS = 1.5;
const GEAR = 1.25;
const WHEEL_RADIUS = 30;
/** How fast the ground passes, in rider units a second. */
export const RIDE_SPEED = (2 * Math.PI * WHEEL_RADIUS * GEAR) / TURN_SECONDS;

const CRANK = { x: 6, y: -25, length: 15 };
const HIP = { x: 25, y: -91 };
const SHOULDER = { x: 4.3, y: -125.7 };
const ELBOW = { x: 3.4, y: -101.7 };
const GRIP = { x: -19, y: -96.5 };
const THIGH = 40;
const SHIN = 39;
/** The ankle, measured from the pedal along the shoe. */
const ANKLE = { x: 9, y: -7 };

const paint = {
  metal: "#5F564F",
  rim: "#CFC2B5",
  spoke: "#B3A89E",
  skin: "#C98B5E",
  trousers: "#2A221D",
  farLeg: "#8C7F75",
  farShoe: "#6E625A",
  shadow: "rgba(60, 30, 10, 0.1)",
} as const;

const degrees = (radians: number) => (radians * 180) / Math.PI;

/** The angles of the thigh, shin and shoe, each measured from the part it hangs on, with the crank at `turn`. */
function legPose(turn: number) {
  const pedal = { x: CRANK.x + CRANK.length * Math.cos(turn), y: CRANK.y + CRANK.length * Math.sin(turn) };
  const shoe = (-(16 + 12 * Math.cos(turn - Math.PI / 4)) * Math.PI) / 180;
  const ankle = {
    x: pedal.x + ANKLE.x * Math.cos(shoe) - ANKLE.y * Math.sin(shoe),
    y: pedal.y + ANKLE.x * Math.sin(shoe) + ANKLE.y * Math.cos(shoe),
  };
  const reach = Math.hypot(ankle.x - HIP.x, ankle.y - HIP.y);
  const bend = Math.acos((THIGH ** 2 + reach ** 2 - SHIN ** 2) / (2 * THIGH * reach));
  const thigh = Math.atan2(ankle.y - HIP.y, ankle.x - HIP.x) + bend;
  const shin = Math.atan2(ankle.y - HIP.y - THIGH * Math.sin(thigh), ankle.x - HIP.x - THIGH * Math.cos(thigh));
  return { thigh: degrees(thigh), shin: degrees(shin - thigh), shoe: degrees(shoe - shin) };
}

const STEPS = 30;
const rotated = (angle: number) => ({ transform: [{ rotate: `${angle.toFixed(2)}deg` }] });

function legMotion(startTurn: number) {
  const poses = Array.from({ length: STEPS + 1 }, (_, step) => legPose(startTurn - (2 * Math.PI * step) / STEPS));
  const joint = (part: keyof ReturnType<typeof legPose>) => ({
    rest: rotated(poses[0][part]),
    motion: {
      ...turning,
      animationDuration: `${TURN_SECONDS}s`,
      animationName: Object.fromEntries(poses.map((pose, step) => [`${(100 * step) / STEPS}%`, rotated(pose[part])])),
    } satisfies CSSAnimationProperties,
  });
  return { crank: degrees(startTurn), thigh: joint("thigh"), shin: joint("shin"), shoe: joint("shoe") };
}

const turning = { animationIterationCount: "infinite", animationTimingFunction: "linear" } as const;
const legs = { near: legMotion(0), far: legMotion(Math.PI) };

export function Rider({ unit }: { unit: number }) {
  return (
    <>
      <View
        style={[
          styles.at,
          { left: -66 * unit, top: -1.6 * unit, width: 128 * unit, height: 7.2 * unit, borderRadius: 64 * unit, backgroundColor: paint.shadow },
        ]}
      />
      <Crank unit={unit} side="far" />
      <Leg unit={unit} side="far" />
      <Wheel unit={unit} x={50} />
      <Wheel unit={unit} x={-50} />
      <Bike unit={unit} />
      <Crank unit={unit} side="near" />
      <Leg unit={unit} side="near" />
      <Body unit={unit} />
      <Arm unit={unit} />
    </>
  );
}

type Side = { unit: number; side: keyof typeof legs };

function Crank({ unit, side }: Side) {
  return (
    <View style={[styles.at, { left: CRANK.x * unit, top: CRANK.y * unit }, rotated(legs[side].crank)]}>
      <Moving motion={motion.crank}>
        <Limb unit={unit} length={CRANK.length} width={3.3} color={paint.metal} />
      </Moving>
    </View>
  );
}

function Leg({ unit, side }: Side) {
  const { thigh, shin, shoe } = legs[side];
  const color = side === "near" ? paint.trousers : paint.farLeg;
  return (
    <Moving motion={thigh.motion} style={[{ left: HIP.x * unit, top: HIP.y * unit }, thigh.rest]}>
      <Limb unit={unit} length={THIGH} width={12} color={color} />
      <Moving motion={shin.motion} style={[{ left: THIGH * unit }, shin.rest]}>
        <Limb unit={unit} length={SHIN} width={9.5} color={color} />
        <Moving motion={shoe.motion} style={[{ left: SHIN * unit }, shoe.rest]}>
          <View style={[styles.at, { left: -ANKLE.x * unit, top: -ANKLE.y * unit }]}>
            <Art unit={unit} box={[-11, -11, 26, 16]}>
              <Line x1={-6} x2={7} y1={1.6} y2={1.6} stroke={paint.metal} strokeWidth={3.2} strokeLinecap="round" />
              <Path
                d="M12.5,0 L12.5,-5.5 Q12.5,-9.5 8.5,-9.5 L5,-9.5 Q1.5,-6 -4,-5 Q-9,-4 -8,0 Z"
                fill={side === "near" ? colors.ink : paint.farShoe}
              />
            </Art>
          </View>
        </Moving>
      </Moving>
    </Moving>
  );
}

/** A rounded bar that starts at its parent's joint and points along it. */
function Limb({ unit, length, width, color }: { unit: number; length: number; width: number; color: string }) {
  return (
    <View
      style={[
        styles.at,
        {
          left: (-width / 2) * unit,
          top: (-width / 2) * unit,
          width: (length + width) * unit,
          height: width * unit,
          borderRadius: (width / 2) * unit,
          backgroundColor: color,
        },
      ]}
    />
  );
}

function Wheel({ unit, x }: { unit: number; x: number }) {
  return (
    <View style={[styles.at, { left: x * unit, top: -WHEEL_RADIUS * unit }]}>
      <Moving motion={motion.wheel}>
        <Art unit={unit} box={[-WHEEL_RADIUS, -WHEEL_RADIUS, 2 * WHEEL_RADIUS, 2 * WHEEL_RADIUS]}>
          <Circle r={28} fill="none" stroke={colors.ink} strokeWidth={4} />
          <Circle r={24.6} fill="none" stroke={paint.rim} strokeWidth={1.3} />
          {[11, 56, 101, 146].map((angle) => (
            <Line key={angle} x1={-24} x2={24} stroke={paint.spoke} strokeWidth={1.1} transform={`rotate(${angle})`} />
          ))}
          <Rect x={12} y={-2} width={8} height={4} rx={2} fill={colors.primary} transform="rotate(11)" />
          <Circle r={3.4} fill={paint.metal} />
        </Art>
      </Moving>
    </View>
  );
}

function Bike({ unit }: { unit: number }) {
  return (
    <Art unit={unit} box={[-56, -104, 144, 88]}>
      <G fill="none" stroke={paint.metal} strokeLinecap="round">
        <Path d="M32,-65.5 H85 M79,-65.5 L50,-30 M57,-65.5 L50,-30" strokeWidth={2.4} />
        <Path d="M6,-32.5 L50,-33.6 M6,-17.5 L50,-26.6" strokeWidth={1.2} />
        <Path d="M19,-68 L23.6,-83 M-31,-78 L-28.5,-91" strokeWidth={3} />
      </G>
      <Rect x={46} y={-102} width={39} height={35.5} rx={5.5} fill={colors.primary} />
      <Rect x={46} y={-102} width={39} height={9} rx={4.5} fill={colors.primaryInk} />
      <Circle cx={65.5} cy={-79} r={6.5} fill={colors.onPrimary} />
      <G fill="none" stroke={colors.primary} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M6,-25 L19,-68 L-32,-75 M-34,-67 L6,-25 L50,-30 L18.4,-66" strokeWidth={4.4} />
        <Path d="M-30.6,-79 L-35,-66 Q-42,-48 -50,-30" strokeWidth={4.8} />
      </G>
      <Path d="M-28.5,-91 Q-27,-96.5 -16.5,-95.5" fill="none" stroke={colors.ink} strokeWidth={3.6} strokeLinecap="round" />
      <Path d="M14,-84 Q22,-87.6 31,-85.8 Q33.4,-82.6 29.5,-82.2 L17,-81.6 Q13.6,-81.6 14,-84Z" fill={colors.ink} />
      <Circle cx={CRANK.x} cy={CRANK.y} r={7.5} fill={colors.background} stroke={paint.metal} strokeWidth={2.2} />
    </Art>
  );
}

function Body({ unit }: { unit: number }) {
  return (
    <Moving motion={motion.sway} style={{ left: HIP.x * unit, top: HIP.y * unit }}>
      <View style={[styles.at, { left: -HIP.x * unit, top: -HIP.y * unit }]}>
        <Art unit={unit} box={[-20, -158, 56, 74]}>
          <Line x1={5.3} y1={-128.1} x2={-0.9} y2={-143.7} stroke={paint.skin} strokeWidth={6.5} strokeLinecap="round" />
          <Line x1={22.7} y1={-95.4} x2={5.3} y2={-128.1} stroke={colors.primary} strokeWidth={19} strokeLinecap="round" />
          <G transform="translate(-0.9, -143.7)">
            <Circle r={9.6} fill={paint.skin} />
            <Path
              d="M-15.5,1.2 L-10.2,-2.6 A10.6,10.6 0 0 1 10.6,-1 L10.6,1.2 Z"
              fill={colors.ink}
              transform="rotate(-9)"
            />
          </G>
        </Art>
      </View>
    </Moving>
  );
}

function Arm({ unit }: { unit: number }) {
  return (
    <Art unit={unit} box={[-26, -132, 38, 42]}>
      <Line x1={SHOULDER.x} y1={SHOULDER.y} x2={ELBOW.x} y2={ELBOW.y} stroke={colors.primary} strokeWidth={8.4} strokeLinecap="round" />
      <Line x1={ELBOW.x} y1={ELBOW.y} x2={GRIP.x} y2={GRIP.y} stroke={paint.skin} strokeWidth={6.4} strokeLinecap="round" />
      <Circle cx={GRIP.x} cy={GRIP.y} r={3.9} fill={paint.skin} />
    </Art>
  );
}

const styles = StyleSheet.create({ at: { position: "absolute", left: 0, top: 0 } });

const fullTurn = { from: { transform: [{ rotate: "0deg" }] }, to: { transform: [{ rotate: "-360deg" }] } };

const motion = css.create({
  crank: { ...turning, animationName: fullTurn, animationDuration: `${TURN_SECONDS}s` },
  wheel: { ...turning, animationName: fullTurn, animationDuration: `${TURN_SECONDS / GEAR}s` },
  sway: {
    animationName: { from: { transform: [{ rotate: "-0.9deg" }] }, to: { transform: [{ rotate: "0.9deg" }] } },
    animationDuration: `${TURN_SECONDS / 4}s`,
    animationDirection: "alternate",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
  },
});
