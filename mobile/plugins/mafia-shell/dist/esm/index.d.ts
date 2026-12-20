import type { PluginListenerHandle } from "@capacitor/core";

export interface MafiaShellPlugin {
  storeRefreshToken(options: { token: string }): Promise<void>;
  readRefreshToken(): Promise<{ token: string }>;
  clearRefreshToken(): Promise<void>;
  startRecording(): Promise<void>;
  stopRecording(): Promise<{ base64: string; mime: string }>;
  addListener(
    eventName: "level",
    listenerFunc: (event: { db: number }) => void,
  ): Promise<PluginListenerHandle>;
}

export const MafiaShell: MafiaShellPlugin;
