import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { createClient } from "@supabase/supabase-js";
import ts from "typescript";

const filename = path.join(path.dirname(fileURLToPath(import.meta.url)), "discovery.ts");
const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function fixture({ rows = [], media = [], fail = "" } = {}) {
  const requests = [];
  const client = createClient("https://example.test", "public-key", {
    global: { fetch: async (input) => {
      const url = new URL(input);
      requests.push(url);
      const isMedia = url.pathname.endsWith("/business_media");
      if (fail === (isMedia ? "media" : "businesses")) return new Response(JSON.stringify({ message: "error" }), { status: 400, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify(isMedia ? media : rows), { status: 200, headers: { "content-type": "application/json" } });
    } },
  });
  const exportsObject = {};
  vm.runInNewContext(source, { exports: exportsObject, require: (name) => {
    if (name === "server-only") return {};
    if (name === "@/utils/supabase/server") return { createClient: async () => client };
    throw new Error(`Unexpected import: ${name}`);
  } });
  return { ...exportsObject, requests };
}

test("validates search input and normalizes pagination", () => {
  const example = fixture();
  assert.deepEqual(JSON.parse(JSON.stringify(example.parseMarketplaceFilters({ category: "  caterer ", location: " Birmingham, AL ", page: "2" }))), { category: "caterer", location: "Birmingham, AL", page: 2 });
  for (const value of [{ category: ["a", "b"] }, { location: "city,AL,other" }, { location: "city, " }, { location: "x),is_published.eq.false" }, { category: "%" }, { category: "x".repeat(101) }]) assert.equal(example.parseMarketplaceFilters(value), null);
  for (const page of ["0", "-1", "1.5", "1e9", "100000"]) assert.equal(example.parseMarketplaceFilters({ page }).page, 1);
});

test("public search explicitly excludes drafts and archives and combines category, city and state", async () => {
  const example = fixture({ rows: [{ id: "one", name: "One" }], media: [{ business_id: "one", placement: "cover" }] });
  const result = await example.searchMarketplace(example.parseMarketplaceFilters({ category: "bar", location: "Birmingham, AL", page: "2" }));
  assert.equal(result.status, "success");
  assert.equal(result.businesses.length, 1);
  assert.equal(result.media.length, 1);
  const [businesses, media] = example.requests;
  assert.equal(businesses.searchParams.get("is_published"), "eq.true");
  assert.equal(businesses.searchParams.get("archived_at"), "is.null");
  assert.equal(businesses.searchParams.get("category"), "ilike.%bar%");
  assert.equal(businesses.searchParams.get("city"), "ilike.%Birmingham%");
  assert.equal(businesses.searchParams.get("state"), "ilike.%AL%");
  assert.equal(businesses.searchParams.get("order"), "name.asc,id.asc");
  assert.equal(businesses.searchParams.get("offset"), "12");
  assert.equal(businesses.searchParams.get("limit"), "13");
  assert.equal(media.searchParams.get("business_id"), "in.(one)");
  assert.equal(media.searchParams.get("media_kind"), "eq.image");
  assert.equal(media.searchParams.get("offering_id"), "is.null");
});

test("single location searches city or state; media and pagination stay bounded", async () => {
  const rows = Array.from({ length: 13 }, (_, index) => ({ id: `id${index}`, name: `Business ${index}` }));
  const example = fixture({ rows });
  const result = await example.searchMarketplace(example.parseMarketplaceFilters({ location: "AL" }));
  assert.equal(result.hasNext, true);
  assert.equal(result.businesses.length, 12);
  assert.equal(example.requests[0].searchParams.get("or"), "(city.ilike.%AL%,state.ilike.%AL%)");
  assert.doesNotMatch(example.requests[1].searchParams.get("business_id"), /id12/);
});

test("empty search results and database failures are distinct", async () => {
  const empty = fixture();
  assert.equal((await empty.searchMarketplace(empty.parseMarketplaceFilters({}))).status, "success");
  assert.equal(empty.requests.length, 1);
  const failed = fixture({ fail: "businesses" });
  assert.equal((await failed.searchMarketplace(failed.parseMarketplaceFilters({}))).status, "error");
  const mediaFailed = fixture({ rows: [{ id: "one" }], fail: "media" });
  assert.equal((await mediaFailed.searchMarketplace(mediaFailed.parseMarketplaceFilters({}))).status, "error");
});