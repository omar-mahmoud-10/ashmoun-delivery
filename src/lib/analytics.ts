import { useConvexAuth, useQuery } from "convex/react";
import { useSegments } from "expo-router";
import PostHog from "posthog-react-native";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";

const token = process.env.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN;

export const posthog = token
  ? new PostHog(token, {
      host: process.env.EXPO_PUBLIC_POSTHOG_HOST,
      disableGeoip: true,
      disableSurveys: true,
      disableRemoteFeatureFlags: true,
      before_send: (event) => {
        if (event === null) return null;
        const { url: _openedFrom, ...properties } = event.properties ?? {};
        return { ...event, properties: { ...properties, environment: process.env.EXPO_PUBLIC_POSTHOG_ENVIRONMENT ?? null } };
      },
    })
  : undefined;

/** Reports the open screen by its route pattern, and ties this device's events to the signed-in user until they sign out. */
export function useAnalytics() {
  const segments: readonly string[] = useSegments();
  const screen = `/${segments.filter((segment) => !segment.startsWith("(")).join("/")}`;
  useEffect(() => {
    void posthog?.screen(screen);
  }, [screen]);

  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  useEffect(() => {
    if (me) posthog?.identify(me._id, { is_admin: me.isAdmin });
  }, [me]);

  const signedOut = !isLoading && !isAuthenticated;
  useEffect(() => {
    if (!signedOut) return;
    void posthog?.ready().then(() => {
      if (posthog.getDistinctId() !== posthog.getAnonymousId()) posthog.reset();
    });
  }, [signedOut]);
}
