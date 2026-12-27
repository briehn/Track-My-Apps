import { WorkspaceNavigation } from "@/features/jobs/components/record-link";
import { AppShell } from "@/components/layout/app-shell";
import { CalendarClock } from "@/components/layout/calendar-clock";
import { getCalendar } from "@/server/calendar";
import { requireUser } from "@/features/auth/require-user";
import { cookies } from "next/headers";

type DashboardLayoutProps = Readonly<{
  children: React.ReactNode;
}>;

type ThemePreference = "light" | "dark";

export default async function DashboardLayout({
  children,
}: DashboardLayoutProps) {
  const user = await requireUser();
  const calendar = await getCalendar();
  const cookieStore = await cookies();
  const savedTheme = cookieStore.get("theme")?.value;
  const initialThemePreference: ThemePreference =
    savedTheme === "light" || savedTheme === "dark" ? savedTheme : "dark";

  return (
    <WorkspaceNavigation key={user.id} owner={user.id}>
      <AppShell user={user} initialThemePreference={initialThemePreference}>
        <CalendarClock {...calendar} />
        {children}
      </AppShell>
    </WorkspaceNavigation>
  );
}
