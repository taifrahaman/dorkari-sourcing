import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import * as path from "node:path";

export interface VisionDiscoveryFixtureServer {
  url: string;
  close: () => Promise<void>;
}

export async function startVisionDiscoveryFixtureServer(): Promise<VisionDiscoveryFixtureServer> {
  const productHtml = await readFile(
    path.join(process.cwd(), "tests/fixtures/vision/dry-iron-dei-011.html"),
    "utf-8",
  );

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");

    if (
      url.pathname === "/products" &&
      url.searchParams.get("category") === "refrigerators"
    ) {
      const page = Number(url.searchParams.get("page") ?? "1");

      if (page === 1) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(`<!doctype html><html><body>
          <a href="/products/refrigerators-a">A</a>
          <a href="/products/refrigerators-b">B</a>
          <a href="/products/refrigerators-a">A duplicate</a>
          <a href="/products?category=refrigerators&limit=20&page=2" aria-label="Next page">Next</a>
          <a href="https://external.example/products/x">external</a>
        </body></html>`);
        return;
      }

      if (page === 2) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(`<!doctype html><html><body>
          <a href="/products/refrigerators-c">C</a>
          <a href="/products/refrigerators-d">D</a>
        </body></html>`);
        return;
      }
    }

    if (url.pathname.startsWith("/products/")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(productHtml);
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
  if (!port) throw new Error("Failed to bind discovery fixture server port");

  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
