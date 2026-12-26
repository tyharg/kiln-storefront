import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { hostPolicy } from "./policy.mjs";

test("the development host policy matches complete host names", () => {
  const allowed = hostPolicy("localhost,::1,127.0.0.1");
  if (process.env.KILN_ALLOWED_HOSTS) return;
  assert(allowed("localhost:3000"));
  assert(allowed("[::1]:3000"));
  assert(!allowed("localhost.example.org"));
});

test(
  "dev supervisor preserves the last build and broadcasts updates",
  { timeout: 30000 },
  async (t) => {
    mkdirSync(".kiln", { recursive: true });
    const dir = mkdtempSync(resolve(".kiln/reload-test-"));
    cpSync("generated/kiln", dir + "/generated/kiln", { recursive: true });
    mkdirSync(dir + "/app");
    const write = (name, value) => writeFileSync(dir + "/app/" + name, value);
    const page =
      'import "./style.css";import Counter from "./counter";export function action(){return <p>Saved</p>} export default function Page(){return <main>Before<Counter/></main>}';
    const counter =
      '"use client"; export default function Counter(){return <button>Count</button>}';
    write("page.tsx", page);
    write("counter.tsx", counter);
    write("style.css", "body{color:red}");
    const child = spawn(
      process.execPath,
      ["generated/kiln/build.mjs", "--dev"],
      {
        cwd: dir,
        env: {
          ...process.env,
          NODE_ENV: "development",
          KILN_ENV: "development",
          KILN_ALLOWED_HOSTS: "",
          KILN_HOST: "127.0.0.1",
          PORT: "0",
        },
      },
    );
    let log = "";
    child.stderr.on("data", (d) => (log += d));
    const abort = new AbortController();
    t.after(async () => {
      abort.abort();
      if (child.exitCode === null && !child.signalCode) {
        const exit = once(child, "exit");
        child.kill();
        await exit;
      }
      rmSync(dir, { recursive: true, force: true });
    });
    const [line] = await once(child.stdout, "data");
    const url = "http://127.0.0.1:" + /port: (\d+)/.exec(String(line))[1];
    const html = async () => (await fetch(url)).text();
    for (let i = 0; i < 100 && !(await html()).includes("Before"); i++)
      await pause(50);
    assert.match(await html(), /_kiln\/reload.js\?revision=/, log);
    const post = await fetch(url, {
      method: "POST",
      headers: { Origin: url },
      body: new URLSearchParams({ title: "Story" }),
    });
    const result = await post.text();
    assert.match(result, /Saved/);
    assert.doesNotMatch(result, /_kiln\/reload.js/);
    const sse = await fetch(url + "/_kiln/events", { signal: abort.signal });
    const stream = sse.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    async function receive(predicate) {
      for (;;) {
        const end = pending.indexOf("\n\n");
        if (end < 0) {
          const { value, done } = await stream.read();
          assert(!done, log);
          pending += value;
          continue;
        }
        const data = pending
          .slice(0, end)
          .split("\n")
          .find((s) => s.startsWith("data: "));
        pending = pending.slice(end + 2);
        if (!data) continue;
        const msg = JSON.parse(data.slice(6));
        if (predicate(msg)) return msg;
      }
    }
    await receive((m) => m.revision);
    write("style.css", "body{color:blue}");
    await receive((m) => m.kind === "css");
    assert.match(await (await fetch(url + "/_kiln/server.css")).text(), /blue/);
    write("counter.tsx", counter.replace("Count", "Clicks"));
    const updated = await receive(
      (m) => m.kind === "refresh" || m.kind === "reload",
    );
    if ((await fetch(url + "/_kiln/runtime.js")).ok)
      assert.equal(updated.kind, "refresh");
    write("page.tsx", "export default @");
    await receive((m) => m.error);
    assert.match(await html(), /Before/);
    write("page.tsx", page.replace("Before", "After"));
    await receive((m) => m.kind === "reload");
    assert.match(await html(), /After/);
  },
);
