import { requireGroupAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { GroupSettingsForm } from "./GroupSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminGroupPage() {
  const user = await requireGroupAdmin();
  const group = await prisma.group.findUnique({ where: { id: user.activeGroupId! } });
  if (!group) redirect("/dashboard");

  return (
    <div className="flex flex-1 flex-col gap-4">
      <GroupSettingsForm
        group={{
          id: group.id,
          name: group.name,
          nameEn: group.nameEn,
          iconPath: group.iconPath,
        }}
      />
    </div>
  );
}
