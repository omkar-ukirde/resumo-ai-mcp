"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Optional Cloudflare Turnstile widget. Renders nothing when no site key is configured.
 */

type Props = {
  siteKey?: string;
  onToken: (token: string) => void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
    };
  }
}

export function TurnstileWidget({ siteKey, onToken }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    if (window.turnstile) {
      queueMicrotask(() => setScriptLoaded(true));
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com/turnstile"]');
    if (existing) {
      existing.addEventListener("load", () => setScriptLoaded(true), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptLoaded(true);
    document.head.appendChild(script);
  }, [siteKey]);

  useEffect(() => {
    if (!siteKey || !scriptLoaded || !holder.current || !window.turnstile) return;
    const id = window.turnstile.render(holder.current, {
      sitekey: siteKey,
      theme: "light",
      callback: (token: string) => onToken(token),
      "expired-callback": () => onToken(""),
    });
    return () => window.turnstile?.reset(id);
  }, [siteKey, scriptLoaded, onToken]);

  if (!siteKey) return null;
  return <div ref={holder} className="mt-1 min-h-[65px]" />;
}
