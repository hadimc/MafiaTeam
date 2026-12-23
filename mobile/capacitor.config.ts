import type { CapacitorConfig } from "@capacitor/cli";
import { shellServer } from "./shellServer.mjs";

const server = shellServer(process.env.CAP_SERVER_URL);

const config: CapacitorConfig = {
  appId: "com.codaze.app.mafia",
  appName: "Persian Mafia Unlimited",
  webDir: "www",
  server: {
    url: server.url,
    cleartext: server.cleartext,
    errorPath: "error.html",
  },
};

export default config;
