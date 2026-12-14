import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation } from "convex/react";
import * as Location from "expo-location";
import { useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { DELIVERY_AREA } from "@/constants";
import { inDeliveryArea, pinnedOutside } from "@/convex/lib/deliveryArea";
import { errorMessage } from "@/lib/errors";
import { colors, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";
import { canPickOnMap, PinPicker, PinPreview, type Point } from "./pin-map";
import { Sheet } from "./sheet";
import { FadeInView } from "./skeleton";
import { TextField } from "./text-field";

type LocationState =
  | { kind: "none" }
  | { kind: "locating" }
  | { kind: "saved"; point: Point; refreshError: "failed" | "outside" | null }
  | { kind: "set"; point: Point; accuracy: number | null }
  | { kind: "denied" }
  | { kind: "outside" };

type Props = {
  title: string;
  address?: Doc<"addresses">;
  fadeIn?: boolean;
  submitLabel: string;
  onSaved: (addressId: Id<"addresses">) => void;
  onDelete?: () => void;
};

export function AddressForm({ title, address, fadeIn = false, submitLabel, onSaved, onDelete }: Props) {
  const create = useMutation(api.addresses.create);
  const update = useMutation(api.addresses.update);
  const [street, setStreet] = useState(address?.street ?? "");
  const savedOutside = address !== undefined && pinnedOutside(address);
  const savedPoint = savedOutside ? undefined : address?.location;
  const [location, setLocation] = useState<LocationState>(
    savedPoint ? { kind: "saved", point: savedPoint, refreshError: null } : { kind: "none" },
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const pick = () => {
    Keyboard.dismiss();
    setPicking(true);
  };
  const point = location.kind === "saved" || location.kind === "set" ? location.point : undefined;

  async function locate() {
    const failed: LocationState = savedPoint ? { kind: "saved", point: savedPoint, refreshError: "failed" } : { kind: "denied" };
    setLocation({ kind: "locating" });
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return setLocation(failed);
      const { coords } = await Location.getCurrentPositionAsync({});
      const here = { lat: coords.latitude, lng: coords.longitude };
      if (!inDeliveryArea(here)) {
        return setLocation(savedPoint ? { kind: "saved", point: savedPoint, refreshError: "outside" } : { kind: "outside" });
      }
      setLocation({
        kind: "set",
        point: here,
        accuracy: coords.accuracy === null ? null : Math.round(coords.accuracy),
      });
    } catch {
      setLocation(failed);
    }
  }

  async function save() {
    if (street.trim().length < 3) return setError("اكتب العنوان");
    setError(null);
    setSaving(true);
    const fields = { street, location: location.kind === "set" ? location.point : undefined };
    try {
      if (address) {
        await update({ addressId: address._id, ...fields });
        onSaved(address._id);
      } else {
        onSaved(await create(fields));
      }
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <Sheet
      footer={
        <FadeInView when={fadeIn} style={styles.footer}>
          {error ? <AppText tone="danger">{error}</AppText> : null}
          <Button label={submitLabel} busy={saving && "بنحفظ العنوان"} onPress={save} />
          {onDelete ? (
            <Pressable accessibilityRole="button" onPress={onDelete} disabled={saving} style={styles.delete}>
              <AppText variant="caption" tone="dangerInk">
                مسح العنوان
              </AppText>
            </Pressable>
          ) : null}
        </FadeInView>
      }>
      <View>
        <AppText variant="title">{title}</AppText>
        <AppText tone="muted">{DELIVERY_AREA}</AppText>
      </View>
      <FadeInView when={fadeIn} style={styles.fields}>
        <TextField
          label="العنوان"
          placeholder="مثلاً: آخر شارع المدرسة، قدام جامع النور، الدور التاني"
          value={street}
          onChangeText={(text) => {
            setStreet(text);
            setError(null);
          }}
          maxLength={300}
          multiline
        />
        {savedOutside && location.kind === "none" ? (
          <AppText variant="caption" tone="dangerInk">
            المكان القديم بره منطقة التوصيل، حدده تاني أو اكتفي بالوصف
          </AppText>
        ) : null}
        {!canPickOnMap ? (
          <LocationButton state={location} onPress={() => void locate()} />
        ) : point ? (
          <PinPreview point={point} onPress={pick} />
        ) : (
          <MapButton onPress={pick} />
        )}
      </FadeInView>
      {picking ? (
        <PinPicker
          initial={point}
          onClose={() => setPicking(false)}
          onConfirm={(picked) => {
            setLocation({ kind: "set", point: picked, accuracy: null });
            setPicking(false);
          }}
        />
      ) : null}
    </Sheet>
  );
}

function MapButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.locate, styles.locateIdle, pressed && styles.pressed]}>
      <Ionicons name="map" size={24} color={colors.primary} />
      <View style={styles.locateText}>
        <AppText variant="subtitle" tone="primaryInk">
          حدد مكانك على الخريطة
        </AppText>
        <AppText variant="caption" tone="muted">
          عشان المندوب يوصلك أسرع
        </AppText>
      </View>
      <Ionicons name="chevron-back" size={18} color={colors.primary} />
    </Pressable>
  );
}

function LocationButton({ state, onPress }: { state: LocationState; onPress: () => void }) {
  if (state.kind === "saved" || state.kind === "set") {
    return (
      <View style={[styles.locate, styles.locateDone]}>
        <Ionicons name="checkmark-circle" size={24} color={colors.successInk} />
        <View style={styles.locateText}>
          <AppText variant="subtitle" tone="successInk">
            {state.kind === "saved" ? "المكان محفوظ" : "تم تحديد مكانك"}
          </AppText>
          {state.kind === "set" && state.accuracy !== null ? (
            <AppText variant="caption" tone="successInk">
              دقة {state.accuracy} متر
            </AppText>
          ) : null}
          {state.kind === "saved" && state.refreshError ? (
            <AppText variant="caption" tone="successInk">
              {state.refreshError === "outside" ? "مكانك دلوقتي بره منطقة التوصيل" : "مقدرناش نحدّث المكان"}، القديم لسه محفوظ
            </AppText>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={styles.again}>
          <AppText variant="caption" tone="successInk">
            {state.kind === "saved" ? "تحديث" : "إعادة"}
          </AppText>
        </Pressable>
      </View>
    );
  }
  const failure =
    state.kind === "denied"
      ? { title: "مقدرناش نوصل لمكانك", detail: "مش مشكلة، وصف العنوان كفاية." }
      : state.kind === "outside"
        ? { title: "مكانك دلوقتي بره منطقة التوصيل", detail: "لو العنوان جوه بركة السبع، وصفه كفاية." }
        : null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={state.kind === "locating"}
      style={[styles.locate, failure ? styles.locateDenied : styles.locateIdle]}>
      <Ionicons name="location" size={24} color={failure ? colors.muted : colors.primary} />
      <View style={styles.locateText}>
        <AppText variant="subtitle" tone={failure ? "ink" : "primaryInk"}>
          {failure?.title ?? "ابعت مكاني للمندوب"}
        </AppText>
        <AppText variant="caption" tone="muted">
          {state.kind === "locating" ? "بنحدد مكانك..." : (failure?.detail ?? "لو أنت واقف عند العنوان دلوقتي")}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space.xl },
  footer: { gap: space.sm },
  locate: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.md },
  locateIdle: { borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.primary, backgroundColor: colors.surface },
  locateDone: { backgroundColor: colors.successSoft },
  locateDenied: { backgroundColor: colors.border },
  locateText: { flex: 1 },
  again: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  pressed: { opacity: 0.6 },
  delete: { minHeight: 44, alignItems: "center", justifyContent: "center" },
});
