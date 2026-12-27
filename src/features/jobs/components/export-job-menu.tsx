"use client";

import { Menu } from "@base-ui/react/menu";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, FileText } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ExportJobMenuProps = {
  csvExportHref: string;
  scopeCount: number;
  matchingCount: number;
  scope: "active" | "archived";
  xlsxExportHref: string;
};

export function ExportJobMenu({
  csvExportHref,
  scopeCount,
  matchingCount,
  scope,
  xlsxExportHref,
}: ExportJobMenuProps) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const [message, setMessage] = useState("");
  async function download(href: string) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(href, { cache: "no-store" });
      if (response.redirected) {
        router.replace("/sign-in");
        return;
      }
      const name = response.headers
        .get("Content-Disposition")
        ?.match(/filename="(jobs-[\w-]+\.(?:csv|xlsx))"/)?.[1];
      if (!response.ok || !name) throw new Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setMessage("Download failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!scopeCount && !matchingCount)
    return <span className="folio-meta">No {scope} jobs to export</span>;

  return (
    <>
      <Menu.Root
        modal={false}
        onOpenChange={(open, event) => {
          // Keep the trigger focusable when the menu returns focus after selection.
          if (open && busy) event.cancel();
        }}
      >
        <Menu.Trigger
          aria-disabled={busy}
          aria-label="Export jobs"
          className={cn(buttonVariants({ variant: "secondary" }))}
        >
          <Download aria-hidden="true" /> Export
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
            <Menu.Popup className="folio-menu" aria-label="Export jobs">
              <Menu.Item
                disabled={!scopeCount}
                onClick={() => download(csvExportHref)}
                className="folio-item"
              >
                <FileText className="size-5 shrink-0" aria-hidden />
                <span>
                  <strong>CSV · all {scopeCount} {scope} {scopeCount === 1 ? "job" : "jobs"}</strong>
                  <span className="folio-meta block">Newest first, ignoring filters</span>
                </span>
              </Menu.Item>
              <Menu.Item
                disabled={!matchingCount}
                onClick={() => download(xlsxExportHref)}
                className="folio-item"
              >
                <FileSpreadsheet className="size-5 shrink-0" aria-hidden />
                <span>
                  <strong>
                    XLSX ·{" "}
                    {matchingCount
                      ? matchingCount + " matching " + (matchingCount === 1 ? "job" : "jobs")
                      : "no matches"}
                  </strong>
                  <span className="folio-meta block">
                    {matchingCount ? "Uses applied filters and sort" : "Clear filters to export"}
                  </span>
                </span>
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <span role="status" className={`text-sm empty:hidden ${message ? "text-destructive" : "text-muted-foreground"}`}>
        {busy ? "Preparing download…" : message}
      </span>
    </>
  );
}
