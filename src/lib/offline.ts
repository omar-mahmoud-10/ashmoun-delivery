import { useConvexConnectionState } from "convex/react";

/** A first drop usually reconnects within a second, so only a failed reconnect counts as being offline. */
export function useOffline() {
  const { isWebSocketConnected, connectionRetries } = useConvexConnectionState();
  return !isWebSocketConnected && connectionRetries > 1;
}
