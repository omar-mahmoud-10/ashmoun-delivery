import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { router, Stack, useFocusEffect, useIsFocused, useNavigation } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { pinnedOutside } from "@/convex/lib/deliveryArea";
import { shopNames } from "@/convex/lib/orders";
import { offeredTransfers, type PaymentMethod } from "@/convex/lib/payment";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { DishNote } from "@/components/dish-note";
import { FormScreen } from "@/components/form-screen";
import { PaymentPicker } from "@/components/payment-picker";
import { PriceSummary } from "@/components/price-summary";
import { FadeInView, Placeholder, Skeleton, SkeletonCard, SkeletonLine, SkeletonPair, SkeletonRow, useWaited } from "@/components/skeleton";
import { cartProblem, cartShops, pricedLines, useCart, useCartQuote } from "@/lib/cart";
import { errorMessage } from "@/lib/errors";
import { useOffline } from "@/lib/offline";
import { isPending, NOT_ARRIVED, sendOrder, STILL_CHECKING, useOrderAttempts } from "@/lib/order-attempt";
import { paymentFor } from "@/lib/payment";
import { cartPlaced } from "@/lib/placed-order";
import { useSendNow } from "@/lib/send-now";
import { showToast } from "@/lib/toast";
import { useNow } from "@/lib/use-now";
import { card, colors, formatPrice, radius, space } from "@/theme";

const DOUBLE_TAP_MS = 700;

export default function Checkout() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const lines = useCart((s) => s.lines);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const addresses = useQuery(api.addresses.mine, isAuthenticated ? {} : "skip");
  const waited = useWaited(isLoading || (isAuthenticated && (me === undefined || addresses === undefined)));
  const hasCart = lines.length > 0;
  const needsSignIn = hasCart && !isLoading && (!isAuthenticated || (me !== undefined && !me?.name));
  const signInOpened = useRef(false);
  const focused = useIsFocused();
  const needsAddress = hasCart && isAuthenticated && Boolean(me?.name) && addresses?.length === 0;
  const addressOpened = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (useCart.getState().lines.length === 0) router.dismissTo("/cart");
    }, []),
  );

  useEffect(() => {
    if (!needsSignIn || signInOpened.current) return;
    signInOpened.current = true;
    openSignIn();
  }, [needsSignIn]);

  useEffect(() => {
    if (addresses?.length) addressOpened.current = true;
    if (!focused || !needsAddress || addressOpened.current) return;
    addressOpened.current = true;
    openAddress();
  }, [focused, needsAddress, addresses?.length]);

  if (!hasCart || isLoading || (isAuthenticated && me === undefined)) return <Loading />;
  const signedIn = isAuthenticated && Boolean(me?.name);
  if (signedIn && addresses === undefined) return <Loading />;
  return <FadeInView when={waited}>{signedIn ? <Review address={addresses?.[0]} /> : <SignInStep />}</FadeInView>;
}

function Loading() {
  return (
    <FormScreen footer={<Placeholder><Skeleton height={50} radius={radius.md} /></Placeholder>}>
      <Stack.Screen options={{ title: "إتمام الطلب" }} />
      <Placeholder style={styles.loading}>
        <SkeletonCard>
          <SkeletonRow mark={24} />
        </SkeletonCard>
        <SkeletonCard>
          <SkeletonRow mark={24} />
        </SkeletonCard>
        <SkeletonCard>
          <SkeletonLine variant="subtitle" width="60%" />
          <Skeleton height={72} radius={radius.md} />
          <Skeleton height={72} radius={radius.md} />
        </SkeletonCard>
        <SkeletonCard>
          <SkeletonLine variant="subtitle" width="45%" />
        </SkeletonCard>
        <SkeletonCard style={styles.summarySkeleton}>
          <SkeletonPair />
          <SkeletonPair />
          <SkeletonPair end={88} endHeight={24} />
        </SkeletonCard>
      </Placeholder>
    </FormScreen>
  );
}

const openSignIn = () => router.push({ pathname: "/sign-in", params: { from: "checkout" } });
const openAddress = () => router.push({ pathname: "/address-new", params: { from: "checkout" } });
const openNote = () => router.push("/checkout-note");

function SignInStep() {
  const { isAuthenticated } = useConvexAuth();
  const lines = useCart((s) => s.lines);
  const quote = useCartQuote();
  const priced = quote?.kind === "ok" ? quote : undefined;
  const payBy =
    priced === undefined || (!priced.payment.prepaid && offeredTransfers(priced.payment).length === 0)
      ? "كاش للمندوب"
      : priced.payment.prepaid
        ? "تحويل بعد الطلب"
        : "كاش أو تحويل";

  return (
    <FormScreen footer={<Button label={isAuthenticated ? "اكتب اسمك وكمل" : "ادخل وكمل الطلب"} onPress={openSignIn} />}>
      <View style={styles.card}>
        <View style={styles.label}>
          <Ionicons name="storefront" size={20} color={colors.primary} />
          <AppText variant="subtitle">{shopNames(cartShops(lines).map((g) => g.shop))}</AppText>
        </View>
        {lines.map((line, index) => (
          <View key={line.key} style={styles.line}>
            <AppText style={styles.flex} numberOfLines={1}>
              <AppText tone="primaryInk">{line.quantity}× </AppText>
              {line.name}
            </AppText>
            <AppText tone="mutedInk">{formatPrice((priced?.unitPrices[index] ?? line.unitPrice) * line.quantity)}</AppText>
          </View>
        ))}
      </View>
      <PriceSummary
        subtotal={priced?.subtotal}
        deliveryFee={priced?.deliveryFee}
        extraShops={priced ? { count: priced.shops.length - 1, fee: priced.extraShopsFee } : undefined}
      />
      <Pressable
        accessibilityRole="button"
        onPress={openSignIn}
        style={({ pressed }) => [styles.card, styles.payment, pressed && styles.pressed]}>
        <Ionicons name="location" size={22} color={colors.primary} />
        <View style={styles.flex}>
          <AppText variant="subtitle">التوصيل لفين؟</AppText>
          <AppText variant="caption" tone="muted">
            اختار العنوان بعد الدخول
          </AppText>
        </View>
        <Ionicons name="chevron-back" size={18} color={colors.faint} />
      </Pressable>
      <View style={[styles.card, styles.payment]}>
        <Ionicons name="cash" size={22} color={colors.primary} />
        <View>
          <AppText variant="subtitle">{priced?.payment.prepaid ? "الدفع مقدم" : "الدفع عند الاستلام"}</AppText>
          <AppText variant="caption" tone="muted">
            {payBy}
          </AppText>
        </View>
      </View>
    </FormScreen>
  );
}

function Review({ address }: { address: Doc<"addresses"> | undefined }) {
  const { lines, note } = useCart();
  const sendNow = useSendNow();
  const offline = useOffline();
  const attempt = useOrderAttempts((s) => s.cart);
  const pending = isPending(attempt);
  const navigation = useNavigation();
  const quote = useCartQuote();
  const priced = pricedLines(quote);
  const outside = address !== undefined && pinnedOutside(address);
  const problem = cartProblem(quote, useNow()) ?? (outside ? "عنوانك بره منطقة التوصيل، اختار عنوان تاني" : null);
  const [error, setError] = useState<string | null>(null);
  const [triedOffline, setTriedOffline] = useState(false);
  const total = priced?.total;
  const [picked, setPicked] = useState<PaymentMethod | null>(null);
  const payment = priced ? paymentFor(priced.payment, picked) : null;
  const notedLines = lines.filter((l) => l.note);

  const ready = useRef(false);
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        ready.current = true;
      }, DOUBLE_TAP_MS);
      return () => {
        clearTimeout(timer);
        ready.current = false;
      };
    }, []),
  );

  async function submit() {
    if (!ready.current || address === undefined || priced === undefined || payment === null || problem !== null || pending) return;
    setError(null);
    setTriedOffline(offline);
    if (offline) return;
    const items = lines.map((l) => ({ productId: l.productId, quantity: l.quantity, selections: l.selections, note: l.note }));
    const order = { addressId: address._id, note, items, expectedTotal: priced.total, payment };
    try {
      const orderId = await sendOrder("cart", (key) =>
        sendNow().mutation(api.orders.place, { ...order, key }),
      );
      const shops = priced.shops.length > 1 ? "للمحلات" : "للمحل";
      cartPlaced(orderId, {
        atCheckout: navigation.isFocused(),
        message: payment.timing === "door" ? `طلبك وصل ${shops}` : undefined,
      });
    } catch (e) {
      if (e instanceof ConvexError) setError(errorMessage(e));
    }
  }

  const danger =
    problem ??
    (triedOffline && offline ? "مفيش إنترنت، طلبك لسه ماتبعتش. أكده لما النت يرجع" : null) ??
    (attempt?.state === "missing" ? NOT_ARRIVED : error);

  return (
    <FormScreen
      footer={
        <>
          {attempt?.state === "unconfirmed" ? (
            <AppText tone="mutedInk">{STILL_CHECKING}</AppText>
          ) : danger ? (
            <AppText tone="danger">{danger}</AppText>
          ) : triedOffline ? (
            <AppText tone="mutedInk">النت رجع، أكد طلبك</AppText>
          ) : null}
          {quote?.kind === "invalid" && !pending ? (
            <Button label="عدل السلة" onPress={() => router.dismissTo("/cart")} />
          ) : address ? (
            <Button
              label={
                total === undefined
                  ? "تأكيد الطلب"
                  : payment?.timing === "prepaid"
                    ? `اطلب وحوّل ${formatPrice(total)}`
                    : `تأكيد الطلب · ${formatPrice(total)}`
              }
              busy={pending && "بنبعت طلبك"}
              disabled={total === undefined || payment === null || problem !== null}
              onPress={submit}
            />
          ) : (
            <Button label="ضيف العنوان وكمل" onPress={openAddress} />
          )}
        </>
      }>
      {address ? (
        <View style={[styles.card, styles.addressCard, outside && styles.addressOutside]}>
          <Ionicons name="location" size={22} color={colors.primary} />
          <View style={styles.flex}>
            <AppText variant="caption" tone="muted">
              التوصيل إلى
            </AppText>
            <AppText variant="subtitle">{address.street}</AppText>
          </View>
          {pending ? null : (
            <Pressable accessibilityRole="button" onPress={() => router.push("/addresses")} hitSlop={8} style={({ pressed }) => [styles.change, pressed && styles.pressed]}>
              <AppText variant="subtitle" tone="primaryInk">
                تغيير
              </AppText>
            </Pressable>
          )}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={openAddress}
          style={({ pressed }) => [styles.card, styles.payment, styles.emptyAddress, pressed && styles.pressed]}>
          <Ionicons name="location" size={22} color={colors.primary} />
          <AppText variant="subtitle" tone="primaryInk" style={styles.flex}>
            ضيف عنوان التوصيل
          </AppText>
          <Ionicons name="add" size={22} color={colors.primaryInk} />
        </Pressable>
      )}

      <View style={[styles.card, styles.payment]}>
        <Ionicons name="time" size={22} color={colors.primary} />
        <View>
          <AppText variant="caption" tone="muted">
            الوقت المتوقع
          </AppText>
          <AppText variant="subtitle">{priced ? `حوالي ${priced.etaMinutes} دقيقة من تأكيد الطلب` : "..."}</AppText>
        </View>
      </View>

      {priced && priced.payment.transfers.length > 0 ? (
        <PaymentPicker options={priced.payment} choice={payment} onPick={setPicked} />
      ) : (
        <View style={[styles.card, styles.payment]}>
          <Ionicons name="cash" size={22} color={colors.primary} />
          <View>
            <AppText variant="caption" tone="muted">
              الدفع
            </AppText>
            <AppText variant="subtitle">{priced ? "كاش عند الاستلام" : "..."}</AppText>
          </View>
        </View>
      )}

      <NoteCard disabled={pending} />

      {notedLines.length > 0 ? (
        <View style={styles.card}>
          <AppText variant="subtitle">ملاحظات الأصناف</AppText>
          {notedLines.map((line) => (
            <View key={line.key}>
              <AppText variant="caption">
                {line.quantity}× {line.name}
              </AppText>
              <DishNote note={line.note} />
            </View>
          ))}
        </View>
      ) : null}

      <PriceSummary
        subtotal={priced?.subtotal}
        deliveryFee={priced?.deliveryFee}
        extraShops={priced ? { count: priced.shops.length - 1, fee: priced.extraShopsFee } : undefined}
      />
    </FormScreen>
  );
}

function clearNote() {
  const { note, setNote } = useCart.getState();
  setNote("");
  showToast({
    message: "اتمسحت الملاحظة",
    icon: "trash",
    action: {
      label: "تراجع",
      onPress: () => {
        const cart = useCart.getState();
        if (cart.lines.length > 0 && !cart.note) setNote(note);
      },
    },
  });
}

function NoteCard({ disabled }: { disabled: boolean }) {
  const note = useCart((s) => s.note).replace(/\s+/g, " ").trim();

  return (
    <View style={[styles.card, styles.noteCard]}>
      <Pressable accessibilityRole="button" disabled={disabled} onPress={openNote} style={({ pressed }) => [styles.note, pressed && styles.pressed]}>
        <Ionicons name="chatbox-ellipses" size={22} color={colors.primary} />
        {note ? (
          <View style={styles.flex}>
            <AppText variant="caption" tone="muted">
              ملاحظة للتوصيل
            </AppText>
            <AppText variant="subtitle" numberOfLines={2}>
              {note}
            </AppText>
          </View>
        ) : (
          <>
            <AppText variant="subtitle" tone={disabled ? "muted" : "primaryInk"} style={styles.flex}>
              ضيف ملاحظة للتوصيل
            </AppText>
            {disabled ? null : <Ionicons name="add" size={22} color={colors.primaryInk} />}
          </>
        )}
      </Pressable>
      {note && !disabled ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="امسح الملاحظة"
          onPress={clearNote}
          style={({ pressed }) => [styles.removeNote, pressed && styles.pressed]}>
          <Ionicons name="close" size={22} color={colors.mutedInk} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { gap: space.lg },
  summarySkeleton: { gap: space.sm },
  flex: { flex: 1 },
  card: { ...card, gap: space.md, padding: space.lg },
  addressCard: { flexDirection: "row", alignItems: "flex-start", borderColor: colors.primary },
  addressOutside: { borderColor: colors.danger },
  emptyAddress: { borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.primary, backgroundColor: colors.primarySoft },
  payment: { flexDirection: "row", alignItems: "center" },
  label: { flexDirection: "row", alignItems: "center", gap: space.xs },
  line: { flexDirection: "row", alignItems: "center", gap: space.md },
  change: { minHeight: 44, justifyContent: "center" },
  pressed: { opacity: 0.6 },
  noteCard: { flexDirection: "row", gap: 0, padding: 0 },
  note: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  removeNote: { justifyContent: "center", paddingHorizontal: space.lg },
});
