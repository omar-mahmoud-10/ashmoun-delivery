import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { OptionRow } from "@/components/option-row";

/** The drivers who can take an order, with the only one picked already when there is just one. */
export function useDriverChoice() {
  const all = useQuery(api.admin.drivers);
  const [pickedId, pick] = useState<Id<"drivers"> | null>(null);
  const drivers = all?.filter((d) => d.active) ?? [];
  const selected = drivers.find((d) => d._id === pickedId) ?? (drivers.length === 1 ? drivers[0] : undefined);
  return { loading: all === undefined, drivers, selected, pick };
}

type Props = { choice: ReturnType<typeof useDriverChoice>; busyPhones?: string[]; onManage: () => void };

export function DriverPicker({ choice: { loading, drivers, selected, pick }, busyPhones, onManage }: Props) {
  if (!loading && drivers.length === 0) {
    return (
      <>
        <AppText tone="mutedInk">مفيش مندوبين متاحين. شغّل واحد أو ضيف مندوب جديد.</AppText>
        <Button kind="secondary" label="افتح المندوبين" onPress={onManage} />
      </>
    );
  }
  return drivers.map((driver) => {
    const busy = busyPhones?.includes(driver.phone);
    return (
      <OptionRow
        key={driver._id}
        title={driver.name}
        note={busy === undefined ? driver.phone : `${driver.phone} · ${busy ? "معاه طلب" : "متاح"}`}
        selected={driver._id === selected?._id}
        onPress={() => pick(driver._id)}
      />
    );
  });
}
