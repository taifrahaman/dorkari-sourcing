// src/components/sourcing/SourcingWorkspace.tsx

"use client";

import { Alert, EmptyState } from "@/components/ui";
import { useSourcing } from "@/hooks/use-sourcing";
import { BulkPipeline } from "./BulkPipeline";
import { DiscoveryCard } from "./DiscoveryCard";
import { ExtractForm } from "./ExtractForm";
import { ScrapeDetails } from "./ScrapeDetails";
import { SingleResultSection } from "./SingleResultSection";
import { WorkspaceHeader } from "./WorkspaceHeader";

export function SourcingWorkspace() {
  const {
    adapters,
    brand,
    setBrand,
    url,
    setUrl,
    submitting,
    error,
    clearError,
    single,
    discovery,
    bulk,
    submit,
    enrichSingle,
    extractAll,
    enrichAll,
    enrichOne,
    stop,
  } = useSourcing();

  const idle = !submitting && !single && !discovery && !bulk && !error;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <WorkspaceHeader adapterCount={adapters.length} />

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-5">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900">Product extraction</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-500">
            Extract product data from Vision — single products or entire categories — enrich with Gemini,
            and export CSV for Dorkari Jinish.
          </p>
        </div>

        <ExtractForm
          adapters={adapters}
          brand={brand}
          onBrandChange={setBrand}
          url={url}
          onUrlChange={setUrl}
          submitting={submitting}
          onSubmit={submit}
        />

        {error && (
          <Alert tone="error" className="mt-4" onDismiss={clearError}>
            {error}
          </Alert>
        )}

        <div className="mt-6 space-y-5">
          {single && <SingleResultSection single={single} onEnrich={enrichSingle} />}

          {discovery && (
            <DiscoveryCard
              discovery={discovery}
              extracting={Boolean(bulk?.extracting)}
              extractedCount={bulk?.items.length ?? 0}
              onExtractAll={(limit) => extractAll(limit, false)}
            />
          )}

          {bulk && (
            <BulkPipeline
              bulk={bulk}
              onExtractAll={(resume) => extractAll(undefined, Boolean(resume))}
              onEnrichAll={(limit) => enrichAll(limit)}
              onEnrichItem={enrichOne}
              onStop={stop}
            />
          )}

          {single?.scrape && <ScrapeDetails scrape={single.scrape} />}

          {idle && (
            <EmptyState
              title="No data yet"
              description="Paste a product URL to extract one product, or a category URL to discover every product in it."
              icon={
                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              }
            />
          )}
        </div>
      </main>

      <footer className="mx-auto max-w-6xl px-6 pb-8 text-xs text-zinc-400">
        Dorkari Sourcing · internal tool
      </footer>
    </div>
  );
}
