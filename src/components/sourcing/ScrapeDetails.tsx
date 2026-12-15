"use client";

import { Card, CardBody, CardHeader, CardTitle, CodeBlock, Disclosure } from "@/components/ui";
import type { ScrapeResult } from "./types";

interface ScrapeDetailsProps {
  scrape: ScrapeResult;
}

export function ScrapeDetails({ scrape }: ScrapeDetailsProps) {
  const htmlKb = Math.round(scrape.html.length / 1024);
  const htmlDisplay =
    scrape.html.length > 50_000
      ? scrape.html.slice(0, 50_000) + "\n... (truncated for display)"
      : scrape.html;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Scrape details</CardTitle>
        <span className="font-mono text-[11px] text-zinc-400">{scrape.durationMs} ms</span>
      </CardHeader>
      <CardBody className="space-y-4">
        <Disclosure summary={`Raw HTML (${htmlKb} KB)`}>
          <CodeBlock code={htmlDisplay} />
        </Disclosure>

        <Disclosure summary={`Network (${scrape.network.length} requests)`}>
          {scrape.network.length === 0 ? (
            <p className="text-xs text-zinc-500">No JSON/XHR requests captured.</p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] text-zinc-600">
              {scrape.network.map((n, i) => (
                <li key={i} className="break-all">
                  {n.method} {n.status} [{n.contentType?.split(";")[0] ?? "?"}]{" "}
                  {n.body ? `${n.body.length}b` : n.bodyError ?? "no-body"} — {n.url}
                </li>
              ))}
            </ul>
          )}
        </Disclosure>
      </CardBody>
    </Card>
  );
}
