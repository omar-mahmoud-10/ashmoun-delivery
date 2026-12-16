import { StyleSheet, View } from "react-native";
import { card, colors, formatPrice, space } from "@/theme";
import { AppText } from "./app-text";

type Props = {
  subtotal: number | undefined;
  deliveryFee: number | undefined;
  extraShops: { count: number; fee: number } | undefined;
};

export function shopCount(count: number) {
  if (count === 1) return "محل";
  if (count === 2) return "محلين";
  return count <= 10 ? `${count} محلات` : `${count} محل`;
}

export function PriceSummary({ subtotal, deliveryFee, extraShops }: Props) {
  const known = subtotal !== undefined && deliveryFee !== undefined && extraShops !== undefined;
  return (
    <View style={styles.card}>
      <Row label="المجموع" value={subtotal === undefined ? "..." : formatPrice(subtotal)} />
      <Row label="التوصيل" value={deliveryFee === undefined ? "..." : formatPrice(deliveryFee)} />
      {extraShops && extraShops.fee > 0 ? (
        <Row label={`${shopCount(extraShops.count)} زيادة`} value={formatPrice(extraShops.fee)} />
      ) : null}
      <View style={styles.divider} />
      <Row label="الإجمالي" value={known ? formatPrice(subtotal + deliveryFee + extraShops.fee) : "..."} strong />
    </View>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <AppText variant={strong ? "subtitle" : "body"} tone={strong ? "ink" : "muted"}>
        {label}
      </AppText>
      <AppText variant={strong ? "title" : "subtitle"} tone={strong ? "primary" : "ink"}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
    padding: space.lg,
    ...card,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  divider: { height: 1, backgroundColor: colors.border },
});
