// src/components/sourcing/DiscoveryCard.tsx

"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, CardBody, CardHeader, CardTitle, Disclosure, Input } from "@/components/ui";
import type { DiscoverResult } from "./types";

interface DiscoveryCardProps {
  discovery: DiscoverResult;
  extracting: boolean;
  extractedCount: number;
  onExtractAll: (limit: number) => void;
}

export function DiscoveryCard({
  discovery,
  extracting,
  extractedCount,
  onExtractAll,
}: DiscoveryCardProps) {
  const count = discovery.productUrls.length;
  const [limitStr, setLimitStr] = useState(String(count));

  useEffect(() => {
    setLimitStr(String(count));
  }, [count]);

  const parsedLimit = (() => {
    const n = parseInt(limitStr, 10);
    if (!Number.isFinite(n) || n < 1) return count || 1;
    return Math.min(n, count);
  })();

  const nothingToDo = count > 0 && parsedLimit <= extractedCount;

  return (
    <Card data-testid="discovery-panel">
      <CardHeader>
        <div className="flex min-w-0 items-center gap-2">
          <CardTitle>Discovered products</CardTitle>
          <Badge tone="info">{count} links</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={1}
            max={count || undefined}
            value={limitStr}
            onChange={(e) => setLimitStr(e.target.value)}
            className="h-8 w-16 px-2 text-xs"
            disabled={count === 0 || extracting}
            aria-label="Number of products to extract"
          />
          <span className="text-xs text-zinc-500">of {count}</span>
          <Button
            onClick={() => onExtractAll(parsedLimit)}
            loading={extracting}
            disabled={count === 0 || nothingToDo || extracting}
            size="sm"
          >
            {extracting
              ? "Extracting…"
              : nothingToDo
                ? `Already extracted ${extractedCount}`
                : `Extract ${parsedLimit}`}
          </Button>
        </div>
      </CardHeader>
      <CardBody>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-zinc-600">
          <span>
            <span className="font-semibold text-zinc-900">{count}</span> product links
          </span>
          <span>
            <span className="font-semibold text-zinc-900">{discovery.listingPagesVisited.length}</span> listing pages
          </span>
        </div>

        {count > 0 && (
          <Disclosure summary={`Product URLs (${count})`} className="mt-3">
            <ul className="max-h-56 space-y-0.5 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] text-zinc-600">
              {discovery.productUrls.map((u, i) => (
                <li key={i} className="break-all px-1 py-0.5">
                  {u}
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
      </CardBody>
    </Card>
  );
}