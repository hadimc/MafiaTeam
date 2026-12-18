import { redirect } from "next/navigation";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
import { setSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { pickActiveGroupId } from "@/lib/group";
import { findLiveToken, markTokenUsed } from "@/lib/tokens";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const row = await findLiveToken(token, "verify");
  if (!row) {
    return NextResponse.redirect(new URL("/verify/invalid", request.url));
  }

  await prisma.user.update({
    where: { id: row.userId },
    data: { emailVerifiedAt: new Date() },
  });
  const memberships = await prisma.groupMembership.findMany({
    where: { userId: row.userId, group: { enabled: true } },
    select: { groupId: true },
  });
  await setSession({
    id: row.userId,
    activeGroupId: pickActiveGroupId(memberships, null),
  });
  await markTokenUsed(row.id);
  redirect("/dashboard");
}
