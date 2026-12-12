import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation } from "convex/react";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Order } from "@/convex/lib/orders";
import type { OrderPayment } from "@/convex/lib/payment";
import { errorMessage } from "@/lib/errors";
import { haptics } from "@/lib/haptics";
import { card, colors, fonts, formatPrice, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";
import { OptionRow } from "./option-row";
import { ReceivingAccount } from "./receiving-account";
import { TextField } from "./text-field";

type Prepaid = Extract<OrderPayment, { timing: "prepaid" }>;

export function TransferCard({ order, payment }: { order: Order; payment: Prepaid }) {
  const [editing, setEditing] = useState(false);
  const { transfer, method } = payment;
  const cancelled = order.status === "cancelled";

  if (transfer.state === "received") return null;

  if (transfer.state === "sent" && !editing) {
    return (
      <View style={styles.card}>
        <View style={styles.row}>
          <Ionicons name="hourglass" size={22} color={colors.warningInk} />
          <View style={styles.flex}>
            <AppText variant="subtitle">بنتأكد إن {formatPrice(order.total)} وصلت</AppText>
            <AppText variant="caption" tone="mutedInk">
              {cancelled ? "لو وصلت هنرجعهالك على نفس الحساب" : "هنبعتلك إشعار أول ما الطلب يتأكد"}
            </AppText>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="caption" tone="mutedInk">
              حوّلت من
            </AppText>
            <AppText variant="subtitle">{transfer.sender}</AppText>
          </View>
          <TextButton label="تعديل" onPress={() => setEditing(true)} />
        </View>
      </View>
    );
  }

  if (cancelled && !editing) {
    return (
      <View style={styles.card}>
        <AppText variant="subtitle">حوّلت فلوس للطلب ده؟</AppText>
        <AppText variant="caption" tone="mutedInk">
          {transfer.state === "not_found"
            ? `ملقيناش تحويل من ${transfer.sender}. لو الرقم غلط، صلحه وهنراجع تاني.`
            : "قولنا حوّلت منين، وهنراجع ونرجعهالك."}
        </AppText>
        <Button kind="secondary" label="أيوه، حوّلت" onPress={() => setEditing(true)} />
      </View>
    );
  }

  const reopened = cancelled || transfer.state === "sent";

  return (
    <>
      {transfer.state === "not_found" && !cancelled ? (
        <View style={styles.notFound} accessibilityRole="alert">
          <AppText tone="dangerInk">
            ملقيناش تحويل بـ{formatPrice(order.total)} من {transfer.sender}. راجع الرقم أو المبلغ وابعت تاني.
          </AppText>
        </View>
      ) : null}
      {reopened ? null : (
        <View style={styles.card}>
          <ReceivingAccount title="حوّل المبلغ ده" method={method} amount={order.total} />
        </View>
      )}
      <SenderForm
        order={order}
        payment={payment}
        reported={transfer.state === "awaiting" ? undefined : transfer.sender}
        onDone={() => setEditing(false)}
        canGoBack={reopened}
      />
    </>
  );
}

type SenderFormProps = { order: Order; payment: Prepaid; reported: string | undefined; onDone: () => void; canGoBack: boolean };

function SenderForm({ order, payment, reported, onDone, canGoBack }: SenderFormProps) {
  const reportTransfer = useMutation(api.orders.reportTransfer);
  const ownNumber = payment.method === "wallet" ? order.customerPhone : "";
  const [own, setOwn] = useState(ownNumber !== "" && (reported === undefined || reported === ownNumber));
  const [other, setOther] = useState(reported === ownNumber ? "" : (reported ?? ""));
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const sender = own ? ownNumber : other;

  async function submit() {
    if (sending || sender.trim() === "") return;
    setError(null);
    setSending(true);
    try {
      await reportTransfer({ orderId: order._id, sender });
      haptics.success();
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.card}>
      <AppText variant="subtitle">حوّلت منين؟</AppText>
      {ownNumber ? (
        <View style={styles.options} accessibilityRole="radiogroup">
          <OptionRow title="من رقمي" note={ownNumber} selected={own} onPress={() => setOwn(true)} />
          <OptionRow title="من رقم تاني" selected={!own} onPress={() => setOwn(false)} />
        </View>
      ) : null}
      {own ? null : (
        <TextField
          label={payment.method === "wallet" ? "الرقم اللي حوّلت منه" : "عنوان إنستاباي بتاعك"}
          placeholder={payment.method === "wallet" ? "01xxxxxxxxx" : "name@instapay"}
          keyboardType={payment.method === "wallet" ? "phone-pad" : "email-address"}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={60}
          value={other}
          onChangeText={setOther}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
        />
      )}
      {error ? <AppText tone="danger">{error}</AppText> : null}
      <Button
        label={payment.transfer.state === "sent" ? "احفظ التعديل" : "حوّلت الفلوس"}
        loading={sending}
        disabled={sender.trim() === ""}
        onPress={() => void submit()}
      />
      {canGoBack ? <Button kind="secondary" label="رجوع" disabled={sending} onPress={onDone} /> : null}
    </View>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
      <AppText variant="subtitle" tone="primaryInk" style={styles.bold}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { ...card, gap: space.md, padding: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  flex: { flex: 1 },
  options: { gap: space.sm },
  divider: { height: 1, backgroundColor: colors.border },
  notFound: { padding: space.lg, borderRadius: radius.md, backgroundColor: colors.dangerSoft },
  textButton: { minHeight: 44, justifyContent: "center" },
  bold: { fontFamily: fonts.bold },
  pressed: { opacity: 0.6 },
});
