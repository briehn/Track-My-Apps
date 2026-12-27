import { EmptyState } from "@/components/empty-states/empty-state";
import { LinkButton } from "@/components/ui/link-button";

export default function DashboardNotFound() {
  return (
    <EmptyState
      title="Workspace page not found"
      description="Check the link or return to your agenda to see what’s next."
      action={<>
        <LinkButton href="/dashboard">Go to Agenda</LinkButton>
        <LinkButton href="/jobs" variant="secondary">View jobs</LinkButton>
        <LinkButton href="/" variant="ghost">Go home</LinkButton>
      </>}
    />
  );
}
