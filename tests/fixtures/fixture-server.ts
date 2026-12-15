/**
 * Tiny HTTP fixture server for scrape tests.
 *
 * Serves:
 *   GET /           → HTML with a fetch() to /api/product
 *   GET /api/product→ JSON that the page fetches
 *
 * Binds to 127.0.0.1 on a random OS-assigned port.
 */

import { createServer } from "node:http";

export interface FixtureServer {
  url: string;
  close: () => Promise<void>;
}

export async function startFixtureServer(): Promise<FixtureServer> {
  const server = createServer((req, res) => {
    if (req.url === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html>
<html><head><title>Fixture</title></head>
<body>
  <h1 class="title">Test Product</h1>
  <div class="price">$99.99</div>
  <ul id="specs"></ul>
  <script>
    fetch('/api/product')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        document.getElementById('specs').innerHTML =
          '<li>' + d.specs[0] + '</li>';
      });
  </script>
</body></html>`);
      return;
    }

    if (req.url === "/api/product") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: 1,
          name: "Test Product",
          specs: ["Voltage: 220V"],
        }),
      );
      return;
    }

    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();
  const port =
    typeof address === "object" && address ? address.port : 0;
  if (!port) throw new Error("Failed to determine fixture server port");

  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
