// Serves the exported site at /tosder, the way GitHub Pages does.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const root = "out", base = "/tosder";
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
const isFolder = (path) => existsSync(path) && statSync(path).isDirectory();

createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  const send = (status, file) => { response.writeHead(status, { "content-type": types[extname(file)] ?? "application/octet-stream" }); createReadStream(file).pipe(response); };
  if (url.pathname !== base && !url.pathname.startsWith(`${base}/`)) return response.writeHead(404).end();
  let file = join(root, normalize(decodeURIComponent(url.pathname.slice(base.length)) || "/"));
  if (isFolder(file)) {
    if (!url.pathname.endsWith("/")) return response.writeHead(301, { location: `${url.pathname}/${url.search}` }).end();
    file = join(file, "index.html");
  }
  if (existsSync(file)) send(200, file); else send(404, join(root, "404.html"));
}).listen(3000);
