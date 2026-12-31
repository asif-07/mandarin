"use client";

import { RotateCw, TriangleAlert } from "lucide-react";

/** Any failure inside the Shanghai Visa workspace lands here with the message, instead of a blank or frozen screen. */
export default function ShanghaiVisaError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="sv-card mx-auto max-w-xl p-6">
      <p className="sv-eyebrow flex items-center gap-2" style={{ color: "var(--sv-bad)" }}>
        <TriangleAlert className="size-4" /> This screen could not be shown
      </p>
      <h1 className="sv-h2 mt-2">Something went wrong here. Your data is safe.</h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--sv-ink-2)]">Try again. If it keeps happening, send a screenshot of this box: the line below says what failed.</p>
      <p className="sv-mono mt-3 rounded-lg bg-[var(--sv-line-2)] p-3 text-xs break-words">
        {error.message || "Unknown error"}
        {error.digest ? ` · ref ${error.digest}` : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="sv-btn sv-btn--ink" onClick={reset}>
          <RotateCw /> Try again
        </button>
        {/* A full reload on purpose: it clears whatever state led to the failure. */}
        <button type="button" className="sv-btn" onClick={() => window.location.assign("/shanghai-visa")}>
          All groups
        </button>
      </div>
    </div>
  );
}
