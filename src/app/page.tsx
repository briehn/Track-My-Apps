import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Hero } from "@/components/marketing/hero";
import { LandingFooter } from "@/components/marketing/landing-footer";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { WorkflowSection } from "@/components/marketing/workflow-section";
import { FeatureSection } from "@/components/marketing/feature-section";
import { auth } from "@/features/auth/auth";

export const metadata: Metadata = {
  title: "Track My Apps | Private job application tracker",
  description: "Track applications, deadlines, contacts and interview notes in one private workspace. See which jobs close today and who to follow up with next.",
  alternates: { canonical: "https://trackmyapps.dev/" },
};

export default async function HomePage() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <>
      <MarketingHeader />
      <main id="main-content" tabIndex={-1} className="mx-auto w-[92%] max-w-[1192px]">
        <Hero />
        <WorkflowSection />
        <FeatureSection />
      </main>
      <LandingFooter />
    </>
  );
}
