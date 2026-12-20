import Link from "next/link";
import { BrandMark, Button } from "@/components/ui";

export default function InvalidVerifyPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-12 text-center">
      <BrandMark className="h-16 w-16" />
      <h1 className="text-2xl font-bold text-ink">Verification failed</h1>
      <p className="text-muted">This link is invalid or expired.</p>
      <Link href="/signup">
        <Button>Sign up again</Button>
      </Link>
    </div>
  );
}
