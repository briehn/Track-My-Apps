import { BriefcaseBusiness } from "lucide-react";
import { SignInWithGoogleButton } from "@/features/auth/components/auth-buttons";
import { ProductShowcase } from "./product-showcase";

export function Hero() {
  return (
    <section aria-labelledby="hero-heading" className="grid items-center gap-8 py-10 min-[731px]:grid-cols-[40%_1fr] min-[731px]:gap-[4%] min-[731px]:py-[clamp(3rem,6vw,6rem)]">
      <div>
        <p className="flex items-center gap-2 text-[0.8125rem] font-bold tracking-wider text-accent-foreground uppercase">
          <BriefcaseBusiness size={17} aria-hidden /> Job application tracker
        </p>
        <h1 id="hero-heading" className="mt-6 font-display text-[clamp(2.1875rem,10vw,2.875rem)] leading-[1.05] font-[550] tracking-[-0.035em] min-[731px]:text-[clamp(2.75rem,4.65vw,4.625rem)]">
          Track every job.{" "}<span className="block text-accent-foreground">Know what’s next.</span>
        </h1>
        <p className="mt-4 max-w-[37ch] text-lg leading-relaxed text-pretty text-muted-foreground">
          See which jobs close today, who to follow up with and what you discussed last time.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
          <SignInWithGoogleButton label="Continue with Google" />
          <a href="#workflow" className="py-2 text-sm font-semibold underline underline-offset-4 min-[731px]:hidden">How it works</a>
        </div>
      </div>
      <ProductShowcase />
    </section>
  );
}
