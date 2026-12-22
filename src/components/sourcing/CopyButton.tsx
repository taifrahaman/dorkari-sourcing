"use client";

import { useState } from "react";
import { cn } from "@/lib/ui/cn";

interface CopyButtonProps {
  /** Plain text value to copy. */
  value?: string;
  /** Optional HTML fragment to copy as rich text (`text/html` + `text/plain` fallback). */
  html?: string;
  label?: string;
  className?: string;
}

function htmlToPlainText(html: string): string {
  if (typeof document === "undefined") {
    return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
  const el = document.createElement("div");
  el.innerHTML = html;
  return (el.innerText || el.textContent || "").trim();
}

export function CopyButton({ value, html, label = "Copy", className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  if (!value && !html) return null;

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (html && typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const plain = value ?? htmlToPlainText(html);
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([plain], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(value ?? htmlToPlainText(html ?? ""));
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={cn(
        "inline-flex items-center rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-sans text-[11px] font-medium text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900",
        copied && "border-emerald-300 bg-emerald-50 text-emerald-700",
        className,
      )}
    >
      {copied ? "Copied" : label}
    </button>
  );
}
