import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation } from "convex/react";
import { useState, type ComponentRef, type Ref } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Order } from "@/convex/lib/orders";
import { arrivals, arrivedTotal, leftToTransfer, methodNames, type Prepaid, type TransferMethod } from "@/convex/lib/payment";
import { errorMessage } from "@/lib/errors";
import { haptics } from "@/lib/haptics";
import { card, colors, fonts, formatPrice, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";
import { OptionRow } from "./option-row";
import { ReceivingAccount } from "./receiving-account";
import { TextField } from "./text-field";

type Props = { order: Order; payment: Prepaid; switchTo: TransferMethod[]; formRef: Ref<ComponentRef<typeof View>> };

export function TransferCard({ order, payment, switchTo, formRef }: Props) {
  const [editing, setEditing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const { transfer, method } = payment;
  const arrived = arrivedTotal(payment);
  const cancelled = order.status === "cancelled";
  const left = formatPrice(leftToTransfer(payment, order.total));

  if (transfer.state === "received") return null;

  if (transfer.state === "sent" && !editing) {
    return (
      <View style={styles.card}>
        <View style={styles.row}>
          <Ionicons name="hourglass" size={22} color={colors.warningInk} />
          <View style={styles.flex}>
            <AppText variant="subtitle">بنتأكد إن {left} وصلت</AppText>
            <AppText variant="caption" tone="mutedInk">
              {arrived > 0 ? `وصل ${formatPrice(arrived)} قبل كده. ` : ""}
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
        <AppText variant="subtitle">{arrived > 0 ? "حوّلت الباقي كمان؟" : "حوّلت فلوس للطلب ده؟"}</AppText>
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
            ملقيناش تحويل بـ{left} من {transfer.sender}. راجع الرقم أو المبلغ وابعت تاني.
            {arrived > 0 ? ` الـ${formatPrice(arrived)} اللي وصلت قبل كده متسجلة.` : ""}
          </AppText>
        </View>
      ) : null}
      {arrived > 0 && transfer.state === "awaiting" && !cancelled ? (
        <View style={[styles.short, styles.row]}>
          <Ionicons name="alert-circle" size={22} color={colors.warningInk} />
          <View style={styles.flex}>
            <AppText variant="subtitle" tone="warningInk">
              وصل {formatPrice(arrived)}، ناقص {left}
            </AppText>
            <AppText variant="caption" tone="warningInk">
              حوّل الباقي بس، وهنأكد طلبك أول ما يوصل
            </AppText>
          </View>
        </View>
      ) : null}
      {reopened ? null : (
        <View style={styles.card}>
          <ReceivingAccount
            title={arrived > 0 ? "حوّل الباقي" : "حوّل المبلغ ده"}
            method={method}
            amount={leftToTransfer(payment, order.total)}
          />
          {switchTo.length > 0 ? (
            <ChangeMethod order={order} method={method} switchTo={switchTo} switching={switching} onSwitching={setSwitching} />
          ) : null}
        </View>
      )}
      <SenderForm
        key={`${method}-${arrived}`}
        ref={formRef}
        order={order}
        payment={payment}
        reported={transfer.state === "awaiting" ? arrivals(payment).at(-1)?.sender : transfer.sender}
        onDone={() => setEditing(false)}
        canGoBack={reopened}
        disabled={switching}
      />
    </>
  );
}

type ChangeMethodProps = {
  order: Order;
  method: TransferMethod;
  switchTo: TransferMethod[];
  switching: boolean;
  onSwitching: (switching: boolean) => void;
};

function ChangeMethod({ order, method, switchTo, switching, onSwitching }: ChangeMethodProps) {
  const changeTransferMethod = useMutation(api.orders.changeTransferMethod);
  const [error, setError] = useState<string | null>(null);

  async function change(next: TransferMethod) {
    setError(null);
    onSwitching(true);
    try {
      await changeTransferMethod({ orderId: order._id, method: next });
      haptics.tap();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      onSwitching(false);
    }
  }

  return (
    <>
      {switchTo.map((other) => (
        <TextButton
          key={other}
          label={`حوّل على ${methodNames[other]} بدل ${methodNames[method]}`}
          disabled={switching}
          onPress={() => void change(other)}
        />
      ))}
      {error ? <AppText tone="danger">{error}</AppText> : null}
    </>
  );
}

type SenderFormProps = {
  ref: Ref<ComponentRef<typeof View>>;
  order: Order;
  payment: Prepaid;
  reported: string | undefined;
  onDone: () => void;
  canGoBack: boolean;
  disabled: boolean;
};

function SenderForm({ ref, order, payment, reported, onDone, canGoBack, disabled }: SenderFormProps) {
  const reportTransfer = useMutation(api.orders.reportTransfer);
  const ownNumber = payment.method === "wallet" ? order.customerPhone : "";
  const [own, setOwn] = useState(ownNumber !== "" && (reported === undefined || reported === ownNumber));
  const [other, setOther] = useState(reported === ownNumber ? "" : (reported ?? ""));
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const sender = own ? ownNumber : other;

  async function submit() {
    if (disabled || sending || sender.trim() === "") return;
    setError(null);
    setSending(true);
    try {
      await reportTransfer({ orderId: order._id, sender, arrivedBefore: arrivedTotal(payment) });
      haptics.success();
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <View ref={ref} style={styles.card}>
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
        label={payment.transfer.state === "sent" ? "احفظ التعديل" : arrivedTotal(payment) > 0 ? "حوّلت الباقي" : "حوّلت الفلوس"}
        busy={sending && "بنسجل التحويل"}
        disabled={disabled || sender.trim() === ""}
        onPress={() => void submit()}
      />
      {canGoBack ? <Button kind="secondary" label="رجوع" disabled={sending} onPress={onDone} /> : null}
    </View>
  );
}

function TextButton({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.textButton, (pressed || disabled) && styles.dimmed]}>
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
  short: { padding: space.lg, borderRadius: radius.md, backgroundColor: colors.warningSoft },
  notFound: { padding: space.lg, borderRadius: radius.md, backgroundColor: colors.dangerSoft },
  textButton: { minHeight: 44, justifyContent: "center" },
  bold: { fontFamily: fonts.bold },
  dimmed: { opacity: 0.6 },
});
