import { test } from "node:test";
import assert from "node:assert/strict";
import { match, routes } from "./router.mjs";
const table = routes([
  "page.tsx",
  "layout.tsx",
  "(site)/layout.tsx",
  "(site)/p/[id]/page.tsx",
  "p/new/page.tsx",
  "[...slug]/page.tsx",
]);
test("specific routes before parameters and catch-all", () => {
  assert.equal(match(table, "/").route.file, "page.tsx");
  assert.equal(match(table, "/p/new/").route.file, "p/new/page.tsx");
  assert.equal(match(table, "/p/blue%20mug").params.id, "blue mug");
  assert.deepEqual(match(table, "/p/a").route.layouts, [
    "layout.tsx",
    "(site)/layout.tsx",
  ]);
  assert.deepEqual(match(table, "/docs/a/b").params.slug, ["docs", "a", "b"]);
  assert.equal(match([], "/"), undefined);
});
test("ambiguous patterns and malformed paths are rejected", () => {
  assert.throws(
    () => routes(["[id]/page.tsx", "[slug]/page.tsx"]),
    /Duplicate/,
  );
  assert.throws(() => routes(["[...id]/nested/page.tsx"]), /Invalid/);
  assert.throws(() => match(table, "/p/a%2Fb"), URIError);
  assert.throws(() => match(table, "/%zz"), URIError);
});
