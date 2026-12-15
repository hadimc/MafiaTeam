import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { errorPageHtml, indexPageHtml } from "./errorPage.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const www = join(root, "www");
const serverUrl = process.env.CAP_SERVER_URL || "https://mafiabazi.fly.dev";
mkdirSync(www, { recursive: true });
writeFileSync(join(www, "error.html"), errorPageHtml(serverUrl));
writeFileSync(join(www, "index.html"), indexPageHtml());
