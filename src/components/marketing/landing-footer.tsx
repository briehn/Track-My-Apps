import Link from "next/link";
import { Wordmark } from "@/components/layout/wordmark";

export function LandingFooter() {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex w-[92%] max-w-[1192px] flex-wrap items-center justify-between gap-4 py-6">
        <Link href="/"><Wordmark /></Link>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 text-sm font-semibold">
          <a href="#workflow" className="py-2 hover:underline">How it works</a>
          <a href="#features" className="py-2 hover:underline">Features</a>
          <Link href="/sign-in" className="py-2 hover:underline">Sign in</Link>
        </nav>
      </div>
    </footer>
  );
}
