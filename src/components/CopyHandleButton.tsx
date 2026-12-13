"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyHandleButtonProps {
  value: string;
}

export function CopyHandleButton({ value }: CopyHandleButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#9adcc7] bg-white px-2.5 py-1 text-xs font-bold text-[#0f3d33] transition-colors hover:bg-[#aaf2dc]"
      aria-label={`Copy Discord handle ${value}`}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-[#0d7a61]" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      <span>{copied ? "Copied!" : "Copy"}</span>
    </button>
  );
}
