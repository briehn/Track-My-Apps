"use client";

import { EmptyState } from "@/components/empty-states/empty-state";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";

export default function WorkspaceError() {
  return (
    <div role="alert">
      <EmptyState
        title="Couldn’t load this page"
        description="Try loading it again. Check your saved changes before repeating an action."
        action={<>
          <Button type="button" onClick={() => window.location.reload()}>Try again</Button>
          <LinkButton href="/dashboard" variant="secondary">Go to Agenda</LinkButton>
        </>}
      />
    </div>
  );
}
