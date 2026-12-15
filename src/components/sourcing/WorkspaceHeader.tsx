"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui";

interface WorkspaceHeaderProps {
  adapterCount: number;
}

export function WorkspaceHeader({ adapterCount }: WorkspaceHeaderProps) {
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setGeminiConfigured(Boolean(data.geminiConfigured));
      })
      .catch(() => {
        if (!cancelled) setGeminiConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/85 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white">
            DS
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-tight text-zinc-900">Dorkari Sourcing</h1>
            <p className="text-xs text-zinc-500">Brand catalog extractor</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="neutral">
            {adapterCount} adapter{adapterCount === 1 ? "" : "s"}
          </Badge>
          {geminiConfigured === true && <Badge tone="success">Gemini connected</Badge>}
          {geminiConfigured === false && <Badge tone="warning">Gemini key missing</Badge>}
        </div>
      </div>
    </header>
  );
}
