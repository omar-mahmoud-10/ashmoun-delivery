import { Stack } from "expo-router";
import { StyleSheet, View } from "react-native";
import { OrderSteps } from "@/components/order-status";
import { Placeholder, Skeleton } from "@/components/skeleton";
import { orderCode } from "@/lib/order-code";
import { radius, space } from "@/theme";
import { ChatScreen } from "./chat-screen";
import { specialSteps } from "./special-status";

const BUBBLES = [
  { side: "flex-end", width: "62%", height: 44 },
  { side: "flex-end", width: "44%", height: 44 },
  { side: "flex-start", width: "70%", height: 68 },
  { side: "flex-end", width: "36%", height: 44 },
] as const;

/** The shape of a special order's chat while it loads. */
export function ChatSkeleton({ orderId }: { orderId: string }) {
  return (
    <ChatScreen
      bar={
        <Placeholder style={styles.bar}>
          <OrderSteps steps={specialSteps} />
          <View style={styles.lines}>
            <Skeleton width="50%" height={16} />
            <Skeleton width="36%" height={20} />
          </View>
        </Placeholder>
      }
      footer={
        <Placeholder style={styles.footer}>
          <Skeleton height={48} radius={radius.xl} />
        </Placeholder>
      }>
      <Stack.Screen options={{ title: `طلب خاص ${orderCode(orderId)}` }} />
      <Placeholder style={styles.thread}>
        <Skeleton width="70%" height={44} radius={radius.md} style={styles.address} />
        {BUBBLES.map(({ side, width, height }, i) => (
          <Skeleton key={i} width={width} height={height} radius={radius.lg} style={{ alignSelf: side }} />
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
  address: { alignSelf: "center" },
});
