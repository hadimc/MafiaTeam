"use client";

import { useEffect } from "react";
import { shouldRenewOnLaunch, shouldRenewOnState } from "@/lib/nativeSession";
import { renewAppSession } from "@/server/actions/session";

export function NativeSession() {
  useEffect(() => {
    let remove: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      const { Capacitor } = await import("@capacitor/core");
      const native = Capacitor.isNativePlatform();
      if (!shouldRenewOnLaunch(native) || cancelled) return;
      await renewAppSession();
      const { App } = await import("@capacitor/app");
      const handle = await App.addListener("appStateChange", ({ isActive }) => {
        if (shouldRenewOnState(true, isActive)) void renewAppSession();
      });
      remove = () => {
        void handle.remove();
      };
    })();

    return () => {
      cancelled = true;
      remove?.();
    };
  }, []);

  return null;
}
