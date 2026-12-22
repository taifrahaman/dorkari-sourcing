// src/hooks/use-sourcing.ts

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { classifyUrl, detectBrandFromUrl } from "@/lib/sourcing/url";
import type {
  AdapterSummary,
  BulkItem,
  BulkState,
  DiscoverResult,
  EnrichedProduct,
  ExtractResponse,
  SingleResult,
} from "@/components/sourcing/types";

const EXTRACT_DELAY_MS = 250;
const ENRICH_DELAY_MS = 4000;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

export function useSourcing() {
  const [adapters, setAdapters] = useState<AdapterSummary[]>([]);
  const [brand, setBrand] = useState("");
  const [url, setUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [single, setSingle] = useState<SingleResult | null>(null);
  const [discovery, setDiscovery] = useState<DiscoverResult | null>(null);
  const [bulk, setBulk] = useState<BulkState | null>(null);

  const stopRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/adapters")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const list: AdapterSummary[] = data.adapters ?? [];
        setAdapters(list);
        if (list[0]) setBrand((b) => b || list[0].id);
      })
      .catch((e) => {
        if (!cancelled) setError(`Failed to load adapters: ${e.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-select the brand dropdown from a pasted URL.
  // Fires on every url change (paste, type, clear). If the hostname matches
  // a known adapter, we flip to it — a manual dropdown change afterwards is
  // still respected until the URL changes again.
  useEffect(() => {
    const detected = detectBrandFromUrl(url);
    if (detected) setBrand(detected);
  }, [url]);

  const resetResults = useCallback(() => {
    setSingle(null);
    setDiscovery(null);
    setBulk(null);
    setError(null);
  }, []);

  const submit = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!brand || !url || submitting) return;

      resetResults();
      setSubmitting(true);

      try {
        const kind = classifyUrl(url, brand);
        if (kind === "listing") {
          const res = await fetch("/api/discover", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ brand, url }),
          });
          const data = await res.json();
          if (!res.ok) {
            setError(`${data.error ?? "Discover failed"}${data.message ? `: ${data.message}` : ""}`);
          } else {
            setDiscovery(data as DiscoverResult);
          }
        } else {
          const res = await fetch("/api/extract", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ brand, url }),
          });
          const data = (await res.json()) as ExtractResponse;
          if (!res.ok) {
            setError(`${data.error ?? "Extract failed"}${data.message ? `: ${data.message}` : ""}`);
          } else {
            const products = data.products ?? (data.product ? [data.product] : []);
            if (products.length > 1) {
              // Multi-product URL (e.g. SSG variants) → show in bulk view.
              setBulk({
                items: products.map((p) => ({ url, product: p, enriched: null })),
                total: products.length,
                extracting: false,
                enriching: false,
                activeIndex: null,
                currentLabel: null,
                stopped: false,
              });
            } else {
              setSingle({
                scrape: data.scrape ?? null,
                product: products[0] ?? null,
                extractionError: data.extractionError,
                enriched: null,
                enrichError: undefined,
                enriching: false,
              });
            }
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setSubmitting(false);
      }
    },
    [brand, url, submitting, resetResults],
  );

  const enrichSingle = useCallback(async () => {
    if (!single?.product) return;
    const product = single.product;
    setSingle((s) => (s ? { ...s, enriching: true, enrichError: undefined } : s));

    try {
      const res = await fetch("/api/enrich", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ product }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = `${data.error ?? "Enrich failed"}${data.message ? `: ${data.message}` : ""}`;
        setSingle((s) => (s ? { ...s, enriching: false, enrichError: msg } : s));
      } else {
        setSingle((s) =>
          s
            ? { ...s, enriching: false, enriched: data.enriched as EnrichedProduct, enrichError: undefined }
            : s,
        );
      }
    } catch (err) {
      setSingle((s) =>
        s ? { ...s, enriching: false, enrichError: err instanceof Error ? err.message : String(err) } : s,
      );
    }
  }, [single]);

  const extractAll = useCallback(
    async (limit?: number, resume = false) => {
      if (!discovery) return;
      const discoveryTotal = discovery.productUrls.length;
      if (discoveryTotal === 0) return;

      const existing = bulk?.items ?? [];
      const items: BulkItem[] = existing.length > 0 ? [...existing] : [];
      const startIndex = items.length;

      let targetTotal: number;
      if (resume) {
        targetTotal = bulk?.total ?? discoveryTotal;
      } else if (limit !== undefined) {
        targetTotal = Math.min(Math.max(1, limit), discoveryTotal);
      } else {
        targetTotal = discoveryTotal;
      }

      if (startIndex >= targetTotal) return;

      stopRef.current = false;
      abortRef.current = new AbortController();
      const signal = abortRef.current.signal;

      setBulk({
        items: [...items],
        total: targetTotal,
        extracting: true,
        enriching: false,
        activeIndex: startIndex,
        currentLabel: discovery.productUrls[startIndex] ?? null,
        stopped: false,
      });

      for (let i = startIndex; i < targetTotal; i++) {
        if (stopRef.current || signal.aborted) break;

        setBulk((prev) =>
          prev
            ? { ...prev, activeIndex: i, currentLabel: discovery.productUrls[i] }
            : prev,
        );

        const productUrl = discovery.productUrls[i];
        try {
          const res = await fetch("/api/extract", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ brand, url: productUrl }),
            signal,
          });
          const data = await res.json();
          const products = res.ok
            ? (data.products ?? (data.product ? [data.product] : []))
            : [];
          if (products.length === 0) {
            items.push({
              url: productUrl,
              product: null,
              enriched: null,
              extractionError: res.ok
                ? data.extractionError
                : (data.error ?? `HTTP ${res.status}`),
            });
          } else {
            for (const p of products) {
              items.push({ url: productUrl, product: p, enriched: null });
            }
          }
        } catch (err) {
          if ((err as Error)?.name === "AbortError") break;
          items.push({
            url: productUrl,
            product: null,
            enriched: null,
            extractionError: err instanceof Error ? err.message : String(err),
          });
        }

        const isLast = i === targetTotal - 1;
        const nextIndex = isLast || stopRef.current ? null : i + 1;
        setBulk((prev) =>
          prev
            ? {
                ...prev,
                items: [...items],
                total: items.length,
                extracting: !isLast && !stopRef.current,
                activeIndex: nextIndex,
                currentLabel: nextIndex === null ? null : discovery.productUrls[nextIndex],
              }
            : prev,
        );

        if (!isLast && !stopRef.current && !signal.aborted) {
          await sleep(EXTRACT_DELAY_MS, signal);
        }
      }

      setBulk((prev) =>
        prev
          ? {
              ...prev,
              extracting: false,
              activeIndex: null,
              currentLabel: null,
              stopped: stopRef.current,
            }
          : prev,
      );
    },
    [discovery, brand, bulk],
  );

  const enrichAll = useCallback(async (limit?: number) => {
    if (!bulk) return;
    const items = [...bulk.items];
    const total = bulk.total;
    const pendingAll = items
      .map((it, idx) => (it.product && !it.enriched ? idx : -1))
      .filter((i) => i >= 0);
    if (pendingAll.length === 0) return;
    const pending =
      limit !== undefined ? pendingAll.slice(0, Math.max(1, limit)) : pendingAll;

    stopRef.current = false;
    abortRef.current = new AbortController();
    const signal = abortRef.current.signal;

    setBulk({
      items: [...items],
      total,
      extracting: false,
      enriching: true,
      activeIndex: pending[0],
      currentLabel: items[pending[0]]?.product?.title ?? null,
      stopped: false,
    });

    for (let k = 0; k < pending.length; k++) {
      if (stopRef.current || signal.aborted) break;

      const idx = pending[k];
      const row = items[idx];
      if (!row.product) continue;

      setBulk((prev) =>
        prev
          ? { ...prev, activeIndex: idx, currentLabel: row.product?.title ?? null }
          : prev,
      );

      try {
        const res = await fetch("/api/enrich", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ product: row.product }),
          signal,
        });
        const data = await res.json();
        if (res.ok) {
          items[idx] = { ...row, enriched: data.enriched as EnrichedProduct, enrichError: undefined };
        } else {
          items[idx] = { ...row, enrichError: data.error ?? `HTTP ${res.status}` };
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") break;
        items[idx] = { ...row, enrichError: err instanceof Error ? err.message : String(err) };
      }

      const isLast = k === pending.length - 1;
      setBulk((prev) =>
        prev
          ? {
              ...prev,
              items: [...items],
              enriching: !isLast && !stopRef.current,
              activeIndex: isLast || stopRef.current ? null : pending[k + 1],
              currentLabel:
                isLast || stopRef.current
                  ? null
                  : items[pending[k + 1]]?.product?.title ?? null,
            }
          : prev,
      );

      if (!isLast && !stopRef.current && !signal.aborted) {
        await sleep(ENRICH_DELAY_MS, signal);
      }
    }

    setBulk((prev) =>
      prev
        ? {
            ...prev,
            enriching: false,
            activeIndex: null,
            currentLabel: null,
            stopped: stopRef.current,
          }
        : prev,
    );
  }, [bulk]);

  const enrichOne = useCallback(
    async (index: number) => {
      const row = bulk?.items[index];
      if (!row?.product) return;
      const product = row.product;

      setBulk((prev) =>
        prev
          ? {
              ...prev,
              enriching: true,
              activeIndex: index,
              currentLabel: product.title ?? null,
            }
          : prev,
      );

      try {
        const res = await fetch("/api/enrich", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ product }),
        });
        const data = await res.json();
        setBulk((prev) => {
          if (!prev) return prev;
          const items = prev.items.map((it, i) =>
            i === index
              ? res.ok
                ? { ...it, enriched: data.enriched as EnrichedProduct, enrichError: undefined }
                : { ...it, enrichError: data.error ?? `HTTP ${res.status}` }
              : it,
          );
          return { ...prev, items, enriching: false, activeIndex: null, currentLabel: null };
        });
      } catch (err) {
        setBulk((prev) => {
          if (!prev) return prev;
          const items = prev.items.map((it, i) =>
            i === index
              ? { ...it, enrichError: err instanceof Error ? err.message : String(err) }
              : it,
          );
          return { ...prev, items, enriching: false, activeIndex: null, currentLabel: null };
        });
      }
    },
    [bulk],
  );

  const stop = useCallback(() => {
    stopRef.current = true;
    abortRef.current?.abort();
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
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
  };
}
