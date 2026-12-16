import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { formatMinute, type WeeklyHours } from "@/convex/lib/hours";
import { settingsPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormScreen } from "@/components/form-screen";
import { weekdays } from "@/components/shop-status";
import { FadeInView, Placeholder, Skeleton, SkeletonCard, SkeletonPair, useWaited } from "@/components/skeleton";
import { ToggleRow } from "@/components/toggle-row";
import { errorMessage } from "@/lib/errors";
import { showToast } from "@/lib/toast";
import { useLeaveQuestion } from "@/lib/unsaved";
import { card, colors, fonts, radius, space } from "@/theme";

type DayHours = WeeklyHours[number];

const usualHours = { open: 10 * 60, close: 0 };
const everyDay: WeeklyHours = weekdays.map((_, day) => ({ day, ...usualHours }));

export default function SpecialOrderHours() {
  const settings = useQuery(api.adminSpecialOrders.settings);
  const update = useMutation(api.adminSpecialOrders.updateSettings);
  const [edited, setEdited] = useState<WeeklyHours | null>(null);
  const [saving, setSaving] = useState(false);
  useLeaveQuestion(edited !== null, () => setEdited(null));

  const waited = useWaited(settings === undefined);

  if (settings === undefined) return <HoursSkeleton />;

  const hours = edited ?? settings?.hours ?? everyDay;

  async function setPaused(paused: boolean) {
    try {
      await update({ paused });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    }
  }

  async function save() {
    setSaving(true);
    try {
      await update({ hours });
      setEdited(null);
      showToast({ message: "المواعيد اتحفظت" });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormScreen
      contentStyle={settingsPage}
      footer={
        edited !== null || settings === null ? (
          <View style={styles.footer}>
            <Button label="حفظ المواعيد" busy={saving && "بنحفظ"} onPress={() => void save()} />
          </View>
        ) : undefined
      }>
      <FadeInView when={waited} style={styles.page}>
        {settings === null ? (
          <View style={styles.warning}>
            <AppText tone="warningInk">الطلبات الخاصة مقفولة عند العملاء لحد ما تحفظ المواعيد.</AppText>
          </View>
        ) : (
          <View style={styles.card}>
            <ToggleRow
              label={settings.paused ? "الطلبات الخاصة واقفة مؤقتاً" : "الطلبات الخاصة شغالة في مواعيدها"}
              value={!settings.paused}
              onValueChange={(on) => void setPaused(!on)}
            />
          </View>
        )}
        <View style={styles.card}>
          {weekdays.map((label, day) => (
            <Day
              key={label}
              label={label}
              range={hours.find((range) => range.day === day)}
              onChange={(range) =>
                setEdited([...hours.filter((r) => r.day !== day), ...(range ? [{ day, ...range }] : [])].sort((a, b) => a.day - b.day))
              }
              onCopy={({ open, close }) => setEdited(hours.map(({ day }) => ({ day, open, close })))}
            />
          ))}
        </View>
      </FadeInView>
    </FormScreen>
  );
}

function HoursSkeleton() {
  return (
    <FormScreen contentStyle={settingsPage}>
      <Placeholder style={styles.page}>
        <SkeletonCard style={styles.card}>
          <SkeletonPair end={52} endHeight={44} />
        </SkeletonCard>
        <SkeletonCard style={styles.card}>
          {weekdays.map((day) => (
            <View key={day} style={styles.day}>
              <SkeletonPair end={96} endHeight={44} />
              <View style={styles.row}>
                <Skeleton height={48} radius={radius.md} style={styles.grow} />
                <Skeleton height={48} radius={radius.md} style={styles.grow} />
              </View>
            </View>
          ))}
        </SkeletonCard>
      </Placeholder>
    </FormScreen>
  );
}

type Range = Pick<DayHours, "open" | "close">;

type DayProps = { label: string; range: Range | undefined; onChange: (range: Range | null) => void; onCopy: (range: Range) => void };

function Day({ label, range, onChange, onCopy }: DayProps) {
  const [editing, setEditing] = useState<keyof Range | null>(null);
  const [beforeOff, setBeforeOff] = useState<Range>(usualHours);

  function setOpen(open: boolean) {
    if (range) setBeforeOff(range);
    onChange(open ? beforeOff : null);
  }

  return (
    <View style={styles.day}>
      <View style={styles.row}>
        <AppText variant="subtitle" style={styles.grow}>
          {label}
        </AppText>
        <ToggleRow label={range ? "شغال" : "إجازة"} value={range !== undefined} onValueChange={setOpen} />
      </View>
      {range ? (
        <>
          <View style={styles.row}>
            <TimeField label="من" minute={range.open} selected={editing === "open"} onPress={() => setEditing(editing === "open" ? null : "open")} />
            <TimeField label="لحد" minute={range.close} selected={editing === "close"} onPress={() => setEditing(editing === "close" ? null : "close")} />
          </View>
          {range.open === range.close ? (
            <AppText variant="caption" tone="mutedInk">
              مفتوح 24 ساعة
            </AppText>
          ) : null}
          {editing ? (
            <View style={styles.picker}>
              <TimePicker minute={range[editing]} onChange={(minute) => onChange({ ...range, [editing]: minute })} />
              <Button kind="secondary" size="compact" label="نفس المواعيد لكل أيام الشغل" onPress={() => onCopy(range)} />
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

type TimeFieldProps = { label: string; minute: number; selected: boolean; onPress: () => void };

function TimeField({ label, minute, selected, onPress }: TimeFieldProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.time, selected && styles.timeOn, pressed && styles.pressed]}>
      <AppText variant="caption" tone="mutedInk">
        {label}
      </AppText>
      <AppText style={styles.timeValue}>{formatMinute(minute)}</AppText>
    </Pressable>
  );
}

const NOON = 12 * 60;
const clockHours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

function TimePicker({ minute, onChange }: { minute: number; onChange: (minute: number) => void }) {
  const half = minute < NOON ? 0 : NOON;
  const hour = Math.floor((minute % NOON) / 60);
  const past = minute % 60;
  return (
    <>
      <View style={styles.chips}>
        <Chip label="الصبح (ص)" selected={half === 0} onPress={() => onChange(minute % NOON)} />
        <Chip label="بعد الضهر (م)" selected={half === NOON} onPress={() => onChange(NOON + (minute % NOON))} />
      </View>
      <View style={styles.hours}>
        {clockHours.map((shown, index) => (
          <Pressable
            key={shown}
            accessibilityRole="button"
            accessibilityLabel={`الساعة ${shown}`}
            accessibilityState={{ selected: index === hour }}
            onPress={() => onChange(half + index * 60 + past)}
            style={({ pressed }) => [styles.hour, index === hour && styles.hourOn, pressed && styles.pressed]}>
            <AppText style={styles.timeValue} tone={index === hour ? "onPrimary" : "ink"}>
              {shown}
            </AppText>
          </Pressable>
        ))}
      </View>
      <View style={styles.chips}>
        {[0, 15, 30, 45].map((quarter) => (
          <Chip
            key={quarter}
            label={`${clockHours[hour]}:${String(quarter).padStart(2, "0")}`}
            selected={past === quarter}
            onPress={() => onChange(minute - past + quarter)}
          />
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  footer: { ...settingsPage, maxWidth: settingsPage.maxWidth - space.xl * 2 },
  page: { gap: space.md },
  grow: { flex: 1 },
  card: { ...card, gap: space.md, padding: space.lg },
  warning: { padding: space.lg, borderRadius: radius.md, backgroundColor: colors.warningSoft },
  day: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  time: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  timeOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  timeValue: { fontFamily: fonts.bold },
  pressed: { opacity: 0.7 },
  picker: { gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.background },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  hours: { flexDirection: "row", flexWrap: "wrap" },
  hour: { width: `${100 / 6}%`, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  hourOn: { backgroundColor: colors.primary },
});
