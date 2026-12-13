import { useAuthToken } from "@convex-dev/auth/react";
import { ConvexHttpClient } from "convex/browser";
import { useConvex } from "convex/react";
import { fetchWithin } from "./fetch-within";

/** A client whose mutations fail without internet. `useMutation` holds them and sends them whenever it reconnects. */
export function useSendNow() {
  const { url } = useConvex();
  const auth = useAuthToken() ?? undefined;
  return () => new ConvexHttpClient(url, { auth, fetch: fetchWithin(15_000) });
}
