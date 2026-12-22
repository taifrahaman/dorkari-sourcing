// src/components/sourcing/BulkPipeline.tsx

"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Input,
  ProgressBar,
} from "@/components/ui";
import { downloadCsv } from "@/lib/sourcing/download-csv";
import { cn } from "@/lib/ui/cn";
import type { BadgeTone } from "@/components/ui";
import { BulkItemDetail } from "./BulkItemDetail";
import type { BulkItem, BulkState } from "./types";

interface BulkPipelineProps {
  bulk: BulkState;
  onExtractAll: (resume?: boolean) => void;
  onEnrichAll: (limit?: number) => void;
  onEnrichItem: (index: number) => void;
  onStop: () => void;
}

function itemStatus(item: BulkItem): { tone: BadgeTone; label: string } {
  if (item.extractionError) return { tone: "danger", label: "Failed" };
  if (item.enriched) return { tone: "success", label: "Enriched" };
  if (item.product) return { tone: "info", label: "Extracted" };
  return { tone: "neutral", label: "Pending" };
}

function phaseInfo(bulk: BulkState): { text: string; tone: BadgeTone; pulse: boolean } {
  const { items, total, extracting, enriching, stopped } = bulk;
  const extracted = items.filter((i) => i.product).length;
  const enriched = items.filter((i) => i.enriched).length;
  const failed = items.filter((i) => i.extractionError).length;

  if (extracting) {
    return {
      text: `Extracting product ${Math.min(items.length + 1, total)} of ${total}`,
      tone: "info",
      pulse: true,
    };
  }
  if (enriching) {
    return {
      text: `Enriching ${enriched + 1} of ${extracted}`,
      tone: "info",
      pulse: true,
    };
  }
  if (stopped) {
    return {
      text: `Stopped — ${items.length} of ${total} extracted`,
      tone: "warning",
      pulse: false,
    };
  }
  if (failed > 0) {
    return {
      text: `${extracted} extracted · ${failed} failed`,
      tone: "warning",
      pulse: false,
    };
  }
  if (extracted === total && enriched === total) {
    return { text: "All complete — ready to download", tone: "success", pulse: false };
  }
  if (extracted === total) {
    return {
      text: `${total} extracted — enrich to continue`,
      tone: "info",
      pulse: false,
    };
  }
  return { text: "Waiting…", tone: "neutral", pulse: false };
}

export function BulkPipeline({
  bulk,
  onExtractAll,
  onEnrichAll,
  onEnrichItem,
  onStop,
}: BulkPipelineProps) {
  const { items, total, extracting, enriching, stopped, currentLabel } = bulk;
  const [elapsed, setElapsed] = useState(0);
  const [enrichLimitStr, setEnrichLimitStr] = useState("");

  const isBusy = extracting || enriching;
  const extractedCount = items.filter((i) => i.product).length;
  const enrichedCount = items.filter((i) => i.enriched).length;
  const remainingToEnrich = extractedCount - enrichedCount;
  const remainingToExtract = total - items.length;

  useEffect(() => {
    if (!isBusy) {
      setElapsed(0);
      return;
    }
    const startedAt = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [isBusy, extracting, enriching]);

  const phase = phaseInfo(bulk);

  const activeProgress = extracting
    ? { value: items.length, max: total, label: "Extraction" }
    : enriching
      ? { value: enrichedCount, max: extractedCount || 1, label: "Enrichment" }
      : null;

  const canEnrich = remainingToEnrich > 0 && !isBusy && !stopped;
  const canResume = stopped && remainingToExtract > 0 && !isBusy;
  const canDownload = enrichedCount > 0 && !isBusy;

  const enrichLimitNum = (() => {
    const trimmed = enrichLimitStr.trim();
    if (trimmed === "") return undefined;
    const n = parseInt(trimmed, 10);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  })();
  const toEnrichNow =
    enrichLimitNum !== undefined
      ? Math.min(enrichLimitNum, remainingToEnrich)
      : remainingToEnrich;

  const handleDownload = () => {
    const rows = items
      .filter((i) => i.product && i.enriched)
      .map((i) => ({ raw: i.product!, enriched: i.enriched! }));
    downloadCsv(rows);
  };

  return (
    <Card data-testid="bulk-results">
      <CardHeader>
        <div className="flex min-w-0 items-center gap-2">
          <CardTitle>Bulk pipeline</CardTitle>
          <Badge tone="neutral">{total} products</Badge>
        </div>

        <div className="flex items-center gap-2">
          {isBusy && (
            <Button variant="danger" size="sm" onClick={onStop}>
              Stop
            </Button>
          )}
          {canResume && (
            <Button variant="secondary" size="sm" onClick={() => onExtractAll(true)}>
              Continue extracting ({remainingToExtract} left)
            </Button>
          )}
          <Input
            type="number"
            min={1}
            max={remainingToEnrich || undefined}
            value={enrichLimitStr}
            onChange={(e) => setEnrichLimitStr(e.target.value)}
            placeholder={`All (${remainingToEnrich})`}
            className="h-8 w-24 px-2 text-xs"
            disabled={!canEnrich && !enriching}
            aria-label="Number of products to enrich"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onEnrichAll(enrichLimitNum)}
            loading={enriching}
            disabled={!canEnrich && !enriching}
          >
            {enriching
              ? "Enriching…"
              : enrichLimitNum !== undefined && toEnrichNow < remainingToEnrich
                ? `Enrich first ${toEnrichNow} of ${remainingToEnrich}`
                : `Enrich all (${remainingToEnrich} left)`}
          </Button>
          <Button size="sm" onClick={handleDownload} disabled={!canDownload}>
            Download CSV
          </Button>
        </div>
      </CardHeader>

      <CardBody>
        {/* Phase indicator */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone={phase.tone} className="gap-1.5">
            <span
              className={cn(
                "inline-block h-1.5 w-1.5 rounded-full",
                phase.pulse && "animate-pulse",
                phase.tone === "info" && "bg-blue-500",
                phase.tone === "success" && "bg-emerald-500",
                phase.tone === "warning" && "bg-amber-500",
                phase.tone === "danger" && "bg-red-500",
                phase.tone === "neutral" && "bg-zinc-400",
              )}
            />
            {phase.text}
          </Badge>
          {isBusy && elapsed > 0 && (
            <span className="font-mono text-[11px] text-zinc-400">{elapsed}s</span>
          )}
          {isBusy && currentLabel && (
            <span className="max-w-md truncate font-mono text-[11px] text-zinc-500">
              · {currentLabel}
            </span>
          )}
        </div>

        {/* Active progress bar */}
        {activeProgress && (
          <div className="mb-3">
            <div className="mb-1 flex items-center justify-between text-xs text-zinc-500">
              <span>{activeProgress.label}</span>
              <span className="font-mono text-zinc-700">
                {activeProgress.value}/{activeProgress.max}
              </span>
            </div>
            <ProgressBar
              value={activeProgress.value}
              max={activeProgress.max}
              tone={extracting ? "primary" : "success"}
            />
          </div>
        )}

        {/* Summary stats — always visible */}
        <div className="grid grid-cols-3 gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs">
          <div>
            <div className="text-zinc-500">Extracted</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-zinc-900">
              {items.length}/{total}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">Enriched</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-zinc-900">
              {enrichedCount}/{total}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">Failed</div>
            <div
              className={cn(
                "mt-0.5 font-mono text-sm font-medium",
                items.filter((i) => i.extractionError).length > 0
                  ? "text-red-600"
                  : "text-zinc-900",
              )}
            >
              {items.filter((i) => i.extractionError).length}
            </div>
          </div>
        </div>

        {/* Product list — expandable rows */}
        <div className="mt-4 overflow-hidden rounded-lg border border-zinc-200">
          {items.map((item, i) => {
            const st = itemStatus(item);
            const itemEnriching = enriching && bulk.activeIndex === i;
            return (
              <details
                key={i}
                className="group border-b border-zinc-100 last:border-b-0"
              >
                <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2 hover:bg-zinc-50 [&::-webkit-details-marker]:hidden">
                  <span className="inline-block text-[10px] text-zinc-400 transition-transform group-open:rotate-90">
                    ▶
                  </span>
                  <Badge tone={st.tone}>{st.label}</Badge>
                  <div className="min-w-0 flex-1">
                    {item.product ? (
                      <div>
                        <div className="truncate font-medium text-zinc-900">
                          {item.product.title}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500">
                          {item.product.sourceItemCode}
                        </div>
                      </div>
                    ) : (
                      <span className="break-all font-mono text-[11px] text-zinc-500">
                        {item.url}
                      </span>
                    )}
                  </div>
                  <span className="hidden max-w-[280px] truncate text-xs text-zinc-500 sm:block">
                    {item.extractionError
                      ? "Extract failed"
                      : item.enrichError
                        ? "Enrich failed"
                        : item.enriched
                          ? item.enriched.nameEn
                          : item.product
                            ? item.product.priceText
                              ? `${item.product.priceText} / ${item.product.comparePriceText} / ${item.product.costPriceText}`
                              : "Awaiting enrichment"
                            : "—"}
                  </span>
                </summary>
                <div className="border-t border-zinc-100 bg-zinc-50 p-4">
                  <BulkItemDetail
                    item={item}
                    enriching={itemEnriching}
                    busy={isBusy}
                    onEnrich={() => onEnrichItem(i)}
                  />
                </div>
              </details>
            );
          })}
          {items.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-zinc-400">
              Starting extraction…
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}