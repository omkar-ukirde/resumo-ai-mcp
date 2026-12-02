"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ResumeSheet } from "@/components/resume/resume-document";
import { useResumeStore } from "./resume-store-context";

/** CSS px sizes of the page boxes at 96 dpi. */
const PAGE_PX = {
  a4: { width: 794, height: 1123 },
  letter: { width: 816, height: 1056 },
} as const;

/**
 * Live preview: renders the real sheet at print size and scales it to fit the available
 * width, so what the user sees is exactly what will print (pagination happens on print).
 */
export function PreviewPane() {
  const resume = useResumeStore((s) => s.resume);
  const hostRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [sheetHeight, setSheetHeight] = useState(1123);

  const page = PAGE_PX[resume.page.size];

  useLayoutEffect(() => {
    const host = hostRef.current;
    const sheet = sheetRef.current;
    if (!host || !sheet) return;

    // ResizeObserver fires once right after observe(), which performs the initial fit.
    const fit = () => {
      const available = host.clientWidth - 48; // backdrop padding
      setScale(Math.max(0.2, Math.min(1, available / page.width)));
      setSheetHeight(sheet.scrollHeight);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(host);
    ro.observe(sheet);
    return () => ro.disconnect();
  }, [page.width]);

  const pages = Math.max(1, Math.ceil(sheetHeight / page.height));

  return (
    <div ref={hostRef} className="h-full overflow-auto bg-surface-sunk/60">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-2 text-[12px] text-ink-muted backdrop-blur">
        <span>Live preview</span>
        <span>
          ≈ {pages} page{pages === 1 ? "" : "s"} · {resume.page.size === "a4" ? "A4" : "Letter"}
        </span>
      </div>
      <div className="px-6 py-6" style={{ height: sheetHeight * scale + 48 }}>
        <div style={{ width: page.width * scale }}>
          <div
            ref={sheetRef}
            style={{ width: page.width, transform: `scale(${scale})`, transformOrigin: "top left", boxShadow: "0 1px 3px rgba(21,24,26,0.12), 0 12px 32px -12px rgba(21,24,26,0.25)" }}
          >
            <ResumeSheet resume={resume} mode="sheet" />
          </div>
        </div>
      </div>
    </div>
  );
}
