"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";

/**
 * Floating controls on the print route; `.no-print` hides them on paper. When the editor opens
 * this page (`?auto=1`) the print dialog appears as soon as fonts are ready; a direct visit
 * only shows the button, so reopening the URL from history never traps the user in a dialog.
 */
export function PrintControls() {
  const params = useSearchParams();
  const auto = params.get("auto") === "1";

  useEffect(() => {
    if (!auto) return;
    let cancelled = false;
    const run = async () => {
      try {
        await document.fonts.ready;
      } catch {
        // Font loading API unavailable — print with whatever is loaded.
      }
      if (!cancelled) window.print();
    };
    const id = setTimeout(run, 150);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [auto]);

  return (
    <div className="no-print fixed bottom-4 left-1/2 z-50 -translate-x-1/2">
      <div className="flex items-center gap-3 rounded-full border border-line bg-surface py-2 pl-4 pr-2 text-[13px] text-ink-muted shadow-[0_8px_24px_-8px_rgba(21,24,26,0.3)]">
        <span>In the print dialog, choose “Save as PDF” as the destination.</span>
        <button type="button" className="btn btn-primary h-9 px-3 text-[13px]" onClick={() => window.print()}>
          <Printer size={14} />
          Print / Save as PDF
        </button>
      </div>
    </div>
  );
}
