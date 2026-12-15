"use client";

import { useEffect, useRef } from "react";

/** Renders Turnstile widget, or a hidden dev-ok token when bypass is enabled. */
export function CaptchaField({
  siteKey,
  bypass,
}: {
  siteKey: string;
  bypass: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bypass || !siteKey || !host.current) return;
    const scriptId = "cf-turnstile";
    const render = () => {
      const w = window as unknown as {
        turnstile?: { render: (el: HTMLElement, opts: { sitekey: string }) => void };
      };
      if (host.current && w.turnstile) {
        host.current.innerHTML = "";
        w.turnstile.render(host.current, { sitekey: siteKey });
      }
    };
    if (!document.getElementById(scriptId)) {
      const script = document.createElement("script");
      script.id = scriptId;
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = render;
      document.head.appendChild(script);
    } else {
      render();
    }
  }, [bypass, siteKey]);

  if (bypass) {
    return <input type="hidden" name="captcha" value="dev-ok" />;
  }

  if (!siteKey) {
    return (
      <p className="text-sm text-danger">
        Captcha is not configured (set TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY).
      </p>
    );
  }

  return <div ref={host} className="flex justify-center" />;
}
