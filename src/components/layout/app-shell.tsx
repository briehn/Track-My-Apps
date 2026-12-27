"use client";

import { clearReturns, useJobNavigation } from "@/features/jobs/components/record-link";
import { Menu } from "@base-ui/react/menu";
import { Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

import { Wordmark } from "./wordmark";
import { ThemeToggle } from "./theme-toggle";
import { buttonVariants } from "@/components/ui/button";

type AppShellProps = Readonly<{
  children: React.ReactNode;
  initialThemePreference: "light" | "dark";
  user: { id: string; email?: string | null; name?: string | null };
}>;

function Popup({ children }: { children: React.ReactNode }) {
  return (
    <Menu.Portal>
      <Menu.Positioner align="end" sideOffset={8} className="z-50">
        <Menu.Popup className="folio-menu w-60 max-w-[90vw]">
          {children}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

export function AppShell({ children, initialThemePreference, user }: AppShellProps) {
  const {list} = useJobNavigation();
  const pathname = usePathname();
  const active = pathname.startsWith("/jobs/import") ? "/jobs/import"
    : pathname.startsWith("/jobs") ? "/jobs" : pathname;
  const name = user.name?.trim() || user.email || "Signed-in user";
  const initials = user.name?.trim().split(/\s+/).slice(0, 2)
    .map(part => Array.from(part)[0]).join("").toUpperCase();

  return (
    <>
      <a href="#workspace" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-primary focus:p-3 focus:text-primary-foreground">
        Skip to content
      </a>
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-16 w-[92%] max-w-[1192px] flex-wrap items-center gap-x-1 min-[365px]:gap-x-3 pt-2 min-[731px]:pt-0 min-[961px]:gap-x-14">
          <Link href="/dashboard"><Wordmark /></Link>
          <nav aria-label="Primary" className="order-last flex w-full flex-wrap self-stretch min-[731px]:order-none min-[731px]:w-auto min-[731px]:gap-3">
            {Object.entries({ "/dashboard": "Agenda", "/jobs": "Jobs", "/jobs/import": "Import" }).map(([href, label]) => (
              <Link key={href} href={href === "/jobs" ? list : href} aria-current={active === href ? "page" : undefined}
                className="flex min-h-11 flex-auto min-[731px]:flex-none items-center justify-center border-b-[3px] border-transparent px-2 font-semibold text-muted-foreground hover:bg-muted aria-[current=page]:border-accent-foreground aria-[current=page]:text-accent-foreground">
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-0 min-[365px]:gap-1 sm:gap-3">
            <ThemeToggle initialThemePreference={initialThemePreference} />
            <Menu.Root>
              <Menu.Trigger className={buttonVariants({ className: "max-sm:px-2 max-[365px]:px-1.5" })}>
                <Plus aria-hidden="true" className="max-[730px]:hidden" /> Add job
              </Menu.Trigger>
              <Popup>
                <Menu.LinkItem className="folio-item" href="/jobs/new" closeOnClick>One job or posting URL</Menu.LinkItem>
                <Menu.LinkItem className="folio-item" href="/jobs/new/bulk" closeOnClick>Multiple URLs</Menu.LinkItem>
              </Popup>
            </Menu.Root>
            <Menu.Root>
              <Menu.Trigger aria-label={`Account for ${name}`} className="grid size-9 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground hover:underline">
                {initials || <UserRound aria-hidden="true" size={18} />}
              </Menu.Trigger>
              <Popup>
                <p className="border-b px-3 py-2 text-sm wrap-anywhere"><bdi>{name}</bdi></p>
                <Menu.LinkItem className="folio-item" href="/profile" closeOnClick>Profile</Menu.LinkItem>
                <Menu.Item className="folio-item" data-leaves-page onClick={() => { clearReturns(); void signOut({ callbackUrl: "/sign-in" }); }}>
                  Sign out
                </Menu.Item>
              </Popup>
            </Menu.Root>
          </div>
        </div>
      </header>
      <main id="workspace" tabIndex={-1} className="mx-auto min-w-0 w-[92%] max-w-[1192px] pt-6 pb-12 wrap-anywhere min-[731px]:pt-[30px] min-[731px]:max-[1024px]:w-[95%]">
        {children}
      </main>
    </>
  );
}
