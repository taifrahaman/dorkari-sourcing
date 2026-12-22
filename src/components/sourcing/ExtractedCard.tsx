// src/components/sourcing/ExtractedCard.tsx

"use client";

import { useState } from "react";
import { Badge, Button, Card, CardBody, CardHeader, CardTitle, Disclosure, Field } from "@/components/ui";
import { cn } from "@/lib/ui/cn";
import { CopyButton } from "./CopyButton";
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

interface SpecGroup {
  name: string;
  title: string;
  pairs: { label: string; value: string }[];
}

const UNGROUPED = "__ungrouped__";

function groupSpecPairs(pairs: { label: string; value: string }[]): SpecGroup[] {
  const order: string[] = [];
  const map = new Map<string, { label: string; value: string }[]>();

  for (const p of pairs) {
    const idx = p.label.indexOf(" - ");
    const group = idx === -1 ? UNGROUPED : p.label.slice(0, idx);
    const label = idx === -1 ? p.label : p.label.slice(idx + 3);
    if (!map.has(group)) {
      map.set(group, []);
      order.push(group);
    }
    map.get(group)!.push({ label, value: p.value });
  }

  return order.map((name) => ({
    name,
    title: name === UNGROUPED ? "Other" : name,
    pairs: map.get(name)!,
  }));
}

function SpecTabs({ groups }: { groups: SpecGroup[] }) {
  const [active, setActive] = useState(groups[0]?.name ?? "");
  const current = groups.find((g) => g.name === active) ?? groups[0];
  if (!current) return null;

  const copyValue = current.pairs
    .map((p) => `${p.label}\t${p.value}`)
    .join("\n");

  return (
    <div>
      <div className="flex flex-wrap gap-1 border-b border-zinc-200">
        {groups.map((g) => (
          <button
            key={g.name}
            type="button"
            onClick={() => setActive(g.name)}
            className={cn(
              "rounded-t-md px-3 py-1.5 text-xs font-medium transition",
              active === g.name
                ? "border border-b-0 border-zinc-200 bg-white text-zinc-900"
                : "border border-transparent text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800",
            )}
          >
            {g.title}
          </button>
        ))}
      </div>

      <div className="mb-2 mt-2 flex items-center justify-end">
        <CopyButton value={copyValue} label="Copy (TSV)" />
      </div>

      <dl className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
        {current.pairs.map((pair, i) => (
          <div
            key={i}
            className="grid grid-cols-[minmax(120px,200px)_1fr] gap-3 px-3 py-1.5 text-[13px]"
          >
            <dt className="font-medium text-zinc-600">{pair.label}</dt>
            <dd className="min-w-0 break-words text-zinc-900">{pair.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ExtractedCard({
  product,
  enriched,
  enriching,
  onEnrich,
  disableEnrich = false,
}: ExtractedCardProps) {
  const description = product.descriptionText;
  const specGroups = groupSpecPairs(product.specPairs);
  const hasGroups = specGroups.some((g) => g.name !== UNGROUPED);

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
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold leading-snug text-zinc-900">{product.title}</h2>
          <CopyButton value={product.title} label="Copy title" className="shrink-0" />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <span>{product.brandText}</span>
          <span>·</span>
          <StockBadge stockText={product.stockText} />
          {product.priceText && (
            <>
              <span>·</span>
              <span className="font-semibold text-zinc-800">৳{product.priceText}</span>
              {product.comparePriceText && (
                <span className="text-zinc-400 line-through">৳{product.comparePriceText}</span>
              )}
            </>
          )}
        </div>

        <dl className="mt-4 border-t border-zinc-100 pt-3">
          <Field label="SKU" mono>
            {product.sourceItemCode}
          </Field>
          <Field label="Selling price" mono>
            <span className="inline-flex items-center gap-2">
              <span>{product.priceText ?? "—"}</span>
              <CopyButton value={product.priceText} />
            </span>
          </Field>
          <Field label="Compare at price" mono>
            <span className="inline-flex items-center gap-2">
              <span>{product.comparePriceText ?? "—"}</span>
              <CopyButton value={product.comparePriceText} />
            </span>
          </Field>
          <Field label="Cost price" mono>
            <span className="inline-flex items-center gap-2">
              <span>{product.costPriceText ?? "—"}</span>
              <CopyButton value={product.costPriceText} />
            </span>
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
            {hasGroups ? (
              <SpecTabs groups={specGroups} />
            ) : (
              <>
                <div className="mb-2 flex items-center justify-end">
                  <CopyButton
                    value={product.specPairs.map((p) => `${p.label}\t${p.value}`).join("\n")}
                    label="Copy all (TSV)"
                  />
                </div>
                <dl className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                  {product.specPairs.map((pair, i) => (
                    <div key={i} className="grid grid-cols-[minmax(120px,200px)_1fr] gap-3 px-3 py-1.5 text-[13px]">
                      <dt className="font-medium text-zinc-600">{pair.label}</dt>
                      <dd className="min-w-0 break-words text-zinc-900">{pair.value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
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