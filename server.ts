import { serve } from "bun";
import { statSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const PUBLIC = new URL("./public/", import.meta.url).pathname;

// compute a version string from the newest mtime under public/
function publicVersion(): string {
  let newest = 0;
  function walk(dir: string) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else {
        try {
          const m = statSync(p).mtimeMs;
          if (m > newest) newest = m;
        } catch {}
      }
    }
  }
  walk(PUBLIC);
  return String(Math.floor(newest));
}

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "application/javascript; charset=utf-8",
  json: "application/json; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  ttf: "font/ttf",
  woff: "font/woff",
  woff2: "font/woff2",
};

serve({
  port: 3000,
  async fetch(req) {
    const url = new URL(req.url);

    // live-reload version check
    if (url.pathname === "/__version") {
      return new Response(publicVersion(), {
        headers: { "content-type": "text/plain", "cache-control": "no-store" },
      });
    }

    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/") pathname = "/index.html";

    const filePath = join(PUBLIC, pathname);
    if (!filePath.startsWith(PUBLIC)) {
      return new Response("Forbidden", { status: 403 });
    }

    const f = Bun.file(filePath);
    if (!(await f.exists())) {
      return new Response("Not found", { status: 404 });
    }

    const ext = pathname.split(".").pop()?.toLowerCase() ?? "";
    return new Response(f, {
      headers: {
        "content-type": TYPES[ext] ?? "application/octet-stream",
        "cache-control": "no-store",
      },
    });
  },
});

console.log("Okegom Online Social Network → http://localhost:3000");
