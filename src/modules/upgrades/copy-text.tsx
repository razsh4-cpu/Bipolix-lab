"use client";

import { useState } from "react";
import { BUTTON_SECONDARY } from "@/components/ui";

export function CopyText({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input readOnly value={value} dir="ltr" onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm" />
      <button type="button" onClick={copy} className={BUTTON_SECONDARY}>
        {copied ? "הועתק ✓" : "העתקה"}
      </button>
    </div>
  );
}
