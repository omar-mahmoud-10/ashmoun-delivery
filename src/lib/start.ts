import * as SplashScreen from "expo-splash-screen";
import { createContext, useEffect, useState } from "react";

const SCENE_AFTER = 200;
export const HANDOVER = 800;

type StartPhase = "waiting" | "riding" | "leaving" | "done";

/** The scene shows only when the app takes a moment, and the app mounts under it as soon as it is ready. */
export function useStartPhase(ready: boolean) {
  const [phase, setPhase] = useState<StartPhase>("waiting");
  if (ready && phase === "waiting") setPhase("done");
  if (ready && phase === "riding") setPhase("leaving");

  useEffect(() => {
    if (phase === "done") return;
    if (phase === "waiting") {
      const timer = setTimeout(() => setPhase("riding"), SCENE_AFTER);
      return () => clearTimeout(timer);
    }
    if (phase === "leaving") {
      const timer = setTimeout(() => setPhase("done"), HANDOVER);
      return () => clearTimeout(timer);
    }
  }, [phase]);

  const pastSplash = phase !== "waiting";
  useEffect(() => {
    if (pastSplash) SplashScreen.hide();
  }, [pastSplash]);

  return phase;
}

export const ArrivingContext = createContext(false);
