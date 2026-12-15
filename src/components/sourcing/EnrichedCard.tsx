"use client";

import { Badge, Button, Card, CardBody, CardHeader, CardTitle, Disclosure, Field } from "@/components/ui";
import type { EnrichedProduct } from "./types";

interface EnrichedCardProps {
  enriched: EnrichedProduct;
  onDownloadCsv?: () => void;
}

const DESCRIPTION_CLASSES =
  "rounded-lg border border-zinc-200 bg-white p-3 text-[13px] leading-relaxed text-zinc-800 [&_p]:mb-2 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1 [&_strong]:font-semibold";

export function EnrichedCard({ enriched, onDownloadCsv }: EnrichedCardProps) {
  return (
    <Card data-testid="enriched-panel">
      <CardHeader>
        <div className="flex min-w-0 items-center gap-2">
          <CardTitle>Enriched product</CardTitle>
          <Badge tone="info">Gemini</Badge>
        </div>
        {onDownloadCsv && (
          <Button variant="secondary" size="sm" onClick={onDownloadCsv}>
            Download CSV
          </Button>
        )}
      </CardHeader>
      <CardBody>
        <h2 className="text-base font-semibold leading-snug text-zinc-900">{enriched.nameEn}</h2>
        <p className="mt-1 text-sm text-zinc-600">{enriched.nameBn}</p>

        <dl className="mt-4 border-t border-zinc-100 pt-3">
          <Field label="Weight" mono>
            {enriched.weight ?? "—"}
          </Field>
          <Field label="Dimensions" mono>
            {enriched.dimensions ?? "—"}
          </Field>
          <Field label="Box contents">{enriched.boxContents.length} items</Field>
          <Field label="Specs">{enriched.specs.length} translated</Field>
        </dl>

        {enriched.boxContents.length > 0 && (
          <Disclosure summary={`Box contents (${enriched.boxContents.length})`} className="mt-3">
            <ul className="space-y-1 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[13px]">
              {enriched.boxContents.map((b, i) => (
                <li key={i}>
                  <span className="font-medium text-zinc-800">{b.en}</span>
                  <span className="text-zinc-500"> — {b.bn}</span>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}

        <div className="mt-4">
          <div className="mb-1 text-xs font-medium text-zinc-500">Description (EN)</div>
          <div
            data-testid="enriched-description-en"
            className={DESCRIPTION_CLASSES}
            dangerouslySetInnerHTML={{ __html: enriched.descriptionEn }}
          />
        </div>

        <div className="mt-3">
          <div className="mb-1 text-xs font-medium text-zinc-500">Description (BN)</div>
          <div
            data-testid="enriched-description-bn"
            className={DESCRIPTION_CLASSES}
            dangerouslySetInnerHTML={{ __html: enriched.descriptionBn }}
          />
        </div>

        {enriched.specs.length > 0 && (
          <Disclosure summary={`Translated specs (${enriched.specs.length})`} className="mt-3">
            <dl className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
              {enriched.specs.map((sp, i) => (
                <div key={i} className="px-3 py-2 text-[13px]">
                  <div>
                    <span className="font-medium text-zinc-700">{sp.labelEn}:</span>{" "}
                    <span className="text-zinc-900">{sp.valueEn}</span>
                  </div>
                  <div className="text-zinc-600">
                    <span className="font-medium">{sp.labelBn}:</span> {sp.valueBn}
                  </div>
                </div>
              ))}
            </dl>
          </Disclosure>
        )}
      </CardBody>
    </Card>
  );
}
