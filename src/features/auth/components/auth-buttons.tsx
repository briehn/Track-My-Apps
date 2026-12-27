"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

export function SignInWithGoogleButton({ label = "Continue with Google" }: { label?: string }) {
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");
  const pending = status === "pending";

  async function start() {
    if (pending) return;
    setStatus("pending");
    try {
      const result = await signIn("google", { redirect: false, redirectTo: "/dashboard" });
      if (result?.ok && result.url && !result.error) {
        window.location.assign(result.url);
        return;
      }
    } catch {
      // The provider or the connection may be unavailable. Never echo its error.
    }
    setStatus("failed");
  }

  return (
    <div>
      <Button type="button" size="lg" className="w-full" disabled={pending} onClick={start}>
        {pending ? "Opening Google…" : label} <ArrowRight aria-hidden />
      </Button>
      {status === "failed" && <p className="mt-3 max-w-sm text-sm text-destructive" role="alert">
        Couldn’t start sign-in. Check your connection and try again in a minute.
      </p>}
    </div>
  );
}
