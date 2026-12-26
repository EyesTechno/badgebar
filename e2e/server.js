// Serves the page to the browser tests. Python's http.server drops connections when several tests load it at once.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };

async function serve(request, response) {
  const path = normalize(new URL(request.url, "http://localhost").pathname);
  const file = join(ROOT, path === "/" ? "index.html" : path);
  const type = TYPES[extname(file)] || "text/plain";
  try {
    const body = await readFile(file);
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}

createServer(serve).listen(8123, "localhost");
