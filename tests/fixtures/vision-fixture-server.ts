/**
 * Serves a saved Vision HTML fixture over HTTP for tests.
 *
 * - /products/*  → the saved Vision product HTML
 * - everything else → fast 404 (images, scripts, CSS)
 *
 * The 404s are intentional — the extract endpoint uses waitUntil="domcontentloaded"
 * so external resources don't block. The adapter only reads HTML, not images.
 */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import * as path from "node:path";

export interface VisionFixtureServer {
  url: string;
  close: () => Promise<void>;
}

export async function startVisionFixtureServer(
  slug: string,
): Promise<VisionFixtureServer> {
  const html = await readFile(
    path.join(process.cwd(), "tests/fixtures/vision", `${slug}.html`),
    "utf-8",
  );

  const server = createServer((req, res) => {
    if (req.url?.startsWith("/products/")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  if (!port) throw new Error("Failed to bind fixture server port");

  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
