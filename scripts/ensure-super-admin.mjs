import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() || "";
  const username = process.env.SUPER_ADMIN_USERNAME?.trim().toLowerCase() || "";
  if (!email && !username) return;

  let updated = 0;

  if (email) {
    const byEmail = await prisma.user.updateMany({
      where: { email },
      data: { isSuperAdmin: true },
    });
    updated += byEmail.count;
  }

  if (updated === 0 && username) {
    const data = email
      ? { isSuperAdmin: true, email }
      : { isSuperAdmin: true };
    const byUsername = await prisma.user.updateMany({
      where: { username },
      data,
    });
    updated += byUsername.count;
  }

  if (updated === 0) {
    console.warn(
      `[ensure-super-admin] no user matched SUPER_ADMIN_EMAIL=${email || "(unset)"} SUPER_ADMIN_USERNAME=${username || "(unset)"}`,
    );
  } else {
    console.log(`[ensure-super-admin] marked ${updated} user(s) as super-admin`);
  }
}

main()
  .catch((err) => {
    console.error("[ensure-super-admin]", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
