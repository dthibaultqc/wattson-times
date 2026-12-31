#!/usr/bin/env node
import { webkit, devices } from "playwright";

const url = process.argv[2] || "http://127.0.0.1:4173/editions/2026-12-18.html";
const selectors = [".masthead", ".manchette", ".deck", ".ear-box.right", ".folio-bar", ".bourse", ".bourse-px"];
const browser = await webkit.launch();
let failed = false;

for (const scheme of ["light", "dark"]) {
  const context = await browser.newContext({
    ...devices["iPhone 13"],
    colorScheme: scheme,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (const y of [0, 280, 720, Math.max(0, height - 900)]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(150);
    const rows = await page.evaluate((sels) => sels.map((sel) => {
      const el = document.querySelector(sel);
      if (!el) return { sel, missing: true };
      const cs = getComputedStyle(el);
      return { sel, color: cs.color, opacity: cs.opacity, fill: cs.webkitTextFillColor, bg: cs.backgroundColor };
    }), selectors);
    for (const row of rows) {
      const ok = !row.missing && row.color === "rgb(17, 17, 17)" && row.opacity === "1" && row.fill === "rgb(17, 17, 17)";
      if (!ok) {
        failed = true;
        console.error(scheme, y, row);
      }
    }
    const bourseBg = await page.evaluate(() => getComputedStyle(document.querySelector(".bourse")).backgroundColor);
    if (bourseBg !== "rgb(244, 239, 228)") {
      failed = true;
      console.error(scheme, y, "bourse background", bourseBg);
    }
  }
  await context.close();
  console.log(`iPhone ${scheme} : texte #111, opacité 1, encadré papier.`);
}

await browser.close();
if (failed) process.exit(1);
