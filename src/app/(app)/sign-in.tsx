import { useConvexAuth, useQuery } from "convex/react";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";
import { SignInForm } from "@/components/sign-in-form";

export default function SignIn() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const origin = from === "checkout" ? "/checkout" : from === "special" ? "/special/new" : undefined;
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const done = isAuthenticated && Boolean(me?.name);

  useEffect(() => {
    if (!done) return;
    if (origin) router.dismissTo(origin);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [done, origin]);

  return <SignInForm ordering={origin !== undefined} />;
}
