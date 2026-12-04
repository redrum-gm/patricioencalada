#!/usr/bin/env node
// Dependency-free static dev server with browser live reload.
// Usage: npm run dev  (or: node tools/dev-server.js [port])

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || process.argv[2] || 3000);
const WATCH_EXT = new Set([".html", ".css", ".js"]);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

const RELOAD_SCRIPT = `<script>
(() => {
  const es = new EventSource("/__livereload");
  es.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.type === "css") {
      document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
        const url = new URL(link.href, location.href);
        const isSplit = url.pathname.startsWith("/styles/");
        if (!isSplit && !url.pathname.endsWith("styles.css")) return;
        url.searchParams.set("t", Date.now());
        link.href = url.pathname + url.search;
      });
    } else {
      location.reload();
    }
  };
})();
</script>`;

const clients = new Set();

function sendEvent(payload) {
  const msg = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(msg);
    } catch {
      clients.delete(res);
    }
  }
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad request");
    return;
  }

  if (pathname === "/__livereload") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write("retry: 1000\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  if (pathname.endsWith("/")) pathname += "index.html";

  const filePath = path.join(ROOT, pathname);
  const segments = pathname.split("/");
  const blocked =
    !filePath.startsWith(ROOT + path.sep) ||
    segments.some((part) => part.startsWith(".") || part === "node_modules");
  if (blocked) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    let body = data;
    if (ext === ".html") {
      const html = data.toString("utf8");
      body = html.includes("</body>")
        ? html.replace("</body>", `${RELOAD_SCRIPT}</body>`)
        : html + RELOAD_SCRIPT;
    }
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
      "Content-Length": Buffer.byteLength(body),
    });
    res.end(req.method === "HEAD" ? undefined : body);
  });
});

// Watch the repo root plus the split asset folders, so image/ref changes don't
// trigger reloads but styles/*.css and i18n/*.js do.
const WATCH_DIRS = [ROOT, path.join(ROOT, "styles"), path.join(ROOT, "i18n")];

let timer;
let pending = "";
for (const dir of WATCH_DIRS) {
  if (!fs.existsSync(dir)) continue;
  fs.watch(dir, (event, filename) => {
    if (!filename) return;
    const ext = path.extname(filename).toLowerCase();
    if (!WATCH_EXT.has(ext)) return;
    const full = path.join(dir, filename);
    if (!fs.existsSync(full)) return;
    pending = path.relative(ROOT, full).split(path.sep).join("/");
    clearTimeout(timer);
    timer = setTimeout(() => {
      const type = path.extname(pending).toLowerCase() === ".css" ? "css" : "reload";
      console.log(`changed ${pending} -> ${type === "css" ? "css update" : "full reload"}`);
      sendEvent({ type, file: pending });
    }, 80);
  });
}

setInterval(() => {
  for (const res of clients) {
    try {
      res.write(": ping\n\n");
    } catch {
      clients.delete(res);
    }
  }
}, 25000).unref();

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Try: node tools/dev-server.js <port>`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Dev server: http://localhost:${PORT}`);
  console.log("Live reload: watching .html, .css and .js in the repo root, styles/ and i18n/");
});
