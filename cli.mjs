#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { evaluate, csv } from "./lib/engine.mjs";
const [file, format = "json", mode = "dev"] = process.argv.slice(2);
if (!file || file === "--help") {
  console.log("Usage: node dist/cli.mjs input.json [json|csv] [dev|reveal]");
  process.exit(file ? 0 : 2);
}
try {
  if (!"json|csv".split("|").includes(format))
    throw Error("Unsupported output format.");
  if (!["dev", "reveal"].includes(mode)) throw Error("Choose dev or reveal.");
  const raw = await readFile(file, "utf8");
  if (new TextEncoder().encode(raw).length > 400000)
    throw Error("Input file limit exceeded.");
  const parsed = JSON.parse(raw),
    input = parsed.input || parsed,
    report = evaluate(input, { holdout: mode === "reveal" });
  let output = JSON.stringify(report, null, 2) + "\n";
  if (format === "csv") output = csv(report);
  process.stdout.write(output);
} catch (e) {
  console.error("signalbench: " + e.message);
  process.exitCode = 1;
}
