#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIST = path.join(ROOT, "dist");
const CERT = {
  fait_confirme: "Fait confirmé",
  annonce_officielle: "Annonce officielle",
  rumeur_non_confirme: "Rumeur / Non confirmé",
  speculation: "Spéculation",
};
const MONTHS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const REGIONS = [
  ["Canada", "canada", "CA"],
  ["États-Unis", "usa", "US"],
  ["International", "intl", "INT"],
];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function dateLong(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
function money(n) {
  return n.toFixed(2).replace(".", ",") + " $ US";
}
function pct(n) {
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toFixed(2).replace(".", ",")} %`;
}
function accentTitle(title) {
  return esc(title).replace(/(\d+(?:,\d+)?\s*%)/, '<span class="volt-accent">$1</span>');
}

function loadEditions() {
  const dir = path.join(ROOT, "editions");
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function layout({ title, body, une = false, edition = false }) {
  const motion = edition
    ? `<script>if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("motion-ok")</script>`
    : "";
  return `<!DOCTYPE html>
<html lang="fr-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${motion}
<link rel="stylesheet" href="/site.css">
</head>
<body>
<div class="sheet${une ? " une" : ""}" id="sheet">
${body}
</div>
${edition ? `<script src="/une.js"></script>` : ""}
</body>
</html>`;
}

function stamp(cert) {
  return `<span class="stamp ${esc(cert)}">${esc(CERT[cert] || cert)}</span>`;
}
function sources(list) {
  return `<div class="sources"><strong>Sources</strong><ol>${list.map((s) => `<li><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.nom)}</a>, ${esc(s.date)}</li>`).join("")}</ol></div>`;
}
function story(article, id) {
  const paras = (article.texte || []).map((p) => `<p>${esc(p)}</p>`).join("");
  const regions = (article.regions || []).map((r) => esc(r)).join(" · ");
  return `<article class="story spark-target" id="${esc(id)}"><div class="story-kicker"><span>${esc(article.section)}</span>${stamp(article.certitude)}</div><h3>${esc(article.titre)}</h3>${article.chapo ? `<p class="chapo">${esc(article.chapo)}</p>` : ""}${paras}${regions ? `<p class="story-regions">${regions}</p>` : ""}${sources(article.sources)}</article>`;
}
function canadaBox(edition, cls) {
  const items = edition.auCanada.items.map((it) => `<li>${it.certitude ? stamp(it.certitude) + " " : ""}${esc(it.texte)}</li>`).join("");
  return `<aside class="canada-box ${cls}"><div class="canada-head"><h2>${esc(edition.auCanada.titre || "Au Canada")}</h2><span class="canada-badge">Québec et Canada</span></div><p class="canada-sub">${esc(edition.auCanada.sousTitre || "")}</p><ul class="canada-list">${items}</ul></aside>`;
}

function primaryRegion(article) {
  const regions = article.regions || [];
  if (regions.includes("Canada")) return "Canada";
  if (regions.includes("États-Unis")) return "États-Unis";
  return "International";
}

function topbar(editions, edition) {
  const i = editions.findIndex((e) => e.date === edition.date);
  const prev = editions[i - 1];
  const next = editions[i + 1];
  const prevLink = prev
    ? `<a class="ed-arrow spark-target" href="/editions/${prev.date}">← n° ${prev.numero}</a>`
    : `<span class="ed-arrow disabled" aria-disabled="true">←</span>`;
  const nextLink = next
    ? `<a class="ed-arrow spark-target" href="/editions/${next.date}">n° ${next.numero} →</a>`
    : `<span class="ed-arrow disabled" aria-disabled="true">Dernière</span>`;
  return `<nav class="topbar" aria-label="Navigation principale">
    <div class="nav-links"><a href="/">La une</a><a href="/archives">Archives</a><a href="/a-propos">À propos</a></div>
    <div class="edition-switcher" aria-label="Changer d'édition">
      ${prevLink}
      <span class="ed-current">Éd. n° ${edition.numero}</span>
      ${nextLink}
      <button class="replay-btn spark-target" type="button" id="replayBtn">Rejouer</button>
    </div>
  </nav>`;
}

function masthead(edition) {
  const special = edition.speciale ? " · Édition spéciale" : "";
  return `<header class="masthead-wrap">
    <div class="ears">
      <div class="ear-box"><strong>Veille sourcée</strong>Tesla, xAI, SpaceX</div>
      <div class="watt-emblem"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2L4 13.5h6.5L9.5 22 20 10.5h-6.5L13.5 2z"/></svg><span>Sous haute tension</span></div>
      <div class="ear-box right"><strong>Parution</strong>Mardi et vendredi, 6 h (heure de l'Est)</div>
    </div>
    <h1 class="masthead">Le Wattson Times</h1>
    <p class="tagline">L’écosystème Musk, avec un regard canadien et québécois</p>
    <div class="folio-bar">
      <span class="edition-pill"><span class="live-dot" aria-hidden="true"></span> Musk Radar · Édition n° ${edition.numero}${special}</span>
      <span>${esc(dateLong(edition.date))}</span>
      <span>${esc(edition.lieu || "Québec")}</span>
    </div>
  </header>`;
}

function tickerItems(edition) {
  const t = edition.tsla;
  if (!t) return [];
  const items = [];
  if (t.symbole) items.push(`<div class="hv-item"><span class="hv-sym">${esc(t.symbole)}</span></div>`);
  if (typeof t.prix === "number" && t.dateCloture) {
    items.push(`<div class="hv-item"><span class="hv-sym">Clôture</span><span class="hv-val">${esc(money(t.prix))}</span><span class="hv-delta muted">${esc(dateLong(t.dateCloture))}</span></div>`);
  }
  if (typeof t.variationPct === "number") {
    const dir = t.variationPct > 0 ? "up" : t.variationPct < 0 ? "down" : "muted";
    items.push(`<div class="hv-item"><span class="hv-sym">Variation</span><span class="hv-delta ${dir}">${esc(pct(t.variationPct))}</span></div>`);
  }
  if (t.source?.nom && t.source?.url && t.source?.date) {
    items.push(`<div class="hv-item"><span class="hv-sym">Source</span><a class="hv-val" href="${esc(t.source.url)}" rel="noopener noreferrer">${esc(t.source.nom)}</a><span class="hv-delta muted">${esc(t.source.date)}</span></div>`);
  }
  return items;
}

function ticker(edition) {
  const items = tickerItems(edition);
  if (!items.length) return "";
  const dup = items.map((item) => item.replace('class="hv-item"', 'class="hv-item hv-dup" aria-hidden="true"')).join("");
  return `<section class="hv-band" aria-label="Ligne haute tension">
    <div class="hv-label"><span class="bolt-icon" aria-hidden="true">⚡</span><span>Ligne haute tension</span></div>
    <div class="hv-track-wrap" tabindex="0"><div class="hv-track">${items.join("")}${dup}</div></div>
  </section>`;
}

function lead(edition) {
  const m = edition.manchette;
  const paras = m.texte.map((p, i) => `<p class="${i === 0 && /^\p{L}/u.test(p) ? "dropcap" : ""}">${esc(p)}</p>`).join("");
  const versions = edition.versions ? `<aside class="versions-box"><h3>${esc(edition.versions.titre)}</h3><table class="versions-table"><thead><tr><th>Build</th><th>FSD</th><th>Sortie</th><th class="num">TeslaFi</th></tr></thead><tbody>${edition.versions.lignes.map((r) => `<tr><td>${esc(r.build)}</td><td>${esc(r.fsd)}</td><td>${esc(r.sortie)}</td><td class="num">${esc(r.teslafi)}</td></tr>`).join("")}</tbody></table></aside>` : "";
  return `<section class="lead-section" id="manchette">
    <div class="lead-header">
      <div class="kicker-row"><span class="kicker">${esc(m.section)}</span>${stamp(m.certitude)}</div>
      <div class="arc-stage">
        <svg class="arc-svg" viewBox="0 0 1100 110" preserveAspectRatio="none" aria-hidden="true">
          <path class="arc-glow" d="M 8 56 L 96 42 L 152 68 L 244 26 L 312 72 L 420 30 L 492 64 L 610 22 L 690 70 L 798 34 L 876 66 L 984 28 L 1092 54 M 244 26 L 280 8 M 610 22 L 642 4 M 690 70 L 724 94"/>
          <path class="arc-core" d="M 8 56 L 96 42 L 152 68 L 244 26 L 312 72 L 420 30 L 492 64 L 610 22 L 690 70 L 798 34 L 876 66 L 984 28 L 1092 54 M 244 26 L 280 8 M 610 22 L 642 4 M 690 70 L 724 94"/>
          <path class="arc-white" d="M 8 56 L 96 42 L 152 68 L 244 26 L 312 72 L 420 30 L 492 64 L 610 22 L 690 70 L 798 34 L 876 66 L 984 28 L 1092 54"/>
        </svg>
        <h2 class="manchette">${accentTitle(m.titre)}</h2>
      </div>
      <p class="deck ink-reveal">${esc(m.chapo)}</p>
    </div>
    <div class="lead-grid">
      <div class="ink-reveal"><div class="lead-copy">${paras}</div>${sources(m.sources)}</div>
      <div class="lead-aside ink-reveal canada-desktop">${canadaBox(edition, "")}${versions}</div>
    </div>
  </section>`;
}

function regions(edition) {
  const indexOf = new Map(edition.articles.map((a, i) => [a, i]));
  const cols = REGIONS.map(([label, key, code]) => {
    const articles = edition.articles.filter((a) => primaryRegion(a) === label);
    const body = articles.length
      ? articles.map((a) => story(a, `article-${indexOf.get(a)}`)).join("")
      : `<p class="region-empty">Aucun article classé dans cette région pour cette édition.</p>`;
    return `<div class="region-col" data-region-col="${key}"><div class="region-title"><span>${esc(label)}</span><span class="r-code">${code} / ${String(articles.length).padStart(2, "0")}</span></div>${body}</div>`;
  }).join("");
  return `<section class="regions" id="regions">
    <div class="regions-header">
      <div class="section-eyebrow">Couverture par région</div>
      <div class="region-tabs" role="tablist" aria-label="Filtrer par région">
        <button class="region-tab active" type="button" data-region="all" role="tab" aria-selected="true">Toutes</button>
        <button class="region-tab" type="button" data-region="canada" role="tab" aria-selected="false">Canada</button>
        <button class="region-tab" type="button" data-region="usa" role="tab" aria-selected="false">États-Unis</button>
        <button class="region-tab" type="button" data-region="intl" role="tab" aria-selected="false">International</button>
      </div>
    </div>
    <div class="regions-grid">${cols}</div>
  </section>`;
}

function legend() {
  return `<div class="legend"><span>Niveaux de certitude :</span>${Object.entries(CERT).map(([k, v]) => `<span class="stamp ${k}">${v}</span>`).join("")}</div>
  <footer class="colophon">Le Wattson Times · Musk Radar · les estimations sont marquées ESTIMATION.</footer>`;
}

function kiosque(editions, current) {
  const cards = [...editions].reverse().map((ed) => `<a class="mini spark-target${ed.date === current.date ? " current" : ""}" href="${ed.date === current.date ? "/" : `/editions/${ed.date}`}">
    ${ed.date === current.date ? `<span class="mini-badge">Édition en cours</span>` : ""}
    <div class="m-title">Le Wattson Times</div>
    <div class="m-folio">Musk Radar · n° ${ed.numero}<br>${esc(dateLong(ed.date))}</div>
    <p class="m-hed">${esc(ed.titreCourt || ed.manchette.titre)}</p>
  </a>`).join("");
  return `<section class="kiosque" id="kiosque"><h2>Le kiosque</h2>
    <div class="kiosque-bar"><button type="button" class="spark-target" data-kiosque-prev aria-label="Édition précédente du kiosque">Préc.</button><button type="button" class="spark-target" data-kiosque-next aria-label="Édition suivante du kiosque">Suiv.</button></div>
    <div class="rail" data-kiosque>${cards}</div></section>`;
}

function pager(editions, edition) {
  const i = editions.findIndex((e) => e.date === edition.date);
  const prev = editions[i - 1];
  const next = editions[i + 1];
  return `<nav class="pager">
    ${prev ? `<a class="spark-target" href="/editions/${prev.date}"><span>Édition précédente</span><strong>n° ${prev.numero} · ${esc(dateLong(prev.date))}</strong></a>` : "<span></span>"}
    ${next ? `<a class="spark-target" href="/editions/${next.date}"><span>Édition suivante</span><strong>n° ${next.numero} · ${esc(dateLong(next.date))}</strong></a>` : `<a class="spark-target" href="/"><span>La une</span><strong>Édition n° ${editions.at(-1).numero}</strong></a>`}
  </nav>`;
}

function editionPage(editions, edition, { home = false } = {}) {
  const body = `${topbar(editions, edition)}
    ${masthead(edition)}
    ${ticker(edition)}
    ${lead(edition)}
    ${canadaBox(edition, "canada-mobile")}
    <div class="fold-line" aria-hidden="true"><span class="fold-label">Pli de la une</span></div>
    ${regions(edition)}
    ${home ? kiosque(editions, edition) : ""}
    ${pager(editions, edition)}
    ${legend()}`;
  const title = home
    ? `Le Wattson Times — Musk Radar, ${dateLong(edition.date)}`
    : `Musk Radar · Édition n° ${edition.numero} · ${dateLong(edition.date)}`;
  return layout({ title, body, une: home, edition: true });
}

function simpleNav() {
  return `<nav class="topbar" aria-label="Navigation principale"><div class="nav-links"><a href="/">La une</a><a href="/archives">Archives</a><a href="/a-propos">À propos</a></div></nav>`;
}

function archivesPage(editions) {
  const index = [];
  for (const ed of editions) {
    const push = (article, anchor) => {
      index.push({
        titre: article.titre,
        chapo: article.chapo,
        section: article.section,
        certitude: article.certitude,
        certitudeLibelle: CERT[article.certitude],
        regions: article.regions,
        numero: ed.numero,
        dateLibelle: dateLong(ed.date),
        url: `/editions/${ed.date}#${anchor}`,
        recherche: [article.titre, article.chapo, ...(article.texte || []), article.section, ...(article.sources || []).map((s) => s.nom)].join(" "),
      });
    };
    push(ed.manchette, "manchette");
    ed.articles.forEach((a, i) => push(a, `article-${i}`));
  }
  const sections = [...new Set(index.map((i) => i.section))].sort();
  const latest = editions.at(-1);
  const body = `${simpleNav()}
  <header class="masthead-wrap">
    <h1 class="masthead">Le Wattson Times</h1>
    <p class="tagline">L’écosystème Musk, avec un regard canadien et québécois</p>
    <div class="folio-bar"><span>Musk Radar · Édition n° ${latest.numero}</span><span>${esc(dateLong(latest.date))}</span><span>Québec</span></div>
  </header>
  <main class="prose" style="max-width:none">
    <h2>Archives</h2>
    <p>Recherche plein texte dans toutes les éditions. Les filtres Canada et États-Unis suivent la région de chaque article.</p>
    <div class="filters">
      <input id="q" type="search" placeholder="Rechercher un mot, une source, un lieu">
      <select id="section"><option value="">Toutes les sections</option>${sections.map((s) => `<option>${esc(s)}</option>`).join("")}</select>
      <select id="certitude"><option value="">Tous les niveaux</option>${Object.entries(CERT).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      <select id="region"><option value="">Toutes les régions</option><option>Canada</option><option>États-Unis</option><option>International</option></select>
    </div>
    <p id="compte"></p>
    <div id="resultats"></div>
  </main>
  <script type="application/json" id="index-archives">${JSON.stringify(index).replace(/</g, "\\u003c")}</script>
  <script src="/archives.js"></script>`;
  return layout({ title: "Archives — Le Wattson Times", body });
}

function aboutPage() {
  const body = `${simpleNav()}
  <header class="masthead-wrap">
    <h1 class="masthead">Le Wattson Times</h1>
    <p class="tagline">Veille de l’écosystème Musk, avec un regard canadien et québécois</p>
    <p class="parution">Parution : mardi et vendredi, 6 h (heure de l'Est)</p>
  </header>
  <main class="prose">
    <h2>À propos</h2>
    <p>Chaque édition s’appelle Musk Radar. Elle rassemble des nouvelles sur Tesla, xAI, SpaceX et l’écosystème Musk, y compris les nouvelles des États-Unis et d’ailleurs. L’encadré Au Canada et la pertinence canadienne s’ajoutent à ces nouvelles ; ils ne les remplacent pas.</p>
    <h2>Les quatre niveaux de certitude</h2>
    <p>${stamp("fait_confirme")} Un fait établi par une source primaire, un registre ou plusieurs sources concordantes.</p>
    <p>${stamp("annonce_officielle")} Une déclaration de l’entreprise, d’un dirigeant ou d’une autorité. Ce n’est pas encore un résultat vérifié.</p>
    <p>${stamp("rumeur_non_confirme")} Un témoignage, un résumé ou une source tierce non confirmée.</p>
    <p>${stamp("speculation")} Une hypothèse, sans donnée qui la tranche.</p>
    <h2>Sources datées</h2>
    <p>Chaque article cite ses sources, avec le nom, le lien et la date. Une source sans date dans le Radar porte la date de l’édition, soit le jour où elle a été consultée.</p>
    <h2>Estimations</h2>
    <p>Un chiffre calculé, et non publié tel quel par la source, est marqué ESTIMATION dans le texte.</p>
    <h2>Ligne haute tension</h2>
    <p>Le bandeau reprend uniquement le cours TSLA enregistré dans l’édition affichée, avec sa date de clôture et sa source. Il n’interroge aucune API boursière.</p>
  </main>`;
  return layout({ title: "À propos — Le Wattson Times", body });
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const src = path.join(from, name);
    const dest = path.join(to, name);
    if (fs.statSync(src).isDirectory()) copyDir(src, dest);
    else fs.copyFileSync(src, dest);
  }
}

const editions = loadEditions();
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
copyDir(path.join(ROOT, "fonts"), path.join(DIST, "fonts"));
copyDir(path.join(ROOT, "public"), DIST);
fs.copyFileSync(path.join(ROOT, "src/site.css"), path.join(DIST, "site.css"));
fs.copyFileSync(path.join(ROOT, "src/archives.js"), path.join(DIST, "archives.js"));
fs.copyFileSync(path.join(ROOT, "src/une.js"), path.join(DIST, "une.js"));

const latest = editions.at(-1);
write(path.join(DIST, "index.html"), editionPage(editions, latest, { home: true }));
for (const ed of editions) write(path.join(DIST, "editions", `${ed.date}.html`), editionPage(editions, ed));
write(path.join(DIST, "archives", "index.html"), archivesPage(editions));
write(path.join(DIST, "a-propos", "index.html"), aboutPage());
console.log(`Site généré : ${editions.length} éditions.`);
