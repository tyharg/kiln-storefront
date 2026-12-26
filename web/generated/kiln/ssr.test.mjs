import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";

test(
  "stream the shell before a suspended route resolves, isolate requests, block private imports",
  { timeout: 20000 },
  async (t) => {
    mkdirSync(".kiln", { recursive: true });
    const dir = mkdtempSync(resolve(".kiln/test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    cpSync("generated/kiln", dir + "/generated/kiln", { recursive: true });
    mkdirSync(dir + "/app/[slug]", { recursive: true });
    writeFileSync(
      dir + "/app/[slug]/page.tsx",
      `
    import {Suspense} from "react"
    import {request,notFound,requestSignal} from "../../generated/kiln/request"
    async function Later(){
      await new Promise(done=>setTimeout(done,300))
      return <p>delayed-{request().headers["x-user"]}</p>
    }
    function Missing(){notFound()}
    export default async function Page({params}){
      if(params.slug==="missing")return <Missing/>
      if(params.slug==="wait"){
        await new Promise(done=>requestSignal().addEventListener("abort",done))
        return <p>too late</p>
      }
      return <main>{params.slug}<Suspense fallback={<b>waiting</b>}><Later/></Suspense></main>
    }`,
    );
    const build = () =>
      execFileSync(process.execPath, ["generated/kiln/build.mjs"], {
        cwd: dir,
        stdio: "pipe",
      });
    build();
    const child = spawn(process.execPath, [".kiln/server.mjs"], {
      cwd: dir,
      env: {
        ...process.env,
        PORT: "0",
        KILN_RENDER_TIMEOUT_MS: "1400",
        KILN_ALLOWED_HOSTS: "127.0.0.1",
        KILN_HOST: "127.0.0.1",
      },
    });
    t.after(() => child.kill());
    const [line] = await once(child.stdout, "data");
    const port = /port: (\d+)/.exec(String(line))[1];
    const url = "http://127.0.0.1:" + port;
    await Promise.all(
      ["alpha", "beta"].map(async (name) => {
        const res = await fetch(url + "/" + name, {
          headers: { "x-user": name },
        });
        const reader = res.body.getReader();
        const shell = Buffer.from((await reader.read()).value).toString();
        assert.match(shell, /waiting/);
        assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
        assert.doesNotMatch(shell, /_kiln\/reload.js/);
        assert.ok(shell.includes(name));
        assert.ok(!shell.includes("delayed-"));
        let rest = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          rest += Buffer.from(value).toString();
        }
        assert.ok(rest.includes("delayed-") && rest.includes(name));
        assert.ok(!rest.includes(name === "alpha" ? "beta" : "alpha"));
      }),
    );
    assert.equal((await fetch(url + "/missing/path")).status, 404);
    assert.equal((await fetch(url + "/missing")).status, 404);
    assert.equal((await fetch(url + "/wait")).status, 504);
    for (const privateAsset of [
      "server.mjs",
      "reload.js",
      "events",
      "runtime.js",
    ]) {
      assert.equal((await fetch(url + "/_kiln/" + privateAsset)).status, 404);
    }
    writeFileSync(
      dir + "/app/private.tsx",
      '"use client"; import {request,notFound,requestSignal} from "../generated/kiln/request"; export function Leak(){return request().url}',
    );
    assert.throws(build, /Server module imported/);
  },
);
