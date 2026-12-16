import { getSessionUser } from "@/lib/auth";
import { synthesizeSpeech } from "@/server/openaiSpeech";

/** Read the assistant's written reply aloud. The text is not rewritten. */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "signedOut" }, { status: 401 });

  let text = "";
  try {
    const body = (await request.json()) as { text?: unknown };
    text = typeof body.text === "string" ? body.text : "";
  } catch {
    return Response.json({ error: "empty" }, { status: 400 });
  }
  if (!text.trim()) return Response.json({ error: "empty" }, { status: 400 });

  try {
    const audio = await synthesizeSpeech(text);
    return new Response(Buffer.from(audio), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "speech failed";
    return Response.json({ error: message }, { status: 502 });
  }
}
