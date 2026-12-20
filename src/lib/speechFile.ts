/** Filename OpenAI's transcription endpoint accepts for a recorded clip. */
export function speechFilename(type: string) {
  const value = type.toLowerCase();
  if (value.includes("mp4") || value.includes("m4a") || value.includes("aac")) return "speech.m4a";
  if (value.includes("wav")) return "speech.wav";
  if (value.includes("mpeg") || value.includes("mp3")) return "speech.mp3";
  if (value.includes("ogg")) return "speech.ogg";
  return "speech.webm";
}
