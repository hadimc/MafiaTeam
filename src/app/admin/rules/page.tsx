import { requireGroupAdmin } from "@/lib/auth";
import { listRules } from "@/lib/queries";
import { AdminRules } from "@/components/screens/AdminRules";

export default async function Page() {
  const user = await requireGroupAdmin();
  const rules = await listRules(user.activeGroupId!);
  return (
    <AdminRules
      rules={rules.map((r) => ({ id: r.id, title: r.title, titleEn: r.titleEn, body: r.body, bodyEn: r.bodyEn }))}
    />
  );
}
