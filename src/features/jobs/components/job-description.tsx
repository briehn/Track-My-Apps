"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type JobDescriptionProps = {
  description: string;
  jobId: string;
};

export function JobDescription({ description, jobId }: JobDescriptionProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const [clipped, setClipped] = useState(false);
  const contentId = `job-description-${jobId}`;

  useEffect(() => {
    const element = content.current;
    if (!element || isExpanded) return;
    const observer = new ResizeObserver(() => setClipped(element.scrollHeight > element.clientHeight + 1));
    observer.observe(element);
    return () => observer.disconnect();
  }, [description, isExpanded]);

  return (
    <div className="space-y-2">
      <div
        ref={content}
        id={contentId}
        dir="auto"
        className={[
          "whitespace-pre-wrap text-base leading-[1.5625rem]",
          isExpanded ? "" : "line-clamp-[10]",
        ].join(" ")}
      >
        {description}
      </div>
      {(isExpanded || clipped) && <Button
        type="button"
        variant="ghost"
        className="px-0 text-accent-foreground hover:underline"
        aria-controls={contentId}
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((previous) => !previous)}
      >
        {isExpanded ? "Collapse description" : "Expand description"}
      </Button>}
    </div>
  );
}
