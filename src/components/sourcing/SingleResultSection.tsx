"use client";

import { Alert, EmptyState } from "@/components/ui";
import { downloadCsv } from "@/lib/sourcing/download-csv";
import { EnrichedCard } from "./EnrichedCard";
import { ExtractedCard } from "./ExtractedCard";
import type { SingleResult } from "./types";

interface SingleResultSectionProps {
  single: SingleResult;
  onEnrich: () => void;
}

export function SingleResultSection({ single, onEnrich }: SingleResultSectionProps) {
  const { product, enriched, enriching, extractionError, enrichError } = single;

  if (!product) {
    return (
      <div className="space-y-4">
        {extractionError && (
          <Alert tone="warning">Scrape succeeded, but extraction failed: {extractionError}</Alert>
        )}
        <EmptyState
          title="No product data extracted"
          description="The page was scraped but the adapter could not extract a product from it."
        />
      </div>
    );
  }

  const handleDownload = () => {
    if (!enriched) return;
    downloadCsv([{ raw: product, enriched }]);
  };

  return (
    <div className="space-y-4">
      {enrichError && <Alert tone="error">{enrichError}</Alert>}
      <div className="grid gap-5 lg:grid-cols-2">
        <ExtractedCard
          product={product}
          enriched={Boolean(enriched)}
          enriching={enriching}
          onEnrich={onEnrich}
        />
        {enriched ? (
          <EnrichedCard enriched={enriched} onDownloadCsv={handleDownload} />
        ) : (
          <EmptyState
            title="Not enriched yet"
            description="Click “Enrich with Gemini” on the extracted product to generate English + Bangla copy and translated specs."
            className="h-full"
          />
        )}
      </div>
    </div>
  );
}
