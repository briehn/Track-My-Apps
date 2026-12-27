"use client";

import { EmptyState } from "@/components/empty-states/empty-state";
import { Wordmark } from "@/components/layout/wordmark";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";

export default function PageError() {
  return (
    <main className="mx-auto w-[92%] max-w-md py-8">
      <Wordmark />
      <div role="alert">
        <EmptyState
          title="Couldn’t open this page"
          description="Try again in a moment. If you were saving something, check your tracker before submitting it again."
          action={<>
            <Button type="button" onClick={() => window.location.reload()}>Try again</Button>
            <LinkButton variant="secondary" href="/">Go home</LinkButton>
          </>}
        />
      </div>
    </main>
  );
}
