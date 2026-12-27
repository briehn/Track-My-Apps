import Link from "next/link";
import { cookies } from "next/headers";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Wordmark } from "@/components/layout/wordmark";
import { LinkButton } from "@/components/ui/link-button";

export async function MarketingHeader({ signIn = false }: { signIn?: boolean }) {
  const theme = (await cookies()).get("theme")?.value;
  return (
    <>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-50 focus:bg-primary focus:p-3 focus:text-primary-foreground">Skip to content</a>
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-16 w-[92%] max-w-[1192px] flex-wrap items-center justify-between gap-2 py-2">
          <Link href="/" aria-label="Track My Apps home"><Wordmark /></Link>
          <div className="flex flex-wrap items-center gap-2 sm:gap-4">
            {!signIn && <nav aria-label="Page sections" className="hidden items-center gap-6 text-sm font-semibold min-[731px]:flex">
              <a className="py-2 hover:underline" href="#workflow">How it works</a>
              <a className="py-2 hover:underline" href="#features">Features</a>
            </nav>}
            <ThemeToggle initialThemePreference={theme === "light" ? "light" : "dark"} />
            {!signIn && <LinkButton href="/sign-in" variant="secondary">Sign in</LinkButton>}
          </div>
        </div>
      </header>
    </>
  );
}
