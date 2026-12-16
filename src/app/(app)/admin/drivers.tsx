import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { checkDriver, MAX_DRIVER_NAME } from "@/convex/lib/drivers";
import { AdminGrid, adminPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { FormScreen } from "@/components/form-screen";
import { FadeInView, Placeholder, SkeletonCard, SkeletonPair, useWaited } from "@/components/skeleton";
import { TextField } from "@/components/text-field";
import { ToggleRow } from "@/components/toggle-row";
import { errorMessage } from "@/lib/errors";
import { showToast } from "@/lib/toast";
import { card, colors, space } from "@/theme";

type Details = { name: string; phone: string };

export default function Drivers() {
  const drivers = useQuery(api.admin.drivers);
  const waited = useWaited(drivers === undefined);
  const addDriver = useMutation(api.admin.addDriver);
  const [added, setAdded] = useState(0);

  return (
    <FormScreen contentStyle={[styles.content, adminPage]}>
      {drivers === undefined ? (
        <Placeholder>
          <AdminGrid>
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} style={styles.card}>
                <View style={styles.body}>
                  <SkeletonPair end={96} endHeight={44} />
                </View>
              </SkeletonCard>
            ))}
          </AdminGrid>
        </Placeholder>
      ) : (
        <FadeInView when={waited} style={styles.drivers}>
          <AdminGrid>
            {drivers.map((driver) => (
              <DriverCard key={driver._id} driver={driver} />
            ))}
          </AdminGrid>
        </FadeInView>
      )}
      <View style={styles.form}>
        <AppText variant="subtitle">مندوب جديد</AppText>
        <DriverForm
          key={added}
          saveLabel="إضافة مندوب"
          onSave={async (details) => {
            await addDriver(details);
            showToast({ message: "المندوب اتضاف", icon: "checkmark-circle" });
            setAdded((count) => count + 1);
          }}
        />
      </View>
    </FormScreen>
  );
}

function DriverCard({ driver }: { driver: Doc<"drivers"> }) {
  const updateDriver = useMutation(api.admin.updateDriver);
  const setActive = useMutation(api.admin.setDriverActive);
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <View style={[styles.card, styles.editing]}>
        <DriverForm
          driver={driver}
          saveLabel="حفظ"
          onSave={async (details) => {
            await updateDriver({ driverId: driver._id, ...details });
            showToast({ message: "بيانات المندوب اتعدلت", icon: "checkmark-circle" });
            setEditing(false);
          }}
        />
        <Button kind="secondary" label="إلغاء" onPress={() => setEditing(false)} />
      </View>
    );
  }
  return (
    <View style={[styles.card, styles.row, !driver.active && styles.off]}>
      <View style={styles.body}>
        <AppText variant="subtitle">{driver.name}</AppText>
        <AppText variant="caption" tone="muted">
          {driver.phone}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`عدّل بيانات ${driver.name}`}
        onPress={() => setEditing(true)}
        style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
        <Ionicons name="pencil" size={18} color={colors.primaryInk} />
      </Pressable>
      <ToggleRow
        label={driver.active ? "متاح" : "مش متاح"}
        value={driver.active}
        onValueChange={(active) =>
          void setActive({ driverId: driver._id, active }).catch((e) => showToast({ message: errorMessage(e), tone: "error" }))
        }
      />
    </View>
  );
}

type DriverFormProps = { driver?: Details; saveLabel: string; onSave: (details: Details) => Promise<void> };

function DriverForm({ driver, saveLabel, onSave }: DriverFormProps) {
  const [name, setName] = useState(driver?.name ?? "");
  const [phone, setPhone] = useState(driver?.phone ?? "");
  const [problem, setProblem] = useState<{ field: keyof Details; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving) return;
    const checked = checkDriver({ name, phone });
    if (checked.kind === "bad") return setProblem(checked);
    setProblem(null);
    setSaving(true);
    try {
      await onSave({ name: checked.name, phone: checked.phone });
    } catch (e) {
      setProblem({ field: "phone", message: errorMessage(e) });
      setSaving(false);
    }
  }

  return (
    <>
      <TextField
        label="الاسم"
        maxLength={MAX_DRIVER_NAME}
        value={name}
        error={problem?.field === "name" ? problem.message : null}
        onChangeText={(text) => {
          setProblem(null);
          setName(text);
        }}
      />
      <TextField
        label="رقم الموبايل"
        placeholder="01xxxxxxxxx"
        keyboardType="phone-pad"
        value={phone}
        error={problem?.field === "phone" ? problem.message : null}
        onChangeText={(text) => {
          setProblem(null);
          setPhone(text);
        }}
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <Button label={saveLabel} busy={saving && (driver ? "بنحفظ" : "بنضيف المندوب")} onPress={() => void save()} />
    </>
  );
}

const styles = StyleSheet.create({
  drivers: { width: "100%" },
  content: { padding: space.lg, gap: space.md },
  form: { gap: space.md, width: "100%", maxWidth: 480 },
  card: { gap: space.md, padding: space.lg, ...card },
  row: { flexDirection: "row", alignItems: "center" },
  editing: { borderColor: colors.primary },
  off: { borderStyle: "dashed", backgroundColor: colors.background },
  body: { flex: 1 },
  edit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7 },
});
