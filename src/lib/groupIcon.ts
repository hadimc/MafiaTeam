import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function uploadsRoot() {
  if (process.env.UPLOAD_DIR?.trim()) return process.env.UPLOAD_DIR.trim();
  // Fly volume mounts at /data next to prod.db
  if (process.env.DATABASE_URL?.includes("/data/")) return "/data/uploads";
  return path.join(process.cwd(), "uploads");
}

export function groupIconUrl(iconPath: string | null | undefined): string | null {
  if (!iconPath) return null;
  const id = iconPath.match(/^groups\/([^/.]+)\./)?.[1];
  if (!id) return null;
  return `/uploads/groups/${id}`;
}

export function contentTypeForIconPath(iconPath: string): string {
  const ext = path.extname(iconPath).slice(1).toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "application/octet-stream";
}

export async function saveGroupIconFile(
  groupId: string,
  file: File,
  previousPath: string | null | undefined,
): Promise<{ iconPath: string } | { error: "type" | "size" | "empty" }> {
  if (!file || file.size <= 0) return { error: "empty" };
  if (file.size > MAX_BYTES) return { error: "size" };

  const mime = (file.type || "").toLowerCase();
  const ext = ALLOWED[mime];
  if (!ext) return { error: "type" };

  const relative = `groups/${groupId}.${ext}`;
  const abs = path.join(uploadsRoot(), relative);
  await mkdir(path.dirname(abs), { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(abs, buf);

  if (previousPath && previousPath !== relative) {
    try {
      await unlink(path.join(uploadsRoot(), previousPath));
    } catch {
      // ignore missing old file
    }
  }

  return { iconPath: relative };
}

export async function removeGroupIconFile(iconPath: string | null | undefined) {
  if (!iconPath) return;
  try {
    await unlink(path.join(uploadsRoot(), iconPath));
  } catch {
    // ignore
  }
}
