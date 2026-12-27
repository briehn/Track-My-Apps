import { AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export function AiSection() {
  return (
    <AccordionItem value="guidance">
      <AccordionTrigger>Do I need AI or a résumé?</AccordionTrigger>
      <AccordionContent>No. You can track jobs, dates and contacts without either. Optional OpenAI tools can summarize a job description, suggest profile details from a résumé, compare a role with your profile or help you prepare for an interview. Each tool explains what it sends before you run it.</AccordionContent>
    </AccordionItem>
  );
}
