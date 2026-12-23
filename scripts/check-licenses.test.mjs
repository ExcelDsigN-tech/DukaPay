import { test } from "node:test";
import assert from "node:assert/strict";
import {
  satisfies,
  violations,
  fromLicenseChecker,
  fromCargoMetadata,
} from "./check-licenses.mjs";

test("evaluates OR, AND, slash, parentheses and WITH", () => {
  assert.equal(satisfies("MIT", "x"), true);
  assert.equal(satisfies("MIT OR Apache-2.0", "x"), true);
  assert.equal(satisfies("MIT/Apache-2.0", "x"), true);
  assert.equal(satisfies("MIT OR Apache-2.0 OR LGPL-2.1-or-later", "x"), true);
  assert.equal(satisfies("(MIT OR Apache-2.0) AND Unicode-3.0", "x"), true);
  assert.equal(satisfies("Apache-2.0 WITH LLVM-exception", "x"), true);
  assert.equal(satisfies("MIT AND GPL-3.0-only", "x"), false);
  assert.equal(satisfies("GPL-3.0-only", "x"), false);
});

test("does not accept a license because it contains an allowed name", () => {
  assert.equal(satisfies("FSL-1.1-MIT", "some-package"), false);
  assert.equal(satisfies("MIT-but-not-really", "x"), false);
});

test("allows exceptions only for the named packages", () => {
  assert.equal(satisfies("CC-BY-4.0", "caniuse-lite"), true);
  assert.equal(satisfies("CC-BY-4.0", "other-data"), false);
  assert.equal(satisfies("LGPL-3.0-or-later", "@img/sharp-libvips-linux-x64"), true);
  assert.equal(satisfies("LGPL-3.0-or-later", "some-lgpl-lib"), false);
  assert.equal(satisfies("Apache-2.0 AND LGPL-3.0-or-later", "@img/sharp-libvips-linux-x64"), true);
  assert.equal(satisfies("FSL-1.1-MIT", "@sentry/cli-linux-x64"), true);
});

test("reports missing and unparseable licenses", () => {
  const bad = violations([
    { pkg: "ok", license: "MIT" },
    { pkg: "none", license: "" },
    { pkg: "broken", license: "MIT OR" },
    { pkg: "unknown", license: "UNKNOWN" },
  ]);
  assert.deepEqual(
    bad.map((b) => b.pkg),
    ["none", "broken", "unknown"],
  );
});

test("reads license-checker output, including scoped names and arrays", () => {
  const entries = fromLicenseChecker({
    "@img/sharp-libvips-linux-x64@1.3.4": { licenses: "LGPL-3.0-or-later" },
    "old-pkg@1.0.0": { licenses: ["MIT", "Apache-2.0"] },
  });
  assert.deepEqual(entries, [
    { pkg: "@img/sharp-libvips-linux-x64", license: "LGPL-3.0-or-later" },
    { pkg: "old-pkg", license: "MIT OR Apache-2.0" },
  ]);
  assert.deepEqual(violations(entries), []);
});

test("skips workspace crates in cargo metadata", () => {
  const entries = fromCargoMetadata({
    workspace_members: ["path+file:///c/oracle#0.1.0"],
    packages: [
      { id: "path+file:///c/oracle#0.1.0", name: "oracle", license: null },
      { id: "registry+serde#1.0.0", name: "serde", license: "MIT OR Apache-2.0" },
      { id: "registry+nolicense#1.0.0", name: "nolicense", license: null },
    ],
  });
  assert.deepEqual(
    violations(entries).map((e) => e.pkg),
    ["nolicense"],
  );
});
