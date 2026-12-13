import type { OrderStatus } from "@/convex/lib/orderStatus";
import { Pill, type PillTone } from "@/components/pill";
import { colors, type IconName } from "@/theme";

export const specialLook = {
  created: { icon: "receipt", title: "استلمنا طلبك، وهنبعتله مندوب", short: "استلمناه", staff: "جديد", tone: "danger", color: colors.warningInk },
  confirmed: { icon: "bag-handle", title: "المندوب بيشتري طلبك", short: "المندوب بيشتريه", staff: "المندوب بيشتري", tone: "warning", color: colors.primaryInk },
  with_driver: { icon: "bicycle", title: "المندوب في الطريق ليك", short: "في الطريق", staff: "في الطريق", tone: "primary", color: colors.primaryInk },
  delivered: { icon: "checkmark-circle", title: "وصل، بالهنا والشفا", short: "وصل", staff: "تم التسليم", tone: "success", color: colors.successInk },
  returned: { icon: "arrow-undo", title: "الطلب رجع", short: "رجع", staff: "مرتجع", tone: "danger", color: colors.mutedInk },
  cancelled: { icon: "close-circle", title: "الطلب اتلغى", short: "اتلغى", staff: "ملغي", tone: "muted", color: colors.mutedInk },
} as const satisfies Record<OrderStatus, { icon: IconName; title: string; short: string; staff: string; tone: PillTone; color: string }>;

export const specialSteps = [
  { icon: "receipt", label: "استلمنا" },
  { icon: "bag-handle", label: "بيشتري" },
  { icon: "bicycle", label: "في الطريق" },
  { icon: "home", label: "وصل" },
] as const;

function waitLabel(since: number, now: number) {
  const minutes = Math.max(0, Math.floor((now - since) / 60_000));
  if (minutes === 0) return "دلوقتي";
  if (minutes < 60) return `${minutes} د`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} س` : `${Math.floor(hours / 24)} يوم`;
}

type StaffPillProps = { order: { status: OrderStatus; history: { at: number }[] }; now: number };

/** The status as staff read it, with how long the request has been in it while it is still running. */
export function StaffStatusPill({ order: { status, history }, now }: StaffPillProps) {
  const { staff, tone } = specialLook[status];
  const since = history.at(-1)?.at;
  const running = status === "created" || status === "confirmed" || status === "with_driver";
  return <Pill label={running && since !== undefined ? `${staff} · ${waitLabel(since, now)}` : staff} tone={tone} />;
}
