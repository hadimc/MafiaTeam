import Link from "next/link";

const links = [
  { href: "/platform", label: "Groups", exact: true },
  { href: "/platform/users", label: "Accounts" },
];

export function PlatformNav({ current }: { current: "groups" | "accounts" }) {
  return (
    <div className="flex gap-2">
      {links.map((link) => {
        const active =
          (link.exact && current === "groups") ||
          (!link.exact && current === "accounts");
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${
              active ? "bg-accent text-accent-ink" : "border border-line bg-raised text-ink"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </div>
  );
}
