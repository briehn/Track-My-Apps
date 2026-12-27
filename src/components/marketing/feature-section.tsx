import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SectionHeading } from "./section-heading";
import { AiSection } from "./ai-section";

export function FeatureSection() {
  return (
    <section id="features" className="grid gap-6 border-t py-12 min-[731px]:grid-cols-[40%_1fr] min-[731px]:gap-[4%] sm:py-16">
      <SectionHeading label="Features" title="Working with your records" />
      <Accordion>
        <AccordionItem value="import">
          <AccordionTrigger>Can I bring over a spreadsheet or links?</AccordionTrigger>
          <AccordionContent>Upload a CSV or paste up to 20 posting links at a time. Review the details before saving. If two roles look alike, compare them before deciding whether to add a separate application.</AccordionContent>
        </AccordionItem>
        <AccordionItem value="export">
          <AccordionTrigger>What can I download?</AccordionTrigger>
          <AccordionContent>Download all active or archived jobs as CSV, or export your filtered list in order as an Excel workbook. Both include note counts and leave out note text, contacts and your profile.</AccordionContent>
        </AccordionItem>
        <AccordionItem value="contacts">
          <AccordionTrigger>Does the tracker contact people for me?</AccordionTrigger>
          <AccordionContent>No. Save contacts with a role, record your last conversation and choose a follow-up date. You decide when and how to reach out.</AccordionContent>
        </AccordionItem>
        <AiSection />
      </Accordion>
    </section>
  );
}
