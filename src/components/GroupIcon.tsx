export function GroupIcon({
  groupId,
  iconPath,
  name,
  size = 40,
  className = "",
}: {
  groupId: string;
  iconPath?: string | null;
  name: string;
  size?: number;
  className?: string;
}) {
  const initial = (name.trim().charAt(0) || "G").toUpperCase();
  const dim = `${size}px`;

  if (iconPath) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/uploads/groups/${groupId}`}
        alt=""
        width={size}
        height={size}
        className={`shrink-0 rounded-xl object-cover ${className}`}
        style={{ width: dim, height: dim }}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-accent/15 text-sm font-bold text-accent ${className}`}
      style={{ width: dim, height: dim }}
    >
      {initial}
    </span>
  );
}
