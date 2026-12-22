// src/lib/core/enrich.ts

import { z } from "zod";
import type { EnrichedProduct, RawProduct } from "./types";

const DEFAULT_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

/**
 * Gemini's free tier regularly fails transiently: 429 rate limit, 500/503
 * server errors, safety-filtered empty responses, truncated JSON, or a
 * hung connection. Retry the whole "call + parse" step 3 more times with
 * increasing delays (30s, 45s, 60s). A per-attempt timeout ensures a
 * hanging request aborts (instead of blocking forever) so retry can fire.
 */
const RETRY_DELAYS_MS = [30_000, 45_000, 60_000] as const;
const PER_ATTEMPT_TIMEOUT_MS = 90_000;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  sleep: (ms: number) => Promise<void>,
  delaysMs: readonly number[],
  label: string,
): Promise<T> {
  const totalAttempts = delaysMs.length + 1;
  let lastError: Error = new Error("retryWithBackoff: no attempts ran");

  for (let attempt = 1; attempt <= totalAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < totalAttempts) {
        const delay = delaysMs[attempt - 1];
        console.warn(
          `[enrich] ${label} attempt ${attempt}/${totalAttempts} failed: ${lastError.message} — retrying in ${delay / 1000}s`,
        );
        await sleep(delay);
      }
    }
  }
  throw lastError;
}

export const BRAND_PAGE_NAME = "Dorkari Jinish BD";
export const BRAND_FACEBOOK_URL =
  "https://www.facebook.com/people/Dorkari-Jinish-BD/61592903391021/";

export function appendBrandFooter(html: string, lang: "en" | "bn"): string {
  if (html.includes(BRAND_FACEBOOK_URL)) return html;
  const link = `<strong><a href="${BRAND_FACEBOOK_URL}" target="_blank" rel="noopener noreferrer">${BRAND_PAGE_NAME}</a></strong>`;
  const footer =
    lang === "en"
      ? `<p>Order authentic products from ${link} for fast, reliable delivery across Bangladesh.</p>`
      : `<p>বাংলাদেশের যেকোনো প্রান্তে দ্রুত ডেলিভারি ও আসল পণ্য পেতে অর্ডার করুন ${link} পেজ থেকে।</p>`;
  return `${html.trim()}${footer}`;
}

const EnrichedSpecSchema = z.object({
  labelEn: z.string(),
  valueEn: z.string(),
  labelBn: z.string(),
  valueBn: z.string(),
});

const EnrichedBoxContentSchema = z.object({
  en: z.string(),
  bn: z.string(),
});

// Gemini's responsibility — NO weight, NO dimensions
const GeminiResponseSchema = z.object({
  nameEn: z.string().min(1),
  nameBn: z.string().min(1),
  descriptionEn: z.string().min(1),
  descriptionBn: z.string().min(1),
  specs: z.array(EnrichedSpecSchema),
  boxContents: z.array(EnrichedBoxContentSchema),
});

export class EnrichConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnrichConfigError";
  }
}

const VOICE_EXAMPLES = `
VOICE EXAMPLES (English — match this tone, structure, and formatting):

Example 1:
<p>Boil larger batches of water safely and efficiently with the VISION 2.3L Double-Wall Electric Kettle (VIS-EK-011). Built with an insulated double-wall body, it keeps the exterior cool to the touch while helping retain heat longer inside.</p>
<ul>
<li><strong>Double-Wall Cool-Touch Insulation:</strong> Insulated double-wall design protects hands from accidental burns and helps keep boiled water warm longer.</li>
</ul>
`.trim();


export function buildEnrichPrompt(raw: RawProduct): string {
  const rawInput = {
    sourceItemCode: raw.sourceItemCode,
    title: raw.title,
    brandText: raw.brandText,
    descriptionText: raw.descriptionText ?? "",
    specPairs: raw.specPairs,
    categoryBreadcrumb: raw.categoryBreadcrumb,
  };

  return `
You are an automated JSON generator writing SEO-optimized product copy for ${BRAND_PAGE_NAME}.
You MUST output pure JSON matching the requested schema.
DO NOT output any thinking, explanations, or chain-of-thought.

Your job: transform the raw scraped product data below into an accurate, useful,
customer-facing product entry in English and Bangla for shoppers in Bangladesh.

ACCURACY RULES (these override every other rule):
- Use only facts found in RAW PRODUCT DATA. Never invent features, materials,
  compatibility, safety claims, warranty, price, stock, or delivery promises.
- You may explain what a listed fact means for the buyer, without adding new facts.
- If the data is thin, write less. Never pad.
- The voice examples show style only. Do not copy their facts.

OUTPUT RULES:
1. Return ONLY a JSON object matching this exact shape:
   {
     "nameEn": string,
     "nameBn": string,
     "descriptionEn": string,
     "descriptionBn": string,
     "specs": [ { "labelEn": string, "valueEn": string, "labelBn": string, "valueBn": string } ],
     "boxContents": [ { "en": string, "bn": string } ]
   }
2. descriptionEn and descriptionBn must be HTML fragments using only:
   <p>, <ul>, <li>, <strong>, <br>.
   - Start with an overview <p> of 2-3 sentences. The first sentence says what the
     product is, using its name and the everyday term a shopper would search for.
     Include the brand and model only if the data gives them.
   - Say who it suits or when to use it, only if the data supports that.
   - Follow with a <ul> of up to 6 bullets, each starting with <strong>Label:</strong>.
     Each bullet gives one concrete fact and why it matters. Use fewer bullets
     rather than repeating or guessing.
   - Make the wording specific to this product. Avoid generic filler such as
     "high quality", "best price", "premium" or "must-have".
   - Mention each search term naturally, without keyword stuffing.
   - Do NOT include headings, markdown, code fences, or ordering instructions.
     Our system appends the ${BRAND_PAGE_NAME} link separately.
3. descriptionBn must carry the same facts and HTML structure as descriptionEn, in
   natural Bangla as Bangladeshi shoppers write it. Keep brand names, model codes
   and commonly used English terms where that is more natural than translating.
4. nameEn: brand (if given) + product type + key distinguishing attribute + model
   (if given). Keep it concise, ideally under 70 characters.
   nameBn: the natural Bangla equivalent, keeping model codes unchanged.
5. specs: translate ONLY the specPairs provided in the input. Do NOT invent specs.
   - Use labelEn/valueEn from the input (clean spacing).
   - Provide labelBn/valueBn as Bangla translations.
   - If specPairs is empty, return "specs": [].
6. boxContents:
   - List only items the data says are included (e.g. "with lock and key",
     "remote included"), in English and Bangla.
   - If none are stated, return [].

VOICE EXAMPLES:
${VOICE_EXAMPLES}

RAW PRODUCT DATA (JSON):
${JSON.stringify(rawInput, null, 2)}
`.trim();
}

function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

type GeminiResponse = z.infer<typeof GeminiResponseSchema>;

export function parseEnrichedResponse(text: string): GeminiResponse {
  const cleaned = stripCodeFences(text);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(
      `Gemini response is not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const result = GeminiResponseSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Gemini response failed schema validation: ${issues}`);
  }
  return result.data;
}

export interface EnrichDeps {
  fetcher?: typeof fetch;
  apiKey?: string;
  model?: string;
  /**
   * Override the wait function between retries. Tests pass a no-op
   * (`sleepFn: async () => {}`) so a mocked-failure test doesn't actually
   * wait 30/45/60 seconds.
   */
  sleepFn?: (ms: number) => Promise<void>;
}
function buildResponseSchema() {
  return {
    type: "OBJECT",
    properties: {
      nameEn: { type: "STRING" },
      nameBn: { type: "STRING" },
      descriptionEn: { type: "STRING" },
      descriptionBn: { type: "STRING" },
      specs: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            labelEn: { type: "STRING" },
            valueEn: { type: "STRING" },
            labelBn: { type: "STRING" },
            valueBn: { type: "STRING" },
          },
          required: ["labelEn", "valueEn", "labelBn", "valueBn"],
        },
      },
      boxContents: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            en: { type: "STRING" },
            bn: { type: "STRING" },
          },
          required: ["en", "bn"],
        },
      },
    },
    required: ["nameEn", "nameBn", "descriptionEn", "descriptionBn", "specs", "boxContents"],
  };
}

export async function enrichProduct(
  raw: RawProduct,
  deps: EnrichDeps = {},
): Promise<EnrichedProduct> {
  const apiKey = deps.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new EnrichConfigError(
      "GEMINI_API_KEY is not configured. Add it to .env.local.",
    );
  }

  const model = deps.model ?? DEFAULT_MODEL;
  const fetcher = deps.fetcher ?? fetch;
  const sleep = deps.sleepFn ?? defaultSleep;
  const url = `${GEMINI_ENDPOINT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt = buildEnrichPrompt(raw);

  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.0,
      responseMimeType: "application/json",
      responseSchema: buildResponseSchema(),
    },
  };
  const bodyJson = JSON.stringify(body);

  // Retry the whole "call + parse" step — every transient failure mode
  // (HTTP 429/500/503, hung request, safety-empty response, truncated JSON)
  // surfaces as a throw from inside this closure.
  const geminiResult = await retryWithBackoff(
    async () => {
      const res = await fetcher(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: bodyJson,
        signal: AbortSignal.timeout(PER_ATTEMPT_TIMEOUT_MS),
      });

      if (!res.ok) {
        let detail = "";
        try {
          detail = await res.text();
        } catch {}
        throw new Error(`Gemini API error ${res.status}: ${detail.slice(0, 500)}`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== "string") {
        throw new Error(
          "Gemini response missing candidates[0].content.parts[0].text",
        );
      }

      return parseEnrichedResponse(text);
    },
    sleep,
    RETRY_DELAYS_MS,
    "Gemini",
  );

  // Weight/dimensions come straight from Cheerio — Gemini never touches them.
  return {
    ...geminiResult,
    descriptionEn: appendBrandFooter(geminiResult.descriptionEn, "en"),
    descriptionBn: appendBrandFooter(geminiResult.descriptionBn, "bn"),
    weight: raw.weight ?? null,
    dimensions: raw.dimensions ?? null,
  };
}
