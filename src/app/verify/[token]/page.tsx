import Link from "next/link";
import { BrandMark, Button } from "@/components/ui";
import { verifyEmailAction } from "@/server/actions/auth";

export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await verifyEmailAction(token);
  // On success verifyEmailAction redirects; remaining path is failure.
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-12 text-center">
      <BrandMark className="h-16 w-16" />
      <h1 className="text-2xl font-bold text-ink">Verification failed</h1>
      <p className="text-muted">
        {result?.error === "invalid" ? "This link is invalid or expired." : "Something went wrong."}
      </p>
      <Link href="/signup">
        <Button>Sign up again</Button>
      </Link>
    </div>
  );
}
