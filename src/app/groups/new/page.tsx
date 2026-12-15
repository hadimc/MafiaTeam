import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { captchaDevBypassEnabled, turnstileSiteKey } from "@/lib/captcha";
import { prisma } from "@/lib/db";
import { CreateGroupForm } from "./CreateGroupForm";

export default async function NewGroupPage() {
  const user = await requireUser("/groups/new");
  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  if (!dbUser?.emailVerifiedAt) {
    redirect("/dashboard");
  }

  return (
    <div className="flex flex-1 flex-col gap-6 py-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">Create Group</h1>
        <p className="mt-1 text-[15px] text-muted">گروه جدید بساز و بازیکن دعوت کن</p>
      </div>
      <CreateGroupForm siteKey={turnstileSiteKey()} bypass={captchaDevBypassEnabled()} />
    </div>
  );
}
