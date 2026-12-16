import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import type { Order } from "@/convex/lib/orders";
import { arrivals } from "@/convex/lib/payment";
import { statusLabels, type OrderStatus } from "@/convex/lib/orderStatus";
import { colors, fonts, radius, space, type IconName } from "@/theme";
import { AppText } from "./app-text";
import { PhotoBox } from "./photo-box";
import { Pill, type PillTone } from "./pill";
import { cairoFormat } from "@/lib/cairo-time";

const pillTone = {
  created: "warning",
  confirmed: "primary",
  with_driver: "primary",
  delivered: "success",
  returned: "danger",
  cancelled: "muted",
} as const satisfies Record<OrderStatus, PillTone>;

export function StatusPill({ status }: { status: OrderStatus }) {
  return <Pill label={status === "created" ? "جديد" : statusLabels[status]} tone={pillTone[status]} />;
}

export type ActiveStatus = Extract<OrderStatus, "created" | "confirmed" | "with_driver">;

export function isActive(status: OrderStatus): status is ActiveStatus {
  return status === "created" || status === "confirmed" || status === "with_driver";
}

const statusLook = {
  created: { icon: "receipt", title: "مستنيين تأكيد طلبك", short: "مستني التأكيد", color: colors.warningInk },
  confirmed: { icon: "restaurant", title: "طلبك بيتجهز", short: "بيتجهز", color: colors.primaryInk },
  with_driver: { icon: "bicycle", title: "المندوب في الطريق ليك", short: "في الطريق", color: colors.primaryInk },
  delivered: { icon: "checkmark-circle", title: "وصل، بالهنا والشفا", short: "وصل", color: colors.successInk },
  returned: { icon: "arrow-undo", title: "الطلب رجع للمحل", short: "رجع", color: colors.mutedInk },
  cancelled: { icon: "close-circle", title: "الطلب اتلغى", short: "اتلغى", color: colors.mutedInk },
} as const satisfies Record<OrderStatus, { icon: IconName; title: string; short: string; color: string }>;

const transferLook = {
  awaiting: { title: "حوّل عشان نأكد طلبك", short: "مستني تحويلك" },
  sent: { title: "بنراجع التحويل", short: "مستني مراجعة التحويل" },
  not_found: { title: "ملقيناش تحويلك", short: "محتاج تراجع تحويله" },
} as const;

const restLook = { title: "حوّل الباقي عشان نأكد طلبك", short: "مستني باقي التحويل" } as const;

export function orderLook({ status, payment }: Pick<Order, "status" | "payment">) {
  if (status !== "created" || payment.timing === "door" || payment.transfer.state === "received") return statusLook[status];
  const { state } = payment.transfer;
  const look = state === "awaiting" && arrivals(payment).length > 0 ? restLook : transferLook[state];
  return { ...statusLook.created, ...look };
}

export function needsTransfer({ status, payment }: Order) {
  return (
    status === "created" &&
    payment.timing === "prepaid" &&
    (payment.transfer.state === "awaiting" || payment.transfer.state === "not_found")
  );
}

const stepOf = { created: 1, confirmed: 2, with_driver: 3 } as const satisfies Record<ActiveStatus, number>;

export function orderProgress(status: ActiveStatus) {
  return stepOf[status] / 4;
}

type Steps = readonly { icon: IconName; label: string }[];

export const orderSteps: Steps = [
  { icon: "receipt", label: "اتبعت" },
  { icon: "restaurant", label: "بيتجهز" },
  { icon: "bicycle", label: "في الطريق" },
  { icon: "home", label: "وصل" },
];

export function OrderSteps({ status, steps }: { status?: ActiveStatus | "delivered"; steps: Steps }) {
  const reached = status === undefined ? 0 : status === "delivered" ? steps.length : stepOf[status];
  const cell = 100 / steps.length;
  return (
    <View
      style={styles.steps}
      accessibilityLabel={reached === 0 ? undefined : `الخطوة ${reached} من ${steps.length}: ${steps[reached - 1].label}`}>
      <View style={[styles.track, { left: `${cell / 2}%`, right: `${cell / 2}%` }]}>
        <View style={[styles.trackDone, { width: `${(Math.max(0, reached - 1) / (steps.length - 1)) * 100}%` }]} />
      </View>
      {steps.map((step, index) => {
        const done = index < reached;
        return (
          <View key={step.label} style={styles.stepCell}>
            <View style={[styles.stepIcon, done && styles.stepIconDone]}>
              <Ionicons name={step.icon} size={16} color={done ? colors.onPrimary : colors.muted} />
            </View>
            <AppText variant="caption" tone={done ? "ink" : "muted"} style={[styles.stepLabel, done && styles.stepLabelDone]}>
              {step.label}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

export function ShopPhoto({ shopId, size, faded = false }: { shopId: Id<"shops">; size: number; faded?: boolean }) {
  const shop = useQuery(api.catalog.shops, {})?.find((s) => s._id === shopId);
  return (
    <PhotoBox
      imageUrl={shop?.imageUrl}
      size={size}
      style={faded && styles.faded}
    />
  );
}

export function ProgressBar({ value, track = colors.border }: { value: number; track?: string }) {
  return (
    <View style={[styles.bar, { backgroundColor: track }]}>
      <View style={[styles.barFill, { width: `${Math.round(value * 100)}%` }]} />
    </View>
  );
}

const flow: OrderStatus[] = ["created", "confirmed", "with_driver", "delivered"];

const timeFormat = cairoFormat({
  hour: "numeric",
  minute: "2-digit",
});

export function OrderTimeline({ order }: { order: Pick<Doc<"orders">, "status" | "history"> }) {
  const reachedAt = new Map(order.history.map((h) => [h.status, h.at]));
  const ended = order.status === "returned" || order.status === "cancelled";
  const steps = ended ? [...flow.filter((s) => reachedAt.has(s)), order.status] : flow;

  return (
    <View style={styles.timeline}>
      {steps.map((status, index) => {
        const at = reachedAt.get(status);
        const done = at !== undefined;
        const current = status === order.status;
        const failed = current && ended;
        const last = index === steps.length - 1;
        const nextFailed = ended && index === steps.length - 2;
        return (
          <View key={status} style={[styles.step, last && styles.lastStep]}>
            <View style={styles.rail}>
              <View
                style={[
                  styles.dot,
                  done && styles.dotDone,
                  current && styles.dotCurrent,
                  failed && styles.dotFailed,
                ]}
              />
              {last ? null : (
                <View style={[styles.line, reachedAt.has(steps[index + 1]) && !nextFailed && styles.lineDone]} />
              )}
            </View>
            <View style={[styles.stepBody, last && styles.lastStepBody]}>
              <AppText variant={current ? "subtitle" : "body"} tone={done ? (failed ? "danger" : "ink") : "muted"}>
                {statusLabels[status]}
              </AppText>
              {at !== undefined ? (
                <AppText variant="caption" tone="muted">
                  {timeFormat(at)}
                </AppText>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const STEP_ICON = 34;

const styles = StyleSheet.create({
  steps: { flexDirection: "row", alignItems: "flex-start" },
  stepCell: { flex: 1, alignItems: "center", gap: space.xs },
  track: { position: "absolute", top: STEP_ICON / 2 - 1.5, height: 3, flexDirection: "row", backgroundColor: colors.border },
  trackDone: { backgroundColor: colors.primary },
  stepIcon: {
    width: STEP_ICON,
    height: STEP_ICON,
    borderRadius: STEP_ICON / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.border,
  },
  stepIconDone: { backgroundColor: colors.primary },
  stepLabel: { textAlign: "center" },
  stepLabelDone: { fontFamily: fonts.bold },
  faded: { opacity: 0.5 },
  bar: { height: 6, borderRadius: radius.pill, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.primary },
  timeline: { gap: 0 },
  step: { flexDirection: "row", gap: space.md, minHeight: 56 },
  rail: { alignItems: "center", width: 20 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.faint, backgroundColor: colors.surface },
  dotDone: { borderColor: colors.primary, backgroundColor: colors.primary },
  dotCurrent: { width: 20, height: 20, borderRadius: 10, borderWidth: 4, borderColor: colors.primarySoft },
  dotFailed: { backgroundColor: colors.danger, borderColor: colors.dangerSoft },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  lineDone: { backgroundColor: colors.primary },
  stepBody: { flex: 1, paddingBottom: space.md },
  lastStep: { minHeight: 0 },
  lastStepBody: { paddingBottom: 0 },
});
