// Serves the page to the browser tests. Python's http.server drops connections when several tests load it at once.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const root = join(import.meta.dirname, "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };

createServer(async (request, response) => {
  const path = normalize(new URL(request.url, "http://localhost").pathname);
  try {
    const file = join(root, path === "/" ? "index.html" : path), body = await readFile(file);
    response.writeHead(200, { "Content-Type": types[extname(file)] || "text/plain", "Cache-Control": "no-store" }).end(body);
  } catch { response.writeHead(404).end(); }
}).listen(8123, "localhost");
