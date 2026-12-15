import { captchaDevBypassEnabled, turnstileSiteKey } from "@/lib/captcha";
import { SignupForm } from "./SignupForm";

export default function SignupPage() {
  return (
    <SignupForm siteKey={turnstileSiteKey()} bypass={captchaDevBypassEnabled()} />
  );
}
