import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { contentTypeForIconPath, uploadsRoot } from "@/lib/groupIcon";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  const { groupId } = await context.params;
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { iconPath: true },
  });
  if (!group?.iconPath) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const file = await readFile(path.join(uploadsRoot(), group.iconPath));
    return new Response(file, {
      headers: {
        "Content-Type": contentTypeForIconPath(group.iconPath),
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
