// Development supervisor. Keep the public socket and event stream alive while
// a replacement SSR process starts on a private, ephemeral loopback port.
import { createServer, request } from "node:http";
import { spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  watch,
  existsSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { relative } from "node:path";
import { hostPolicy } from "./policy.mjs";

export async function develop(compile) {
  if (
    process.env.KILN_ENV === "production" ||
    process.env.NODE_ENV === "production"
  )
    throw Error("Development mode is disabled in production");
  const host = process.env.KILN_HOST || "127.0.0.1";
  const port = Number(process.env.PORT || 3000);
  const clients = new Set(),
    children = new Set(),
    changed = new Set();
  const script = readFileSync(new URL("./reload.mjs", import.meta.url));
  let active,
    error,
    timer,
    building = false,
    stopping = false;
  const event = (data) => "data: " + JSON.stringify(data) + "\n\n";
  function broadcast(data) {
    for (const response of clients) response.write(event(data));
  }
  function report(message) {
    error = message.slice(0, 4000);
    console.error(error);
    broadcast({ error });
  }
  const allow = hostPolicy("localhost,127.0.0.1,::1," + host);
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (!allow(req.headers.host)) {
      res.writeHead(400).end();
      return;
    }
    const path = req.url.split("?")[0];
    if (path === "/_kiln/events" || path === "/_kiln/reload.js") {
      if (
        req.method !== "GET" ||
        (req.headers.origin &&
          req.headers.origin !== "http://" + req.headers.host)
      ) {
        res.writeHead(403).end();
        return;
      }
      if (path.endsWith(".js")) {
        res.writeHead(200, { "Content-Type": "text/javascript" }).end(script);
        return;
      }
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "X-Accel-Buffering": "no",
      });
      res.write("retry: 500\n" + event({ revision: active?.revision, error }));
      clients.add(res);
      res.once("close", () => clients.delete(res));
      return;
    }
    if (!active) {
      if (req.method !== "GET") return res.writeHead(503).end();
      res.writeHead(503, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        '<!doctype html><title>Kiln dev</title><p>Waiting for a successful build…</p><script type="module" src="/_kiln/reload.js"></script>',
      );
      return;
    }
    const upstream = request(
      {
        host: "127.0.0.1",
        port: active.port,
        method: req.method,
        path: req.url,
        headers: { ...req.headers, connection: "close" },
      },
      (inner) => {
        res.writeHead(inner.statusCode, inner.headers);
        inner.on("error", () => res.destroy()).pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    res.on("close", () => upstream.destroy());
    req.pipe(upstream);
  });
  server.listen(port, host);
  await once(server, "listening");
  console.log("Kiln dev listening on", server.address());
  mkdirSync(".kiln", { recursive: true });
  const heartbeat = setInterval(() => {
    for (const res of clients) res.write(": ping\n\n");
  }, 15000);

  function stop(child) {
    if (child.exitCode !== null || child.signalCode) return;
    child.kill();
    const force = setTimeout(() => child.kill("SIGKILL"), 4000);
    force.unref();
    child.once("exit", () => clearTimeout(force));
  }
  async function rebuild() {
    if (building || stopping) return;
    building = true;
    const changes = [...changed];
    changed.clear();
    const revision = randomUUID();
    const dir = mkdtempSync(".kiln/dev-");
    let child;
    try {
      const meta = await compile(dir, revision);
      if (stopping) {
        rmSync(dir, { recursive: true, force: true });
        return;
      }
      child = spawn(process.execPath, [dir + "/server.mjs"], {
        stdio: ["ignore", "inherit", "inherit", "ipc"],
        env: { ...process.env, KILN_HOST: "127.0.0.1", PORT: "0" },
      });
      children.add(child);
      child.once("exit", () => {
        children.delete(child);
        rmSync(dir, { recursive: true, force: true });
        if (active?.child === child && !stopping) {
          active = undefined;
          report("The web server exited. Save a file to restart it.");
        }
      });
      const ready = await new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("SSR startup timed out")),
          10000,
        );
        child.once("error", (e) => {
          clearTimeout(timeout);
          reject(e);
        });
        child.once("exit", () => {
          clearTimeout(timeout);
          reject(Error("SSR startup failed. Check the terminal."));
        });
        child.once("message", (msg) => {
          clearTimeout(timeout);
          resolve(msg);
        });
      });
      if (stopping) {
        stop(child);
        return;
      }
      const previous = active;
      active = { child, revision, port: ready.port, ...meta };
      let kind = "reload";
      if (
        previous &&
        changes.length &&
        !error &&
        previous.styles === meta.styles
      ) {
        if (changes.every((f) => f.endsWith(".css"))) kind = "css";
        else if (
          meta.refresh &&
          previous.boundaries === meta.boundaries &&
          changes.every((f) => meta.clients.has(f))
        )
          kind = "refresh";
      }
      error = undefined;
      broadcast({ revision, previous: previous?.revision, kind });
      if (previous) stop(previous.child);
    } catch (e) {
      if (child) stop(child);
      else rmSync(dir, { recursive: true, force: true });
      if (!stopping) report(e.message);
    } finally {
      building = false;
      if (changed.size && !stopping) schedule();
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(rebuild, 120);
  }
  const watchers = [];
  const watchersByRoot = new Map();
  const roots = ["app", "components", "hooks", "lib", "generated", "public"];
  function attach(dir) {
    if (!existsSync(dir)) return;
    const watcher = watch(dir, { recursive: true }, (_, name) => {
      const file = relative(".", dir + "/" + (name || ""));
      if (file.includes("/.") || file.endsWith("~")) return;
      if (dir === "generated" && existsSync(".kiln/go-building")) return;
      changed.add(file);
      schedule();
    });
    watchersByRoot.set(dir, watcher);
  }
  for (const dir of roots) attach(dir);
  watchers.push(
    watch(".", (_, name) => {
      if (
        roots.includes(name) &&
        watchersByRoot.has(name) !== existsSync(name)
      ) {
        watchersByRoot.get(name)?.close();
        watchersByRoot.delete(name);
        attach(name);
        changed.add(name);
        schedule();
      }
      if (
        ["payload.config.ts", "tsconfig.json", "package.json"].includes(name)
      ) {
        changed.add(name);
        schedule();
      }
    }),
  );
  watchers.push(
    watch(".kiln", (_, name) => {
      if (name === "go-ready") {
        changed.add("go");
        schedule();
      }
      if (name === "go-error" && existsSync(".kiln/go-error"))
        report("Go build failed. Check the terminal and save again.");
    }),
  );
  function shutdown() {
    stopping = true;
    clearTimeout(timer);
    clearInterval(heartbeat);
    for (const w of watchers) w.close();
    for (const w of watchersByRoot.values()) w.close();
    for (const client of clients) client.end();
    server.close();
    server.closeAllConnections();
    for (const child of children) stop(child);
  }
  for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, shutdown);
  await rebuild();
}
