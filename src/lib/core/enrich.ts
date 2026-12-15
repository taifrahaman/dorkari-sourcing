import { z } from "zod";
import type { EnrichedProduct, RawProduct } from "./types";

const DEFAULT_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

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
You are an automated JSON generator writing product copy for Dorkari Jinish.
You MUST output pure JSON matching the requested schema.
DO NOT output any thinking, explanations, or chain-of-thought.

Your job: transform the raw scraped product data below into a clean, customer-facing
product entry in English and Bangla.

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
   Start with a short overview <p> (2-3 sentences, benefits-first).
   Then a <ul> of 3-5 feature bullets, each starting with <strong>Label:</strong>.
   Do NOT include headings (<h1>-<h6>), markdown, code fences, or a "How to order" /
   CTA / ordering section — that is appended separately by our system.
3. descriptionBn must be a natural Bangla translation of descriptionEn,
   keeping the same HTML structure. Do not transliterate; write real Bangla.
4. nameEn: clean human-friendly product name (keep brand + model identifiers).
   nameBn: Bangla translation/transliteration of nameEn.
5. specs: translate ONLY the specPairs provided in the input. Do NOT invent specs.
   - Use labelEn/valueEn from the input (clean spacing).
   - Provide labelBn/valueBn as Bangla translations.
   - If specPairs is empty, return "specs": [].
6. boxContents:
   - Look at the description/specs to see if there are accessories listed (e.g. "with lock and key", "remote included").
   - If found, list them as strings in English and translated strings in Bangla.
   - If none are found, return [].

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

  const res = await fetcher(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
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
    throw new Error("Gemini response missing candidates[0].content.parts[0].text");
  }

  const geminiResult = parseEnrichedResponse(text);

  // Weight/dimensions come straight from Cheerio — Gemini never touches them.
  return {
    ...geminiResult,
    weight: raw.weight ?? null,
    dimensions: raw.dimensions ?? null,
  };
}
