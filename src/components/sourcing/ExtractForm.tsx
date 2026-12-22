// src/components/sourcing/ExtractForm.tsx

"use client";

import { Button, Card, CardBody, Input, Label, Select } from "@/components/ui";
import { classifyUrl } from "@/lib/sourcing/url";
import type { AdapterSummary } from "./types";

interface ExtractFormProps {
  adapters: AdapterSummary[];
  brand: string;
  onBrandChange: (value: string) => void;
  url: string;
  onUrlChange: (value: string) => void;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

function UrlTypeHint({ url, brand }: { url: string; brand: string }) {
  if (!url.trim()) return null;
  const kind = classifyUrl(url, brand);
  if (kind === "listing") {
    return (
      <p className="text-xs font-medium text-blue-600">
        Category detected — all product links will be discovered first.
      </p>
    );
  }
  if (kind === "product") {
    return <p className="text-xs font-medium text-emerald-600">Product detected — single extraction.</p>;
  }
  return null;
}

export function ExtractForm({
  adapters,
  brand,
  onBrandChange,
  url,
  onUrlChange,
  submitting,
  onSubmit,
}: ExtractFormProps) {
  return (
    <Card>
      <CardBody>
        <form onSubmit={onSubmit}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="w-full sm:w-56">
              <Label htmlFor="brand" className="mb-1.5 block">
                Brand
              </Label>
              <Select id="brand" value={brand} onChange={(e) => onBrandChange(e.target.value)}>
                {adapters.length === 0 && <option value="">Loading…</option>}
                {adapters.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0 flex-1">
              <Label htmlFor="url" className="mb-1.5 block">
                URL
              </Label>
              <Input
                id="url"
                type="url"
                value={url}
                onChange={(e) => onUrlChange(e.target.value)}
                placeholder="Paste product link or Category link"
              />
            </div>
            <Button type="submit" loading={submitting} disabled={!brand || !url} className="sm:w-32">
              {submitting ? "Working…" : "Extract"}
            </Button>
          </div>

          <div className="mt-2 min-h-4">
            <UrlTypeHint url={url} brand={brand} />
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
