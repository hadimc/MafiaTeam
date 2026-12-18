import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PlatformNav } from "../../PlatformNav";
import { CreateAccountForm } from "./CreateAccountForm";

export const dynamic = "force-dynamic";

export default async function PlatformCreateUserPage() {
  await requireSuperAdmin();
  const groups = await prisma.group.findMany({
    orderBy: { nameEn: "asc" },
    select: { id: true, name: true, nameEn: true, slug: true, enabled: true },
  });

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <div>
        <p className="text-sm">
          <Link href="/platform/users" className="font-semibold text-accent">
            ← Accounts
          </Link>
        </p>
        <h1 className="mt-2 text-2xl font-bold text-ink">Create account</h1>
        <p className="mt-1 text-[15px] text-muted">
          Create a user from the platform console. Leave password blank to send an invite link.
        </p>
      </div>
      <PlatformNav current="accounts" />
      <CreateAccountForm
        groups={groups.map((g) => ({
          id: g.id,
          label: `${g.nameEn || g.name} · ${g.slug}${g.enabled ? "" : " · suspended"}`,
        }))}
      />
    </div>
  );
}
