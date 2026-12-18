"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { MafiaShell } from "@/lib/mafiaShell";
import { shouldRenewOnLaunch, shouldRenewOnState } from "@/lib/nativeSession";
import { APP_SHELL_COOKIE } from "@/lib/sessionLifetime";
import { claimAppRefreshToken, refreshAppSession } from "@/server/actions/session";

function markAppShell() {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${APP_SHELL_COOKIE}=1; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

let restoring: Promise<void> | null = null;

async function restorePhoneSession() {
  if (restoring) return restoring;
  restoring = restoreOnce().finally(() => {
    restoring = null;
  });
  return restoring;
}

async function restoreOnce() {
  const stored = await MafiaShell.readRefreshToken();
  if (stored.token) {
    try {
      const next = await refreshAppSession(stored.token);
      if (!next.ok) {
        await MafiaShell.clearRefreshToken();
        return;
      }
      await MafiaShell.storeRefreshToken({ token: next.token });
      if (window.location.pathname === "/login") window.location.reload();
    } catch {
      // Keep the Keychain token when the server cannot be reached.
    }
    return;
  }
  const claimed = await claimAppRefreshToken();
  if (claimed.ok) await MafiaShell.storeRefreshToken({ token: claimed.token });
}

export function NativeSession() {
  useEffect(() => {
    let remove: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      const native = Capacitor.isNativePlatform();
      if (native) document.documentElement.classList.add("native-app");
      if (!shouldRenewOnLaunch(native) || cancelled) return;
      markAppShell();
      await restorePhoneSession();
      if (cancelled) return;
      const { App } = await import("@capacitor/app");
      const handle = await App.addListener("appStateChange", ({ isActive }) => {
        if (shouldRenewOnState(true, isActive)) void restorePhoneSession();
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
