import { Stack } from "expo-router";
import { StyleSheet, View } from "react-native";
import { OrderSteps } from "@/components/order-status";
import { Placeholder, Skeleton, SkeletonCard, SkeletonPair } from "@/components/skeleton";
import { orderCode } from "@/lib/order-code";
import { radius, space } from "@/theme";
import { ChatScreen } from "./chat-screen";
import { specialSteps } from "./special-status";

const BUBBLES = [
  { side: "customer", width: "62%", height: 44 },
  { side: "customer", width: "44%", height: 44 },
  { side: "staff", width: "70%", height: 68 },
  { side: "customer", width: "36%", height: 44 },
] as const;

/** The shape of a special order's chat while it loads. */
export function ChatSkeleton({ orderId, viewer }: { orderId: string; viewer: "customer" | "staff" }) {
  return (
    <ChatScreen
      bar={
        <Placeholder style={styles.bar}>
          {viewer === "customer" ? (
            <>
              <OrderSteps steps={specialSteps} />
              <View style={styles.lines}>
                <Skeleton width="50%" height={16} />
                <Skeleton width="36%" height={20} />
              </View>
            </>
          ) : (
            <>
              <SkeletonPair end={96} endHeight={24} />
              <View style={styles.actions}>
                <Skeleton width={150} height={44} />
                <Skeleton width={80} height={44} />
              </View>
            </>
          )}
        </Placeholder>
      }
      footer={
        <Placeholder style={styles.footer}>
          <Skeleton height={48} radius={radius.xl} />
        </Placeholder>
      }>
      <Stack.Screen options={{ title: `طلب خاص ${orderCode(orderId)}` }} />
      <Placeholder style={styles.thread}>
        {viewer === "customer" ? (
          <Skeleton width="70%" height={44} radius={radius.md} style={styles.address} />
        ) : (
          <SkeletonCard>
            <Skeleton width="80%" height={18} />
            <Skeleton width="50%" height={16} />
          </SkeletonCard>
        )}
        {BUBBLES.map(({ side, width, height }, i) => (
          <Skeleton key={i} width={width} height={height} radius={radius.lg} style={viewer === side ? styles.own : styles.other} />
        ))}
      </Placeholder>
    </ChatScreen>
  );
}

const styles = StyleSheet.create({
  bar: { gap: space.sm },
  lines: { gap: space.sm, paddingVertical: space.xs },
  footer: { padding: space.md },
  thread: { gap: space.sm },
  actions: { flexDirection: "row", gap: space.sm },
  own: { alignSelf: "flex-end" },
  other: { alignSelf: "flex-start" },
  address: { alignSelf: "center" },
});
