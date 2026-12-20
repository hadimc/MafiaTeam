import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PlatformNav } from "../../PlatformNav";
import { CreatePlatformGroupForm } from "./CreatePlatformGroupForm";

export const dynamic = "force-dynamic";

export default async function PlatformNewGroupPage() {
  await requireSuperAdmin();

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <div>
        <p className="text-sm">
          <Link href="/platform" className="font-semibold text-accent">
            ← Groups
          </Link>
        </p>
        <h1 className="mt-2 text-2xl font-bold text-ink">New group</h1>
        <p className="mt-1 text-[15px] text-muted">
          Create a group, then invite its admin. You do not have to join the group yourself.
        </p>
      </div>
      <PlatformNav current="groups" />
      <CreatePlatformGroupForm />
    </div>
  );
}
