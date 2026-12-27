import { SectionHeading } from "./section-heading";

const steps = [
  ["Save a role", "Start with a company and title. Add the posting, salary or deadline when you have them."],
  ["Plan a follow-up", "Track each application from Saved to Offer or Rejected. Set a reminder for the job or a follow-up for a specific person."],
  ["Pick up where you left off", "Open a date on your agenda to see the role, contacts and notes together. Reschedule or complete a reminder without changing the application deadline."],
];

export function WorkflowSection() {
  return (
    <section id="workflow" className="grid gap-8 border-t py-12 min-[731px]:grid-cols-[40%_1fr] min-[731px]:gap-[4%] sm:py-16">
      <SectionHeading label="How it works" title="From the first posting to the next conversation." />
      <ol className="space-y-6">
        {steps.map(([title, text], i) => (
          <li key={title} className="grid grid-cols-[auto_1fr] gap-x-5">
            <span aria-hidden className="font-display text-2xl text-accent-foreground">0{i + 1}</span>
            <div>
              <h3 className="folio-section">{title}</h3>
              <p className="mt-1 max-w-[62ch] text-base leading-[1.5625rem] text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
