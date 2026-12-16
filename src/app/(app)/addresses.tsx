import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { pinnedOutside } from "@/convex/lib/deliveryArea";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Sheet } from "@/components/sheet";
import { FadeInView, Placeholder, SkeletonRow, useWaited } from "@/components/skeleton";
import { errorMessage } from "@/lib/errors";
import { haptics } from "@/lib/haptics";
import { useSpecialAddress } from "@/lib/special-orders";
import { showToast } from "@/lib/toast";
import { colors, radius, space } from "@/theme";

type Place = Pick<Doc<"addresses">, "street" | "location">;

function sameAddress(a: Place, b: Place) {
  return a.street === b.street && a.location?.lat === b.location?.lat && a.location?.lng === b.location?.lng;
}

export default function Addresses() {
  const { special } = useLocalSearchParams<{ special?: Id<"specialOrders"> }>();
  const setSpecialAddress = useSpecialAddress();
  const addresses = useQuery(api.addresses.mine);
  const waited = useWaited(addresses === undefined);
  const select = useMutation(api.addresses.select);
  const order = useQuery(api.specialOrders.get, special ? { orderId: special } : "skip");
  const selectedId = (special ? addresses?.find((address) => order && sameAddress(address, order.address)) : addresses?.[0])?._id;

  async function pick(address: Doc<"addresses">) {
    haptics.tap();
    router.back();
    if (address._id === selectedId) return;
    if (special) return setSpecialAddress(special, address._id);
    try {
      await select({ addressId: address._id });
      showToast(
        pinnedOutside(address)
          ? { message: "العنوان ده بره منطقة التوصيل", icon: "alert-circle", tone: "error" }
          : { message: "هنوصل طلبك للعنوان ده", icon: "location" },
      );
    } catch (e) {
      showToast({ message: errorMessage(e), icon: "alert-circle", tone: "error" });
    }
  }

  return (
    <Sheet
      footer={<Button kind="secondary" label="+ عنوان جديد" onPress={() => router.replace({ pathname: "/address-new", params: { special } })} />}>
      <AppText variant="title">التوصيل إلى فين؟</AppText>
      {addresses === undefined ? (
        <Placeholder style={styles.list}>
          {[0, 1].map((i) => (
            <View key={i} style={[styles.row, styles.rowSkeleton]}>
              <SkeletonRow mark={22} markRadius={11} />
            </View>
          ))}
        </Placeholder>
      ) : null}
      {addresses?.length === 0 ? <AppText tone="muted">لسه مفيش عناوين محفوظة</AppText> : null}
      {addresses && addresses.length > 0 ? (
        <FadeInView when={waited}>
          <View role="radiogroup" aria-label="العنوان" style={styles.list}>
            {addresses.map((address) => {
              const selected = address._id === selectedId;
              return (
                <View key={address._id} style={[styles.row, selected && styles.rowOn]}>
                  <Pressable
                    accessibilityRole="radio"
                    aria-checked={selected}
                    onPress={() => void pick(address)}
                    style={({ pressed }) => [styles.pick, pressed && styles.pressed]}>
                    <View style={[styles.radio, selected && styles.radioOn]}>
                      {selected ? <View style={styles.radioDot} /> : null}
                    </View>
                    <View style={styles.body}>
                      <AppText variant={selected ? "subtitle" : "body"} numberOfLines={3}>
                        {address.street}
                      </AppText>
                      {pinnedOutside(address) ? (
                        <AppText variant="caption" tone="dangerInk">
                          بره منطقة التوصيل
                        </AppText>
                      ) : null}
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`تعديل ${address.street}`}
                    onPress={() => router.replace({ pathname: "/address/[id]", params: { id: address._id, special } })}
                    style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
                    <Ionicons name="pencil" size={18} color={colors.primary} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </FadeInView>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowSkeleton: { flexDirection: "column", alignItems: "stretch", padding: space.md },
  rowOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  pick: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  body: { flex: 1 },
  pressed: { opacity: 0.6 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.faint,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  edit: { width: 48, height: 48, margin: space.xs, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
});
