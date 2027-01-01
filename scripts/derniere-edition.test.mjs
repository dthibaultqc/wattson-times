#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
execFileSync("node", ["scripts/build.mjs"], { cwd: ROOT, stdio: "inherit" });

const editions = fs.readdirSync(path.join(ROOT, "editions"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, "editions", f), "utf8")))
  .sort((a, b) => a.date.localeCompare(b.date));
const latest = editions.at(-1);
const file = path.join(ROOT, "dist", "derniere-edition.json");
const data = JSON.parse(fs.readFileSync(file, "utf8"));

const expected = {
  numero: latest.numero,
  date: latest.date,
  speciale: Boolean(latest.speciale),
  manchette: latest.manchette.titre,
  titreCourt: latest.titreCourt,
  certitude: latest.manchette.certitude,
  url: `https://wattson-times.vercel.app/editions/${latest.date}`,
  cloture: latest.tsla?.prix ?? null,
  dateCloture: latest.tsla?.dateCloture ?? null,
  variation: latest.tsla?.variationPct ?? null,
  source: latest.tsla?.source ?? null,
};

const problems = [];
if (data.numero !== expected.numero) problems.push("numero");
if (data.date !== expected.date) problems.push("date");
if (typeof data.dateLibelle !== "string" || !data.dateLibelle.includes(latest.date.slice(0, 4))) problems.push("dateLibelle");
if (data.speciale !== expected.speciale) problems.push("speciale");
if (data.manchette !== expected.manchette) problems.push("manchette");
if (data.titreCourt !== expected.titreCourt) problems.push("titreCourt");
if (data.certitude !== expected.certitude) problems.push("certitude");
if (data.url !== expected.url) problems.push("url");
if (data.tsla?.cloture !== expected.cloture) problems.push("tsla.cloture");
if (data.tsla?.date !== expected.dateCloture) problems.push("tsla.date");
if (data.tsla?.variation !== expected.variation) problems.push("tsla.variation");
if (JSON.stringify(data.tsla?.source) !== JSON.stringify(expected.source)) problems.push("tsla.source");

if (problems.length) {
  console.error("derniere-edition.json ne correspond pas à l'édition la plus récente :", problems.join(", "));
  process.exit(1);
}
console.log(`derniere-edition.json correspond à l'édition n° ${latest.numero}.`);
