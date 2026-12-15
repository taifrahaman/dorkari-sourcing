// src/components/sourcing/ExtractedCard.tsx

"use client";

import { Badge, Button, Card, CardBody, CardHeader, CardTitle, Disclosure, Field } from "@/components/ui";
import type { RawProduct } from "./types";

interface ExtractedCardProps {
  product: RawProduct;
  enriched: boolean;
  enriching: boolean;
  onEnrich: () => void;
  disableEnrich?: boolean;
}
function StockBadge({ stockText }: { stockText?: string }) {
  if (!stockText) return <span className="text-zinc-400">—</span>;
  if (/InStock/i.test(stockText)) return <Badge tone="success">In stock</Badge>;
  if (/OutOfStock/i.test(stockText)) return <Badge tone="danger">Out of stock</Badge>;
  return <span className="font-mono text-xs">{stockText}</span>;
}

export function ExtractedCard({
  product,
  enriched,
  enriching,
  onEnrich,
  disableEnrich = false,
}: ExtractedCardProps) {
  const description = product.descriptionText;

  return (
    <Card data-testid="product-panel">
      <CardHeader>
        <div className="flex min-w-0 items-center gap-2">
          <CardTitle>Extracted product</CardTitle>
          <Badge tone="neutral" className="font-mono">
            {product.sourceItemCode}
          </Badge>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={onEnrich}
          loading={enriching}
          disabled={disableEnrich}
        >
          {enriching ? "Enriching…" : enriched ? "Re-enrich with Gemini" : "Enrich with Gemini"}
        </Button>
      </CardHeader>
      <CardBody>
        <h2 className="text-base font-semibold leading-snug text-zinc-900">{product.title}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <span>{product.brandText}</span>
          <span>·</span>
          <StockBadge stockText={product.stockText} />
          {product.priceText && (
            <>
              <span>·</span>
              <span className="font-semibold text-zinc-800">৳{product.priceText}</span>
            </>
          )}
        </div>

        <dl className="mt-4 border-t border-zinc-100 pt-3">
          <Field label="SKU" mono>
            {product.sourceItemCode}
          </Field>
          <Field label="Category">{product.categoryBreadcrumb.join(" → ") || "—"}</Field>
          <Field label="Weight" mono>
            {product.weight ?? "—"}
          </Field>
          <Field label="Dimensions" mono>
            {product.dimensions ?? "—"}
          </Field>
          <Field label="Description">
            {description ? (
              <span className="text-zinc-700">{description.length} chars</span>
            ) : (
              <span className="text-zinc-400">—</span>
            )}
          </Field>
        </dl>

        {description && (
          <Disclosure summary={`Description text (${description.length} chars)`} className="mt-3">
            <p className="max-h-64 overflow-auto whitespace-pre-line rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[13px] leading-relaxed text-zinc-700">
              {description}
            </p>
          </Disclosure>
        )}

        {product.specPairs.length > 0 && (
          <Disclosure summary={`Specifications (${product.specPairs.length})`} defaultOpen className="mt-3">
            <dl className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
              {product.specPairs.map((pair, i) => (
                <div key={i} className="grid grid-cols-[minmax(120px,200px)_1fr] gap-3 px-3 py-1.5 text-[13px]">
                  <dt className="font-medium text-zinc-600">{pair.label}</dt>
                  <dd className="min-w-0 break-words text-zinc-900">{pair.value}</dd>
                </div>
              ))}
            </dl>
          </Disclosure>
        )}

        {product.imageUrls.length > 0 && (
          <Disclosure summary={`Images (${product.imageUrls.length})`} className="mt-3">
            <div className="flex flex-wrap gap-2">
              {product.imageUrls.map((u, i) => (
                <a key={i} href={u} target="_blank" rel="noreferrer" className="group">
                  <img
                    src={u}
                    alt={`${product.title} image ${i + 1}`}
                    loading="lazy"
                    className="h-16 w-16 rounded-lg border border-zinc-200 object-cover transition group-hover:border-zinc-400"
                  />
                </a>
              ))}
            </div>
          </Disclosure>
        )}
      </CardBody>
    </Card>
  );
}
