import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { router, Stack, useIsFocused, useNavigation } from "expo-router";
import { useEffect, useRef, type ComponentRef } from "react";
import { StyleSheet, View, type TextInput } from "react-native";
import { api } from "@/convex/_generated/api";
import { pinnedOutside } from "@/convex/lib/deliveryArea";
import { MAX_PHOTOS } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { Chip } from "@/components/chip";
import { AddressLine } from "@/components/special/address-line";
import { ChatScreen } from "@/components/special/chat-screen";
import { Composer } from "@/components/special/composer";
import { Bubble } from "@/components/special/thread";
import { errorMessage } from "@/lib/errors";
import { haptics } from "@/lib/haptics";
import { isEmptyDraft, useDraftUpload, useSpecialDraft, useSpecialSending, withoutSent } from "@/lib/special-draft";
import { useSpecialClosed } from "@/lib/special-orders";
import { showToast } from "@/lib/toast";
import { colors, space } from "@/theme";

const examples = [
  { label: "روشتة", start: "محتاج الأدوية اللي في الروشتة: " },
  { label: "طلبات من السوق", start: "محتاج من السوق: " },
  { label: "من محل معين", start: "محتاج من محل " },
] as const;

const openSignIn = () => router.push({ pathname: "/sign-in", params: { from: "checkout" } });
const openNewAddress = () => router.push({ pathname: "/address-new", params: { from: "checkout" } });

export default function NewSpecialOrder() {
  const draft = useSpecialDraft();
  const closed = useSpecialClosed();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const addresses = useQuery(api.addresses.mine, isAuthenticated ? {} : "skip");
  const place = useMutation(api.specialOrders.place);
  const upload = useDraftUpload();
  const { sending } = useSpecialSending();
  const navigation = useNavigation();
  const signingIn = useRef(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const focused = useIsFocused();
  const address = addresses?.[0];
  const loading = isLoading || (isAuthenticated && (me === undefined || addresses === undefined));
  const needsAddress = Boolean(me?.name) && addresses?.length === 0;

  useEffect(() => {
    if (!signingIn.current || !focused || !needsAddress) return;
    signingIn.current = false;
    openNewAddress();
  }, [focused, needsAddress]);

  async function send() {
    if (!isAuthenticated || !me?.name) {
      signingIn.current = true;
      return openSignIn();
    }
    if (needsAddress) return openNewAddress();
    if (address === undefined) return;
    if (pinnedOutside(address)) {
      showToast({ message: "عنوانك بره منطقة التوصيل، اختار عنوان تاني", tone: "error" });
      return router.push("/addresses");
    }
    if (useSpecialSending.getState().sending) return;
    useSpecialSending.setState({ sending: true });
    try {
      const orderId = await place({ addressId: address._id, messages: await upload(draft) });
      haptics.success();
      useSpecialDraft.setState((latest) => withoutSent(latest, draft));
      const thread = { pathname: "/special/[id]", params: { id: orderId } } as const;
      if (navigation.isFocused()) return router.replace(thread);
      showToast({ message: "طلبك اتبعت", icon: "checkmark-circle", action: { label: "افتحه", onPress: () => router.push(thread) } });
    } catch (e) {
      showToast({ message: errorMessage(e, "الطلب ماوصلش، ابعته تاني"), tone: "error" });
    } finally {
      useSpecialSending.setState({ sending: false });
    }
  }

  return (
    <ChatScreen
      bar={
        <View style={styles.notice}>
          <Ionicons name="cash" size={20} color={colors.warningInk} />
          <AppText variant="caption" tone="warningInk" style={styles.grow}>
            السعر بيتحدد بعد الشراء وبتدفعه كاش للمندوب
          </AppText>
        </View>
      }
      footer={
        closed ? (
          <View style={styles.closed} role="alert">
            <Ionicons name="time" size={20} color={colors.dangerInk} />
            <AppText variant="subtitle" tone="dangerInk" style={styles.grow}>
              {closed}
            </AppText>
          </View>
        ) : (
          <Composer
            ref={input}
            draft={draft}
            onChange={useSpecialDraft.setState}
            onSend={() => void send()}
            sending={sending}
            loading={loading}
            photoLimit={MAX_PHOTOS}
            withVoice
          />
        )
      }>
      <Stack.Screen options={{ title: "اطلب أي حاجة" }} />
      {address ? <AddressLine address={address} onChange={() => router.push("/addresses")} /> : null}
      <Bubble own={false}>
        <AppText>أهلًا! قول لنا محتاج إيه، ومنين لو عايزه من محل معين. اكتب أو صوّر أو سجل بصوتك، وإحنا نشتريه ونجيبه لك.</AppText>
      </Bubble>
      {!closed && isEmptyDraft(draft) ? (
        <View style={styles.examples}>
          {examples.map(({ label, start }) => (
            <Chip
              key={label}
              label={label}
              selected={false}
              onPress={() => {
                useSpecialDraft.setState({ text: start });
                input.current?.focus();
              }}
            />
          ))}
        </View>
      ) : null}
    </ChatScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    marginHorizontal: -space.lg,
    marginVertical: -space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.warningSoft,
  },
  examples: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  closed: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.lg, backgroundColor: colors.dangerSoft },
});
