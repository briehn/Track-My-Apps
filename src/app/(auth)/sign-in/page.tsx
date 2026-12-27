import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { ForgetWorkspace } from "@/features/jobs/components/record-link";
import { SignInWithGoogleButton } from "@/features/auth/components/auth-buttons";
import { auth } from "@/features/auth/auth";

export const metadata = { title: "Sign in | Track My Apps" };

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  const { error } = await searchParams;
  const jar = await cookies();
  const ended = jar.has("authjs.session-token") || jar.has("__Secure-authjs.session-token");
  const message = error === "AccessDenied" || error === "OAuthCallbackError"
    ? "Sign-in didn’t finish. Try again and choose the Google account you want to use."
    : error ? "We couldn’t sign you in. Wait a moment and try again."
    : ended ? "Sign in again to continue. Check your saved changes before repeating an action."
    : null;

  return (
    <>
      <ForgetWorkspace />
      <MarketingHeader signIn />
      <main id="main-content" tabIndex={-1} className="mx-auto grid min-h-[calc(90dvh-4rem)] w-[92%] max-w-md items-center py-10">
        <section className="space-y-5 rounded-lg border bg-card p-6 sm:p-9">
          <h1 className="folio-title">Sign in to Track My Apps</h1>
          <p className="text-base leading-[1.5625rem] text-muted-foreground">
            Save a role, plan a follow-up or check your next deadline. Your tracker is private to your Google account.
          </p>
          {message && <p role="alert" className="border-l-2 border-accent-foreground bg-accent p-3 text-sm">{message}</p>}
          <SignInWithGoogleButton />
          <p className="folio-meta">New here? Your first sign-in creates your workspace. You can start with just a company and a job title.</p>
        </section>
      </main>
    </>
  );
}
