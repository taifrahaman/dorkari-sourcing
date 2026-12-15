"use client";

import { Alert, EmptyState } from "@/components/ui";
import { EnrichedCard } from "./EnrichedCard";
import { ExtractedCard } from "./ExtractedCard";
import type { BulkItem } from "./types";

interface BulkItemDetailProps {
    item: BulkItem;
    enriching: boolean;
    busy: boolean;
    onEnrich: () => void;
}

export function BulkItemDetail({
    item,
    enriching,
    busy,
    onEnrich,
}: BulkItemDetailProps) {
    if (item.extractionError) {
        return <Alert tone="warning">Extract failed: {item.extractionError}</Alert>;
    }
    if (!item.product) {
        return (
            <EmptyState
                title="Not extracted yet"
                description="This product URL has not been extracted."
            />
        );
    }

    return (
        <div className="space-y-4">
            {item.enrichError && (
                <Alert tone="error">Enrich failed: {item.enrichError}</Alert>
            )}
            <div className="grid gap-5 lg:grid-cols-2">
                <ExtractedCard
                    product={item.product}
                    enriched={Boolean(item.enriched)}
                    enriching={enriching}
                    onEnrich={onEnrich}
                    disableEnrich={busy && !enriching}
                />
                {item.enriched ? (
                    <EnrichedCard enriched={item.enriched} />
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