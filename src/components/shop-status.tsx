import type { Doc } from "@/convex/_generated/dataModel";
import { cairoTime, formatMinute, isOpenAt, nextOpening, openRangeAt, todayRanges, type WeeklyHours } from "@/convex/lib/hours";
import { Pill } from "./pill";

export function shopState(shop: Pick<Doc<"shops">, "hours" | "paused">, now: number) {
  if (shop.paused) return "paused" as const;
  return isOpenAt(shop.hours, now) ? ("open" as const) : ("closed" as const);
}

const badge = {
  open: { label: "مفتوح", tone: "success" },
  closed: { label: "مقفول", tone: "danger" },
  paused: { label: "واقف مؤقتاً", tone: "warning" },
} as const;

export function ShopStatusBadge({ state, onTint = false }: { state: ReturnType<typeof shopState>; onTint?: boolean }) {
  return <Pill {...badge[state]} onSurface={onTint} />;
}

export function todayHoursLabel(shop: Pick<Doc<"shops">, "hours">, now: number) {
  const ranges = todayRanges(shop.hours, now);
  if (ranges.length === 0) return "إجازة النهارده";
  if (ranges.some((r) => r.open === r.close)) return "مفتوح 24 ساعة";
  return ranges.map((r) => `${formatMinute(r.open)} - ${formatMinute(r.close)}`).join("، ");
}

export const weekdays = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];

/** The next opening after `now`, such as "بكرة 12:00 م"; null when no day has hours. */
export function nextOpeningTime(hours: WeeklyHours, now: number) {
  const next = nextOpening(hours, now);
  if (next === null) return null;
  const time = formatMinute(next.minute);
  if (next.daysAhead === 0) return time;
  if (next.daysAhead === 1) return `بكرة ${time}`;
  return `${weekdays[(cairoTime(now).day + next.daysAhead) % 7]} ${time}`;
}

function opensLabel(hours: WeeklyHours, now: number) {
  const opening = nextOpeningTime(hours, now);
  return opening === null ? "مقفول" : `مقفول · يفتح ${opening}`;
}

/** The status pill with the time: "مفتوح لحد 2 ص", "مقفول · يفتح بكرة 12 م", "واقف مؤقتاً". */
export function ShopStatusPill({ shop, now, onSurface = false }: { shop: Pick<Doc<"shops">, "hours" | "paused">; now: number; onSurface?: boolean }) {
  const state = shopState(shop, now);
  if (state === "paused") return <Pill label="واقف مؤقتاً" tone="warning" onSurface={onSurface} />;
  if (state === "closed") return <Pill label={opensLabel(shop.hours, now)} tone="danger" onSurface={onSurface} />;
  const range = openRangeAt(shop.hours, now);
  const label = range === undefined || range.open === range.close ? "مفتوح 24 ساعة" : `مفتوح لحد ${formatMinute(range.close)}`;
  return <Pill label={label} tone="success" onSurface={onSurface} />;
}
