import { useAuthToken } from "@convex-dev/auth/react";
import { ConvexHttpClient } from "convex/browser";
import { useConvex } from "convex/react";

const TIME_LIMIT_MS = 15_000;

const fetchInTime: typeof fetch = (input, init) => {
  const limit = new AbortController();
  setTimeout(() => limit.abort(), TIME_LIMIT_MS);
  return fetch(input, { ...init, signal: limit.signal });
};

/** A client whose mutations fail without internet. `useMutation` holds them and sends them whenever it reconnects. */
export function useSendNow() {
  const { url } = useConvex();
  const auth = useAuthToken() ?? undefined;
  return () => new ConvexHttpClient(url, { auth, fetch: fetchInTime });
}
