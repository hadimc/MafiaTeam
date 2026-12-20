/** Release phones load HTTPS only. The simulator may use http://localhost. */
export function shellServer(envUrl) {
  const raw = (envUrl || "https://mafia.app.codaze.com").trim();
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("CAP_SERVER_URL is not a valid URL");
  }
  const loopback =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  if (!loopback && parsed.protocol !== "https:") {
    throw new Error(
      "The phone app only loads HTTPS. http://localhost is allowed for the simulator.",
    );
  }
  return { url: parsed.origin, cleartext: loopback };
}
