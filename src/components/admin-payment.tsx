import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Order } from "@/convex/lib/orders";
import {
  arrivals,
  arrivedTotal,
  leftToTransfer,
  methodNames,
  refundDue,
  refundTargets,
  roundMoney,
  type OrderPayment,
  type Prepaid,
} from "@/convex/lib/payment";
import { confirm } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { cairoFormat } from "@/lib/cairo-time";
import { cleanNumber } from "@/lib/number-input";
import { accountLabels, methodIcons } from "@/lib/payment";
import { card, colors, formatPrice, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";
import { Pill, type PillTone } from "./pill";
import { CopyRow } from "./receiving-account";
import { TextField } from "./text-field";

const timeFormat = cairoFormat({ day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

const transferPills = {
  awaiting: { label: "مستني التحويل", tone: "muted" },
  sent: { label: "راجع التحويل", tone: "warning" },
  not_found: { label: "التحويل موصلش", tone: "danger" },
  received: { label: "مدفوع", tone: "success" },
} as const satisfies Record<string, { label: string; tone: PillTone }>;

export function PrepaidPill({ order }: { order: Order }) {
  const { payment } = order;
  if (payment.timing === "door") return null;
  const due = refundDue(order);
  if (due > 0) return <Pill label={`رجّع ${formatPrice(due)}`} tone="danger" />;
  const ended = order.status === "cancelled" || order.status === "returned";
  if (ended && payment.transfer.state !== "sent") return null;
  if (payment.transfer.state === "awaiting" && arrivals(payment).length > 0) {
    return <Pill label={`ناقص ${formatPrice(leftToTransfer(payment, order.total))}`} tone="muted" />;
  }
  return <Pill {...transferPills[payment.transfer.state]} />;
}

export function AdminPayment({ order }: { order: Order }) {
  const { payment } = order;
  if (payment.timing === "door") return <DoorPayment order={order} payment={payment} />;
  return <PrepaidPayment order={order} payment={payment} />;
}

function DoorPayment({ order, payment }: { order: Order; payment: Extract<OrderPayment, { timing: "door" }> }) {
  if (order.status === "cancelled" || order.status === "returned") return null;
  const method = payment.paidBy ?? payment.method;
  return (
    <View style={[styles.card, styles.row]}>
      <Ionicons name={methodIcons[method]} size={22} color={colors.primary} />
      <View style={styles.flex}>
        <AppText variant="subtitle">
          {order.status === "delivered" ? `اتدفع ${formatPrice(order.total)}` : `${formatPrice(order.total)} عند الاستلام`}
        </AppText>
        <AppText variant="caption" tone="mutedInk">
          {methodNames[method]}
        </AppText>
      </View>
    </View>
  );
}

function PrepaidPayment({ order, payment }: { order: Order; payment: Prepaid }) {
  const reviewTransfer = useMutation(api.admin.reviewTransfer);
  const recordTransfer = useMutation(api.admin.recordTransfer);
  const recordRefund = useMutation(api.admin.recordRefund);
  const [busy, setBusy] = useState<"received" | "missing" | "refund" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recordingFrom, setRecordingFrom] = useState<string | null>(null);
  const { transfer, method, refunded } = payment;
  const due = refundDue(order);
  const arrived = arrivedTotal(payment);
  const received = arrivals(payment);
  const targets = refundTargets({ ...order, payment });
  const ended = order.status === "cancelled" || order.status === "returned";
  const canRecord = transfer.state === "received" ? ended || order.removedShops.length > 0 : transfer.state !== "sent";
  const version = `${transfer.state === "awaiting" ? "" : transfer.at}-${arrived}`;
  const recording = canRecord && recordingFrom === version;
  const short = order.status === "created" && arrived > 0;
  const onlySender =
    transfer.state === "awaiting" || received.length > (transfer.state === "received" ? 1 : 0) ? null : transfer.sender;

  async function run(action: NonNullable<typeof busy>, work: () => Promise<unknown>) {
    setError(null);
    setBusy(action);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function refund() {
    const sure = await confirm({
      title: `رجّعت ${formatPrice(due)}؟`,
      message: `حوّل ${targets.map((t) => `${formatPrice(t.amount)} لـ${t.sender}`).join(" و")} على ${methodNames[method]} الأول، والعميل هيوصله إشعار.`,
      confirmLabel: "رجّعت الفلوس",
      kind: "primary",
    });
    if (sure) await run("refund", () => recordRefund({ orderId: order._id, amount: due }));
  }

  return (
    <View style={styles.card}>
      <View style={[styles.row, styles.between]}>
        <AppText variant="subtitle">الدفع المقدم</AppText>
        <PrepaidPill order={order} />
      </View>
      <View style={styles.row}>
        <Ionicons name={methodIcons[method]} size={22} color={colors.primary} />
        <View style={styles.flex}>
          <AppText variant="title">
            {short ? `ناقص ${formatPrice(leftToTransfer(payment, order.total))}` : formatPrice(arrived || order.total)}
          </AppText>
          <AppText variant="caption" tone="mutedInk">
            {methodNames[method]}
            {short ? ` · من إجمالي ${formatPrice(order.total)}` : ""}
            {onlySender ? ` · من ${onlySender}` : ""}
            {onlySender && onlySender === order.customerPhone ? " · رقم العميل" : ""}
          </AppText>
          {onlySender === null
            ? received.map(({ sender: from, amount }, index) => (
                <AppText key={index} variant="caption" tone="mutedInk">
                  وصل {formatPrice(amount)} من {from}
                </AppText>
              ))
            : null}
          {transfer.state === "sent" ? (
            <AppText variant="caption" tone="mutedInk">
              قال إنه حوّل {onlySender === null ? `من ${transfer.sender} · ` : ""}
              {timeFormat(transfer.at)}
            </AppText>
          ) : null}
          {transfer.state === "not_found" && onlySender === null ? (
            <AppText variant="caption" tone="mutedInk">
              موصلش تحويل من {transfer.sender}
            </AppText>
          ) : null}
        </View>
      </View>

      {order.status === "created" && canRecord && !recording ? (
        <AppText variant="caption" tone="mutedInk">
          الطلب هيتأكد لما العميل يحوّل {short ? "الباقي " : ""}وتراجع إن الفلوس وصلت
        </AppText>
      ) : null}
      {transfer.state === "sent" ? (
        <>
          <ArrivalForm
            key={transfer.at}
            order={order}
            payment={payment}
            saving={busy === "received"}
            disabled={busy !== null}
            onArrived={(amount) =>
              void run("received", () =>
                reviewTransfer({ orderId: order._id, arrived: amount, reportedAt: transfer.at, arrivedBefore: arrived }),
              )
            }
          />
          <Button
            kind="danger"
            label="موصلتش"
            busy={busy === "missing" && "بنبلغ العميل"}
            disabled={busy !== null}
            onPress={() =>
              void run("missing", () =>
                reviewTransfer({ orderId: order._id, arrived: null, reportedAt: transfer.at, arrivedBefore: arrived }),
              )
            }
          />
        </>
      ) : null}
      {transfer.state === "received" && !recording && (order.status === "confirmed" || order.status === "with_driver") ? (
        <AppText variant="subtitle" tone="successInk">
          متاخدش فلوس من العميل
        </AppText>
      ) : null}
      {refunded > 0 ? (
        <AppText variant="caption" tone="mutedInk">
          رجّعنا {formatPrice(refunded)}
        </AppText>
      ) : null}
      {due > 0 && !recording ? (
        <>
          <View style={styles.divider} />
          <AppText variant="subtitle">رجّع الفلوس دي للعميل</AppText>
          {targets.map(({ sender: to, amount }, index) => (
            <View key={to} style={styles.target}>
              {targets.length > 1 ? (
                <AppText variant="caption" tone="mutedInk">
                  تحويل {index + 1} من {targets.length}
                </AppText>
              ) : null}
              <CopyRow label="المبلغ" value={formatPrice(amount)} copied={String(amount)} />
              <CopyRow label={accountLabels[method]} value={to} copied={to} />
            </View>
          ))}
          <Button label="رجّعت الفلوس" busy={busy === "refund" && "بنسجل"} disabled={busy !== null} onPress={() => void refund()} />
        </>
      ) : null}
      {canRecord && !recording ? (
        <Button
          kind="secondary"
          label={arrived > 0 ? "سجّل تحويل تاني وصلك" : "سجّل تحويل وصلك"}
          disabled={busy !== null}
          onPress={() => setRecordingFrom(version)}
        />
      ) : null}
      {recording ? (
        <>
          <ArrivalForm
            key={method}
            asksSender
            order={order}
            payment={payment}
            saving={busy === "received"}
            disabled={busy !== null}
            onArrived={(amount, from) =>
              void run("received", () =>
                recordTransfer({ orderId: order._id, method, sender: from, arrived: amount, arrivedBefore: arrived }),
              )
            }
          />
          <Button kind="secondary" label="رجوع" disabled={busy !== null} onPress={() => setRecordingFrom(null)} />
        </>
      ) : null}
      {error ? <AppText tone="danger">{error}</AppText> : null}
    </View>
  );
}

type ArrivalFormProps = {
  order: Order;
  payment: Prepaid;
  asksSender?: boolean;
  saving: boolean;
  disabled: boolean;
  onArrived: (amount: number, sender: string) => void;
};

function ArrivalForm({ order, payment, asksSender = false, saving, disabled, onArrived }: ArrivalFormProps) {
  const { method, transfer } = payment;
  const left = leftToTransfer(payment, order.total);
  const totalChanged = order.removedShops.length > 0;
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const [sender, setSender] = useState(
    transfer.state === "awaiting"
      ? (arrivals(payment).at(-1)?.sender ?? (method === "wallet" ? order.customerPhone : ""))
      : transfer.sender,
  );
  const amount = typedAmount ?? (totalChanged || left <= 0 ? "" : String(left));
  const arrived = roundMoney(Number(amount));
  const before = arrivedTotal(payment);
  const waiting = order.status === "created";
  const missing = waiting && arrived > 0 ? roundMoney(left - arrived) : 0;

  async function submit() {
    if (missing > 0) {
      const sure = await confirm({
        title: `وصل ${formatPrice(arrived)} بس؟`,
        message: `هنطلب من العميل يحوّل الباقي ${formatPrice(missing)}، والطلب هيتأكد لما يوصل.`,
        confirmLabel: "اطلب الباقي",
        kind: "primary",
      });
      if (!sure) return;
    } else if (!waiting && before > 0) {
      const sure = await confirm({
        title: `وصل ${formatPrice(arrived)} كمان؟`,
        message: `هيتضافوا على ${formatPrice(before)} اللي اتسجلوا قبل كده، وهيظهروا في الفلوس اللي هترجعها.`,
        confirmLabel: "سجّل التحويل",
        kind: "primary",
      });
      if (!sure) return;
    }
    onArrived(arrived, sender);
  }

  return (
    <>
      <View style={styles.field}>
        <TextField
          label="المبلغ اللي وصلك (ج.م)"
          keyboardType="decimal-pad"
          value={amount}
          onChangeText={(text) => setTypedAmount(cleanNumber(text))}
        />
        {missing < 0 ? (
          <AppText variant="caption" tone="warningInk">
            زيادة {formatPrice(-missing)} عن الطلب، هترجعهم بعد ما تأكد
          </AppText>
        ) : totalChanged ? (
          <AppText variant="caption" tone="warningInk">
            الإجمالي قل بعد ما اتشال محل. اكتب المبلغ زي ما هو في رسالة التحويل.
          </AppText>
        ) : null}
      </View>
      {asksSender ? (
        <View style={styles.field}>
          <TextField
            label={method === "wallet" ? "الرقم اللي حوّل منه" : "عنوان إنستاباي اللي حوّل منه"}
            placeholder={method === "wallet" ? "01xxxxxxxxx" : "name@instapay"}
            keyboardType={method === "wallet" ? "phone-pad" : "email-address"}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={60}
            value={sender}
            onChangeText={setSender}
          />
          <AppText variant="caption" tone="mutedInk">
            اتأكد إنه زي اللي مكتوب في رسالة التحويل
          </AppText>
        </View>
      ) : null}
      <Button
        label={missing > 0 ? `وصل ${formatPrice(arrived)} بس، اطلب الباقي` : waiting ? "الفلوس وصلت، أكد الطلب" : "الفلوس وصلت"}
        busy={saving && "بنسجل"}
        disabled={disabled || !(arrived > 0) || (asksSender && sender.trim() === "")}
        onPress={() => void submit()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: { ...card, gap: space.md, padding: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  field: { gap: space.xs },
  target: { gap: space.sm },
  between: { justifyContent: "space-between" },
  flex: { flex: 1 },
  divider: { height: 1, backgroundColor: colors.border },
});
