import { createServer, request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { createReadStream, existsSync } from "node:fs";
import { dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement as h, Fragment } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { match } from "./router.mjs";
import { hostPolicy } from "./policy.mjs";
import { Navigation, requests, attachSignal } from "./request";

const origin = new URL(process.env.API_ORIGIN || "http://127.0.0.1:8080");
if (
  !["http:", "https:"].includes(origin.protocol) ||
  origin.username ||
  origin.password ||
  origin.search ||
  origin.hash ||
  origin.pathname !== "/"
)
  throw Error("Invalid API_ORIGIN");
const mime = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".txt": "text/plain",
  ".avif": "image/avif",
};

function fail(res, status, location) {
  if (res.destroyed || res.writableEnded) return;
  if (res.headersSent) return res.destroy();
  if (location) res.setHeader("Location", location);
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(res.statusMessage);
}
function endToEnd(input) {
  const headers = { ...input };
  for (const k of [
    "connection",
    "proxy-connection",
    "upgrade",
    "keep-alive",
    "transfer-encoding",
    "te",
    "trailer",
    "proxy-authorization",
    "proxy-authenticate",
    ...(input.connection || "")
      .toLowerCase()
      .split(",")
      .map((s) => s.trim())
      .filter(
        (k) =>
          ![
            "host",
            "origin",
            "cookie",
            "authorization",
            "sec-fetch-site",
            "content-length",
          ].includes(k),
      ),
  ])
    delete headers[k];
  return headers;
}
function proxy(req, res) {
  const headers = endToEnd(req.headers);
  for (const k of Object.keys(headers)) {
    if (k === "forwarded" || k === "x-real-ip" || k.startsWith("x-forwarded-"))
      delete headers[k];
  }
  const send = origin.protocol === "https:" ? httpsRequest : httpRequest;
  const out = send(
    origin,
    { method: req.method, path: req.url, headers },
    (upstream) => {
      const fields = endToEnd(upstream.headers);
      res.writeHead(upstream.statusCode, fields);
      upstream.on("error", () => res.destroy()).pipe(res);
    },
  );
  out.on("error", () => fail(res, 502));
  out.setTimeout(30000, () => {
    fail(res, 504);
    out.destroy();
  });
  res.on("close", () => out.destroy());
  req.pipe(out);
}

export function serve(table, modules, files, hasClient, revision) {
  const allowedHost = hostPolicy();
  const dir = dirname(fileURLToPath(import.meta.url));
  const assets = new Map(
    files
      .filter((name) => !name.startsWith("_kiln/"))
      .map((name) => [
        "/" + name.split("/").map(encodeURIComponent).join("/"),
        "public/" + name,
      ]),
  );
  for (const name of [
    "client.js",
    "server.css",
    "client.css",
    ...(revision ? ["runtime.js"] : []),
  ]) {
    if (existsSync(dir + "/" + name))
      assets.set("/_kiln/" + name, dir + "/" + name);
  }
  const styles = [...assets.keys()].filter(
    (k) => k.startsWith("/_kiln/") && k.endsWith(".css"),
  );
  const renderMs = Number(process.env.KILN_RENDER_TIMEOUT_MS || 30000);
  if (!Number.isSafeInteger(renderMs) || renderMs < 1 || renderMs > 2147483647)
    throw Error(
      "KILN_RENDER_TIMEOUT_MS must be a positive integer up to 2147483647",
    );
  async function handle(req, res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    if (!allowedHost(req.headers.host)) return fail(res, 400);
    if (!req.url.startsWith("/") || /^\/[\/\\]/.test(req.url))
      return fail(res, 400);
    const url = new URL(req.url, "http://kiln.local");
    if (url.pathname.startsWith("/api/v1/")) return proxy(req, res);
    if (!["GET", "HEAD", "POST"].includes(req.method)) return fail(res, 405);
    const file = assets.get(url.pathname);
    if (file) {
      if (req.method === "POST") return fail(res, 405);
      res.setHeader(
        "Content-Type",
        mime[extname(file)] || "application/octet-stream",
      );
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      return createReadStream(file)
        .on("error", () => fail(res, 404))
        .pipe(res);
    }
    if (url.pathname.startsWith("/_kiln/")) return fail(res, 404);
    const found = match(table, url.pathname);
    if (!found) return fail(res, 404);
    const { route, params } = found;
    const props = {
      params,
      searchParams: Object.fromEntries(url.searchParams),
    };
    const page = modules[route.file];
    const metadata = Object.assign(
      {},
      ...route.layouts.map((l) => modules[l].metadata),
      page.metadata,
    );
    const controller = new AbortController();
    attachSignal(req, controller.signal);
    let stream;
    const timeout = setTimeout(() => {
      controller.abort();
      if (!res.headersSent) fail(res, 504);
      stream?.abort();
    }, renderMs);
    res.once("close", () => {
      clearTimeout(timeout);
      if (!res.writableFinished) {
        controller.abort();
        stream?.abort();
      }
    });
    let content;
    if (req.method === "POST") {
      if (typeof page.action !== "function") return fail(res, 405);
      const origin = req.headers.origin;
      if (
        !origin ||
        !["http://" + req.headers.host, "https://" + req.headers.host].includes(
          origin,
        )
      )
        return fail(res, 403);
      if (
        req.headers["content-type"]?.split(";")[0] !==
        "application/x-www-form-urlencoded"
      )
        return fail(res, 415);
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1048576) return fail(res, 413);
        chunks.push(chunk);
      }
      if (controller.signal.aborted) return;
      content = await page.action(
        new URLSearchParams(Buffer.concat(chunks).toString()),
        props,
      );
    } else content = await page.default(props);
    let tree = h(
      Fragment,
      null,
      h("meta", {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      }),
      metadata.title && h("title", null, metadata.title),
      metadata.description &&
        h("meta", { name: "description", content: metadata.description }),
      ...styles.map((href) =>
        h("link", { key: href, rel: "stylesheet", href, precedence: "kiln" }),
      ),
      content,
    );
    for (const name of route.layouts.slice().reverse())
      tree = h(modules[name].default, props, tree);
    if (!route.layouts.length) tree = h("html", null, h("body", null, tree));
    if (res.destroyed || res.writableEnded || controller.signal.aborted) return;
    let failed = false;
    stream = renderToPipeableStream(tree, {
      bootstrapModules: [
        ...(hasClient ? ["/_kiln/client.js"] : []),
        ...(revision && req.method === "GET"
          ? ["/_kiln/reload.js?revision=" + revision]
          : []),
      ],
      onShellReady() {
        res.writeHead(failed ? 500 : 200, {
          "Content-Type": "text/html; charset=utf-8",
        });
        stream.pipe(res);
      },
      onShellError(e) {
        if (e instanceof Navigation) return fail(res, e.status, e.location);
        fail(res, 500);
      },
      onError(e) {
        if (e instanceof Navigation || controller.signal.aborted) return;
        failed = true;
        console.error("Kiln SSR failed", revision ? e : "");
      },
    });
  }
  const server = createServer((req, res) =>
    requests.run(req, () =>
      handle(req, res).catch((e) => {
        if (res.destroyed || res.writableEnded) return;
        if (e instanceof Navigation) return fail(res, e.status, e.location);
        if (e instanceof URIError) return fail(res, 400);
        console.error("Kiln request failed", revision ? e : "");
        fail(res, 500);
      }),
    ),
  );
  server.headersTimeout = 10000;
  server.requestTimeout = 30000;
  server.keepAliveTimeout = 5000;
  const host = process.env.KILN_HOST || "127.0.0.1";
  server.listen(Number(process.env.PORT || 3000), host, () => {
    if (revision && process.send) process.send({ port: server.address().port });
    else console.log("Kiln listening on", server.address());
  });
  const stop = () => {
    server.close(() => process.exit(0));
    setTimeout(() => server.closeAllConnections(), 10000).unref();
  };
  if (revision && process.connected) process.once("disconnect", stop);
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
