#!/usr/bin/env node

/**
 * check-licenses.mjs
 *
 * Fails when a dependency's license expression is not satisfied by the
 * allowlist. Expressions are evaluated, not substring-matched: `A OR B` needs
 * one allowed side, `A AND B` needs both, `A/B` is read as `A OR B` and
 * `A WITH exception` as `A`.
 *
 * Usage:
 *   license-checker --production --json > licenses.json
 *   node scripts/check-licenses.mjs npm licenses.json
 *
 *   cargo metadata --format-version 1 --locked > metadata.json
 *   node scripts/check-licenses.mjs cargo metadata.json
 */

import { readFileSync } from "fs";
import { fileURLToPath } from "url";

export const ALLOWED = new Set([
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "CC0-1.0",
  "0BSD",
  "Unlicense",
  "Python-2.0",
  "BlueOak-1.0.0",
  "Unicode-3.0",
]);

// Licenses allowed only for the named packages (exact name or name prefix),
// so a version bump does not need a config change.
export const EXCEPTIONS = {
  // Browser support data read by browserslist at build time.
  "CC-BY-4.0": ["caniuse-lite"],
  // Native libvips binary that sharp loads for next/image.
  "LGPL-3.0-or-later": ["@img/sharp-libvips-"],
  // Build-time source map upload CLI; converts to MIT after two years.
  "FSL-1.1-MIT": ["@sentry/cli"],
};

function isAllowed(id, pkg) {
  if (ALLOWED.has(id)) return true;
  return (EXCEPTIONS[id] ?? []).some((name) => pkg === name || pkg.startsWith(name));
}

/** True when the SPDX-style expression is satisfied for package `pkg`. */
export function satisfies(expression, pkg) {
  const tokens = (expression.replaceAll("/", " OR ").match(/\(|\)|[^\s()]+/g) ?? []).filter(
    (t, i, all) => t.toUpperCase() !== "WITH" && all[i - 1]?.toUpperCase() !== "WITH",
  );
  let pos = 0;
  const fail = () => {
    throw new Error(`cannot parse license expression "${expression}"`);
  };
  // or := and ("OR" and)* ; and := atom ("AND" atom)* ; atom := id | "(" or ")"
  const atom = () => {
    const t = tokens[pos++];
    if (t === undefined || t === ")" || /^(AND|OR)$/i.test(t)) fail();
    if (t !== "(") return isAllowed(t.replace(/\*$/, ""), pkg);
    const value = or();
    if (tokens[pos++] !== ")") fail();
    return value;
  };
  const and = () => {
    let value = atom();
    while (/^AND$/i.test(tokens[pos] ?? "")) {
      pos++;
      value = atom() && value;
    }
    return value;
  };
  const or = () => {
    let value = and();
    while (/^OR$/i.test(tokens[pos] ?? "")) {
      pos++;
      value = and() || value;
    }
    return value;
  };
  const value = or();
  if (pos !== tokens.length) fail();
  return value;
}

/** [{ pkg, license }] from `license-checker --json` output. */
export function fromLicenseChecker(json) {
  return Object.entries(json).map(([key, info]) => {
    const pkg = key.slice(0, key.lastIndexOf("@"));
    const { licenses } = info;
    // An array comes from the old `licenses: [...]` field, which lists choices.
    const license = Array.isArray(licenses) ? licenses.join(" OR ") : (licenses ?? "");
    return { pkg: pkg || key, license };
  });
}

/** [{ pkg, license }] from `cargo metadata` output, skipping our own crates. */
export function fromCargoMetadata(json) {
  const own = new Set(json.workspace_members);
  return json.packages
    .filter((p) => !own.has(p.id))
    .map((p) => ({ pkg: p.name, license: p.license ?? "" }));
}

/** Packages whose license is missing, unparseable or not allowed. */
export function violations(entries) {
  return entries.filter(({ pkg, license }) => {
    try {
      return license === "" || !satisfies(license, pkg);
    } catch {
      return true;
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [kind, file] = process.argv.slice(2);
  const parse = { npm: fromLicenseChecker, cargo: fromCargoMetadata }[kind];
  if (!parse || !file) {
    console.error("Usage: node scripts/check-licenses.mjs <npm|cargo> <file.json>");
    process.exit(2);
  }
  const bad = violations(parse(JSON.parse(readFileSync(file, "utf8"))));
  if (bad.length > 0) {
    console.error(`✖ ${bad.length} ${kind} package(s) with a license outside the allowlist:`);
    for (const { pkg, license } of bad) console.error(`  ${pkg}: ${license || "(none)"}`);
    console.error("Allowlist and exceptions: scripts/check-licenses.mjs");
    process.exit(1);
  }
  console.log(`✔ All ${kind} licenses are allowed.`);
}
