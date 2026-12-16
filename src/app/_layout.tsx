import { ConvexAuthProvider, useAuthActions } from "@convex-dev/auth/react";
import {
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
  Cairo_900Black,
  useFonts,
} from "@expo-google-fonts/cairo";
import { ConvexReactClient, useConvexAuth, useQuery } from "convex/react";
import { LocaleProvider, Stack, useSegments } from "expo-router";
import * as SecureStore from "expo-secure-store";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState, type PropsWithChildren } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import { OfflineBar } from "@/components/offline-bar";
import { QuestionHost } from "@/components/question-host";
import { StartScene } from "@/components/start/start-scene";
import { ToastHost } from "@/components/toast-host";
import { useCart } from "@/lib/cart";
import { useOffline } from "@/lib/offline";
import { useOrderAttempts } from "@/lib/order-attempt";
import { clearDrafts, useReplyDrafts, useSpecialDraft } from "@/lib/special-draft";
import { ArrivingContext, useStartPhase } from "@/lib/start";
import { colors, stackScreenOptions } from "@/theme";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync();

if (Platform.OS === "web") {
  document.documentElement.dir = "rtl";
  document.documentElement.lang = "ar";
}

const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL;
if (!convexUrl) throw new Error("EXPO_PUBLIC_CONVEX_URL is not set; run `pnpm exec convex dev`.");
const convex = new ConvexReactClient(convexUrl, { unsavedChangesWarning: false });

const HOME_READY_FOR = 30_000;

const secureStorage = {
  getItem: SecureStore.getItemAsync,
  setItem: SecureStore.setItemAsync,
  removeItem: SecureStore.deleteItemAsync,
};

const savedStores = [useCart, useSpecialDraft, useReplyDrafts, useOrderAttempts];

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Cairo_900Black,
  });

  const [savedLoaded, setSavedLoaded] = useState(false);
  useEffect(() => {
    void Promise.all(savedStores.map((store) => store.persist.rehydrate())).then(() => setSavedLoaded(true));
  }, []);

  useEffect(() => {
    for (const query of [api.home.home, api.catalog.categories, api.delivery.get, api.specialOrders.service]) {
      convex.prewarmQuery({ query, args: {}, extendSubscriptionFor: HOME_READY_FOR });
    }
  }, []);

  if (!savedLoaded || (!fontsLoaded && fontError === null)) return null;

  return (
    <ConvexAuthProvider client={convex} storage={Platform.OS === "web" ? undefined : secureStorage}>
      <WebFrame>
        <StatusBar style="dark" />
        <OfflineBar />
        <SafeAreaProvider>
          <RootStack />
        </SafeAreaProvider>
        <ToastHost />
        <QuestionHost />
      </WebFrame>
    </ConvexAuthProvider>
  );
}

const PHONE_WIDTH = 480;

function WebFrame({ children }: PropsWithChildren) {
  const segments: readonly string[] = useSegments();
  const { width } = useWindowDimensions();
  const framed = Platform.OS === "web" && width > PHONE_WIDTH && !segments.includes("admin");
  return (
    <View style={[styles.root, framed && styles.backdrop]}>
      <View style={[styles.root, framed && styles.column]}>{children}</View>
    </View>
  );
}

function RootStack() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const { signOut } = useAuthActions();
  const loading = isLoading || (isAuthenticated && me === undefined);
  const staleSession = isAuthenticated && me === null;

  useEffect(() => {
    if (!staleSession) return;
    clearDrafts();
    void signOut();
  }, [staleSession, signOut]);

  const offline = useOffline();
  const phase = useStartPhase(!loading || offline);
  const leaving = phase === "leaving";

  return (
    <>
      {leaving || phase === "done" ? (
        <ArrivingContext value={leaving}>
          <LocaleProvider direction="rtl">
            <Stack screenOptions={stackScreenOptions}>
              <Stack.Screen name="(app)" options={{ headerShown: false }} />
            </Stack>
          </LocaleProvider>
        </ArrivingContext>
      ) : null}
      {leaving || phase === "riding" ? <StartScene leaving={leaving} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  backdrop: { backgroundColor: colors.border, alignItems: "center" },
  column: { width: "100%", maxWidth: PHONE_WIDTH },
});
