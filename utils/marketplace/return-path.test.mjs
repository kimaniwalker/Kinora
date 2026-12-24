import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const filename = path.join(path.dirname(fileURLToPath(import.meta.url)), "return-path.ts");
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject });

test("only a local business booking section can be used after login", () => {
  const { bookingReturnPath } = exportsObject;
  assert.equal(bookingReturnPath("/businesses/candle-cow-bar#booking-request-heading"), "/businesses/candle-cow-bar#booking-request-heading");
  assert.equal(bookingReturnPath(`/businesses/${"a".repeat(100)}#booking-request-heading`), `/businesses/${"a".repeat(100)}#booking-request-heading`);
  for (const value of [undefined, ["/businesses/example#booking-request-heading"], "//evil.example", "https://evil.example", "/businesses/../account#booking-request-heading", "/businesses/example?next=https://evil.example#booking-request-heading", "/businesses/example%2fother#booking-request-heading", `/businesses/${"a".repeat(101)}#booking-request-heading`]) {
    assert.equal(bookingReturnPath(value), "/");
  }
});