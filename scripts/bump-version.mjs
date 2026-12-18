#!/usr/bin/env node
// Sets the app version everywhere it is written and dates the changelog:
//   npm run bump -- 0.8.0
// Updates package.json, package-lock.json, src-tauri/tauri.conf.json,
// src-tauri/Cargo.toml, src-tauri/Cargo.lock and moves CHANGELOG.md's
// "Unreleased" notes under the new version. Commit and tag afterwards.
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
  console.error("Usage: npm run bump -- <major.minor.patch>");
  process.exit(1);
}

function edit(path, change) {
  const before = readFileSync(path, "utf8");
  const after = change(before);
  if (after === before) throw new Error(`${path}: nothing to change (already ${version}?)`);
  writeFileSync(path, after);
  console.log(`updated ${path}`);
}

const json = (path, set) =>
  edit(path, (text) => {
    const data = JSON.parse(text);
    set(data);
    return JSON.stringify(data, null, 2) + "\n";
  });

json("package.json", (d) => (d.version = version));
json("package-lock.json", (d) => {
  d.version = version;
  d.packages[""].version = version;
});
json("src-tauri/tauri.conf.json", (d) => (d.version = version));
edit("src-tauri/Cargo.toml", (t) => t.replace(/^version = "[^"]+"/m, `version = "${version}"`));
edit("src-tauri/Cargo.lock", (t) =>
  t.replace(/(\[\[package\]\]\nname = "rustman"\nversion = )"[^"]+"/, `$1"${version}"`),
);
const today = new Date().toISOString().slice(0, 10);
edit("CHANGELOG.md", (t) => t.replace("## [Unreleased]\n", `## [Unreleased]\n\n## [${version}] - ${today}\n`));
