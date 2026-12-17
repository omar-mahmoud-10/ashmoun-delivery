import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import { isActive } from "@/components/order-status";
import { colors, fonts, space, TAB_BAR_HEIGHT, type IconName } from "@/theme";

function icon(name: IconName, outline: IconName) {
  return function TabIcon({ focused, size }: { focused: boolean; size: number }) {
    return <Ionicons name={focused ? name : outline} color={focused ? colors.primary : colors.muted} size={size} />;
  };
}

function useRunningOrderCount() {
  const { isAuthenticated } = useConvexAuth();
  const orders = useQuery(api.orders.mine, isAuthenticated ? {} : "skip");
  const specialOrders = useQuery(api.specialOrders.mine, isAuthenticated ? {} : "skip");
  return [...(orders ?? []), ...(specialOrders ?? [])].filter(({ status }) => isActive(status)).length;
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const runningOrders = useRunningOrderCount();
  return (
    <Tabs
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { fontFamily: fonts.bold, color: colors.ink },
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarAllowFontScaling: false,
        tabBarBadgeStyle: {
          end: -space.md,
          backgroundColor: colors.primary,
          color: colors.onPrimary,
          fontFamily: fonts.bold,
          fontSize: 12,
          boxShadow: `0 0 0 2px ${colors.surface}`,
        },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 20 },
        // Cairo's tall line box overflows the default tab bar height.
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom + 4,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: "الرئيسية", headerShown: false, tabBarIcon: icon("home", "home-outline") }}
      />
      <Tabs.Screen name="search" options={{ title: "بحث", tabBarIcon: icon("search", "search-outline") }} />
      <Tabs.Screen
        name="orders"
        options={{
          title: "طلباتي",
          tabBarIcon: icon("receipt", "receipt-outline"),
          tabBarBadge: runningOrders > 0 ? runningOrders : undefined,
          tabBarAccessibilityLabel: runningOrders > 0 ? `طلباتي، الطلبات الحالية: ${runningOrders}` : undefined,
        }}
      />
      <Tabs.Screen name="profile" options={{ title: "حسابي", tabBarIcon: icon("person", "person-outline") }} />
    </Tabs>
  );
}
