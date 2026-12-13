import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { cairoFormat } from "./cairo-time";

const timeFormat = cairoFormat({ hour: "numeric", minute: "2-digit" });
// Non-breaking, so م never wraps onto a line of its own.
const clock = (at: number) => timeFormat(at).replace(/\s/g, "\u00A0");
const LATE_AFTER_MS = 15 * 60_000;

/** Minutes from order to door: the shop's preparation plus the delivery setting's minutes; undefined while loading. */
export function useEtaMinutes(prepMinutes: number) {
  const delivery = useQuery(api.delivery.get);
  return delivery === undefined ? undefined : prepMinutes + delivery.minutes;
}

export function isLate(promisedAt: number, now: number) {
  return now - promisedAt > LATE_AFTER_MS;
}

/** The promised time, a softer line just after it, then an honest one. */
export function arrivalLabel(at: number, now: number) {
  if (isLate(at, now)) return `متأخر عن معاده ${clock(at)}`;
  return at > now ? `هيوصل حوالي ${clock(at)}` : "هيوصل خلال دقايق";
}
