import { StyleSheet, View } from "react-native";
import { methodNames, type PaymentChoice, type PaymentMethod, type PaymentOptions } from "@/convex/lib/payment";
import { methodIcons, refusal } from "@/lib/payment";
import { card, formatPrice, space } from "@/theme";
import { AppText } from "./app-text";
import { OptionRow } from "./option-row";

const transferNotes = {
  wallet: "فودافون، أورانج، اتصالات، وي",
  instapay: "تحويل لحسابنا",
} as const;

type Props = { options: PaymentOptions; choice: PaymentChoice | null; onPick: (method: PaymentMethod) => void };

export function PaymentPicker({ options, choice, onPick }: Props) {
  const limit = formatPrice(options.limit);
  const cash = (
    <OptionRow
      key="cash"
      title={methodNames.cash}
      note={options.prepaid ? `للطلبات أقل من ${limit}` : "للمندوب"}
      icon={methodIcons.cash}
      selected={choice?.method === "cash"}
      disabled={options.prepaid}
      onPress={() => onPick("cash")}
    />
  );
  return (
    <View style={styles.card} accessibilityRole="radiogroup">
      <View>
        <AppText variant="subtitle">{options.prepaid ? "حوّل بعد الطلب على طول" : "هتدفع إزاي لما المندوب يوصل؟"}</AppText>
        {options.prepaid ? (
          <AppText variant="caption" tone="mutedInk">
            الطلبات من {limit} بتتدفع مقدم
          </AppText>
        ) : null}
      </View>
      {options.prepaid ? null : cash}
      {options.transfers.map(({ method, refusedBy }) => {
        const refused = refusal(method, refusedBy);
        return (
          <OptionRow
            key={method}
            title={methodNames[method]}
            note={refused ?? transferNotes[method]}
            icon={methodIcons[method]}
            selected={choice?.method === method}
            disabled={refused !== null}
            onPress={() => onPick(method)}
          />
        );
      })}
      {options.prepaid ? cash : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...card, gap: space.sm, padding: space.lg },
});
