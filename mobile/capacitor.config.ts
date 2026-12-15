import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAP_SERVER_URL || "https://mafiabazi.fly.dev";

const config: CapacitorConfig = {
  appId: "app.mafiabazi.mobile",
  appName: "MafiaTeam",
  webDir: "www",
  server: {
    url: serverUrl,
    cleartext: true,
    errorPath: "error.html",
  },
};

export default config;
