import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import type { SpecialOrderThread } from "@/convex/lib/specialOrderThread";
import { priceTotal } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { cairoFormat } from "@/lib/cairo-time";
import { openPhoto } from "@/lib/links";
import { colors, fonts, formatPrice, radius, space } from "@/theme";
import { VoiceNote } from "./voice-note";

const clock = cairoFormat({ hour: "numeric", minute: "2-digit" });

type Message = SpecialOrderThread["messages"][number];
type Entry = { kind: "message"; at: number; message: Message } | { kind: "moved"; at: number; move: SpecialOrderThread["history"][number] };

function entriesOf({ messages, history }: SpecialOrderThread): Entry[] {
  return [
    ...messages.map((message) => ({ kind: "message" as const, at: message.at, message })),
    ...history.map((move) => ({ kind: "moved" as const, at: move.at, move })),
  ].sort((a, b) => a.at - b.at);
}

type Viewer = "customer" | "staff";

/** A request's messages in order, with lines for what happened to it in between. `viewer` is the side whose bubbles are their own. */
export function Thread({ order, viewer }: { order: SpecialOrderThread; viewer: Viewer }) {
  const [activeVoice, setActiveVoice] = useState<Message["_id"] | null>(null);
  return entriesOf(order).map((entry) => {
    if (entry.kind === "moved") return <Moved key={entry.move.status} order={order} move={entry.move} viewer={viewer} />;
    const { message } = entry;
    return (
      <Bubble key={message._id} own={message.from === viewer} at={message.at}>
        <Content message={message} voiceActive={activeVoice === message._id} onVoice={() => setActiveVoice(message._id)} />
      </Bubble>
    );
  });
}

export function Bubble({ own, at, children }: { own: boolean; at?: number; children: ReactNode }) {
  return (
    <View style={[styles.bubble, own ? styles.own : styles.other]}>
      {children}
      {at === undefined ? null : (
        <AppText variant="caption" tone="mutedInk" style={styles.time}>
          {clock(at)}
        </AppText>
      )}
    </View>
  );
}

export function SystemLine({ children }: { children: ReactNode }) {
  return (
    <View style={styles.system}>
      <AppText variant="caption" tone="mutedInk" style={styles.systemText}>
        {children}
      </AppText>
    </View>
  );
}

const LINK = /(https?:\/\/(?:\([^\s()]*\)|[^\s()])*(?:\([^\s()]*\)|[^\s().,:;!?\]"'،؛؟»]))/gi;

function ChatLink({ url }: { url: string }) {
  return (
    <AppText accessibilityRole="link" tone="primaryInk" style={styles.link} onPress={() => void Linking.openURL(url)}>
      {url}
    </AppText>
  );
}

function Content({ message: { content }, voiceActive, onVoice }: { message: Message; voiceActive: boolean; onVoice: () => void }) {
  switch (content.kind) {
    case "text":
      return (
        <AppText selectable>
          {content.text.split(LINK).map((part, index) => (index % 2 === 0 ? part : <ChatLink key={index} url={part} />))}
        </AppText>
      );
    case "photos":
      return (
        <View style={styles.photos}>
          {content.urls.map((url) => (
            <Pressable key={url} accessibilityRole="imagebutton" accessibilityLabel="افتح الصورة" onPress={() => openPhoto(url)}>
              <Image source={url} contentFit="cover" transition={150} style={content.urls.length === 1 ? styles.photo : styles.smallPhoto} />
            </Pressable>
          ))}
        </View>
      );
    case "voice":
      return content.url === null ? (
        <AppText tone="muted">التسجيل مش موجود</AppText>
      ) : (
        <VoiceNote url={content.url} seconds={content.seconds} active={voiceActive} onActivate={onVoice} />
      );
    default: {
      const _exhaustive: never = content;
      return _exhaustive;
    }
  }
}

type MovedProps = { order: SpecialOrderThread; move: SpecialOrderThread["history"][number]; viewer: Viewer };

function Moved({ order, move: { status, at }, viewer }: MovedProps) {
  switch (status) {
    case "created":
      return <SystemLine>الطلب اتبعت {clock(at)}</SystemLine>;
    case "confirmed":
      return (
        <SystemLine>
          {order.driver ? `${order.driver.name} رايح يشتري الطلب` : "المندوب رايح يشتري الطلب"} · {clock(at)}
        </SystemLine>
      );
    case "with_driver":
      return (
        <>
          <SystemLine>
            السعر اتحدد {clock(at)}
            {order.price ? ` · يوصل ${clock(at + order.price.etaMinutes * 60_000)}` : ""}
          </SystemLine>
          <PriceCard order={order} own={viewer === "staff"} />
        </>
      );
    case "delivered":
      return <SystemLine>الطلب وصل {clock(at)}</SystemLine>;
    case "returned":
      return <SystemLine>الطلب رجع {clock(at)}</SystemLine>;
    case "cancelled":
      return <SystemLine>الطلب اتلغى {clock(at)}</SystemLine>;
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function PriceCard({ order: { price, receiptUrl }, own }: { order: SpecialOrderThread; own: boolean }) {
  if (price === undefined) return null;
  return (
    <View style={[styles.bubble, own ? styles.own : styles.other, styles.price]}>
      <PriceRow label="المشتريات" value={formatPrice(price.purchases)} />
      <PriceRow label="التوصيل" value={formatPrice(price.deliveryFee)} />
      <View style={styles.total}>
        <PriceRow label="الإجمالي" value={formatPrice(priceTotal(price))} strong />
      </View>
      {receiptUrl === null ? null : (
        <Pressable accessibilityRole="link" onPress={() => openPhoto(receiptUrl)} style={({ pressed }) => [styles.receipt, pressed && styles.pressed]}>
          <Ionicons name="receipt" size={18} color={colors.primaryInk} />
          <AppText variant="caption" tone="primaryInk" style={styles.bold}>
            شوف الفاتورة
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

function PriceRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.priceRow}>
      <AppText style={strong && styles.bold}>{label}</AppText>
      <AppText style={strong && styles.bold}>{value}</AppText>
    </View>
  );
}

// react-native-web reads a logical corner as left-to-right whatever the page's direction.
const tail =
  Platform.OS === "web"
    ? { end: { borderBottomLeftRadius: 4 }, start: { borderBottomRightRadius: 4 } }
    : { end: { borderBottomEndRadius: 4 }, start: { borderBottomStartRadius: 4 } };

const styles = StyleSheet.create({
  bubble: { maxWidth: "82%", gap: 2, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.lg, borderWidth: 1 },
  own: { alignSelf: "flex-end", ...tail.end, borderColor: "#FBD3BF", backgroundColor: colors.primarySoft },
  other: { alignSelf: "flex-start", ...tail.start, borderColor: colors.border, backgroundColor: colors.surface },
  time: { fontSize: 11, lineHeight: 16 },
  system: { alignSelf: "center", maxWidth: "92%", paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.md, backgroundColor: colors.border },
  systemText: { textAlign: "center" },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: space.xs, maxWidth: 240 },
  photo: { width: 220, height: 220, borderRadius: radius.md, backgroundColor: colors.border },
  smallPhoto: { width: 112, height: 112, borderRadius: radius.sm, backgroundColor: colors.border },
  price: { minWidth: 220, gap: space.xs },
  priceRow: { flexDirection: "row", justifyContent: "space-between", gap: space.lg },
  total: { paddingTop: space.xs, borderTopWidth: 1, borderTopColor: colors.border },
  receipt: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.xs },
  bold: { fontFamily: fonts.bold },
  link: { textDecorationLine: "underline" },
  pressed: { opacity: 0.6 },
});
