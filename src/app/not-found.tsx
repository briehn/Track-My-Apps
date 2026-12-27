import { EmptyState } from "@/components/empty-states/empty-state";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { LinkButton } from "@/components/ui/link-button";

export default function NotFound() {
  return (
    <>
      <MarketingHeader signIn />
      <main id="main-content" tabIndex={-1} className="mx-auto w-[92%]">
        <EmptyState
          title="Page not found"
          description="Check the link or go home to find your tracker."
          action={<>
            <LinkButton href="/">Go home</LinkButton>
            <LinkButton href="/sign-in" variant="secondary">Sign in</LinkButton>
          </>}
        />
      </main>
    </>
  );
}
