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
  if (n === null || n === undefined) return "";
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toFixed(2).replace(".", ",")} %`;
}

function loadEditions() {
  const dir = path.join(ROOT, "editions");
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function layout({ title, body, une = false }) {
  return `<!DOCTYPE html>
<html lang="fr-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/site.css">
</head>
<body>
<div class="sheet${une ? " une" : ""}">
<nav class="nav"><a href="/">La une</a><a href="/archives">Archives</a><a href="/a-propos">À propos</a></nav>
${body}
</div>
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
  return `<article class="story" id="${esc(id)}">${stamp(article.certitude)}<h3>${esc(article.titre)}</h3>${article.chapo ? `<p><em>${esc(article.chapo)}</em></p>` : ""}${paras}${sources(article.sources)}</article>`;
}
function canadaBox(edition, cls) {
  const items = edition.auCanada.items.map((it) => `<li>${it.certitude ? stamp(it.certitude) + " " : ""}${esc(it.texte)}</li>`).join("");
  return `<aside class="canada ${cls}"><h2>${esc(edition.auCanada.titre || "Au Canada")}</h2><p class="sub">${esc(edition.auCanada.sousTitre || "")}</p><ul>${items}</ul></aside>`;
}

function packColumns(articles) {
  const groups = [];
  for (const article of articles) {
    const last = groups[groups.length - 1];
    if (!last || last.section !== article.section) groups.push({ section: article.section, articles: [article] });
    else last.articles.push(article);
  }
  const cols = [[], [], []];
  const weight = [0, 0, 0];
  for (const group of groups) {
    let i = 0;
    if (weight[1] < weight[0]) i = 1;
    if (weight[2] < weight[i]) i = 2;
    cols[i].push(group);
    weight[i] += group.articles.length;
  }
  return cols;
}

function masthead(edition) {
  const tsla = edition.tsla ? `<div class="tsla"><div>Bourse · TSLA</div><div class="px">${esc(money(edition.tsla.prix))}</div><div>${esc(pct(edition.tsla.variationPct))}</div><div>Clôture du ${esc(dateLong(edition.tsla.dateCloture))}</div></div>` : `<div></div>`;
  const special = edition.speciale ? " · Édition spéciale" : "";
  return `<header>
    <div class="ears">
      <div>Veille sourcée<br>Tesla, xAI, SpaceX</div>
      ${tsla}
      <div class="right">Parution : mardi et vendredi, 6 h (heure de l'Est)</div>
    </div>
    <div class="mast-rule"></div>
    <h1 class="masthead">Le Wattson Times</h1>
    <p class="tagline">L’écosystème Musk, avec un regard canadien et québécois</p>
    <p class="parution">Parution : mardi et vendredi, 6 h (heure de l'Est)</p>
    <div class="folio">Musk Radar · Édition n° ${edition.numero}${special} · ${esc(dateLong(edition.date))} · Québec</div>
  </header>`;
}

function lead(edition) {
  const m = edition.manchette;
  const paras = m.texte.map((p, i) => `<p class="${i === 0 && /^\p{L}/u.test(p) ? "drop lettrine" : ""}">${esc(p)}</p>`).join("");
  const versions = edition.versions ? `<aside class="versions"><h3>${esc(edition.versions.titre)}</h3><table><thead><tr><th>Build</th><th>FSD</th><th>Sortie</th><th>TeslaFi</th></tr></thead><tbody>${edition.versions.lignes.map((r) => `<tr><td>${esc(r.build)}</td><td>${esc(r.fsd)}</td><td>${esc(r.sortie)}</td><td class="num">${esc(r.teslafi)}</td></tr>`).join("")}</tbody></table></aside>` : "";
  return `<section class="lead" id="manchette">
    <div class="kicker">${esc(m.section)}</div>
    ${stamp(m.certitude)}
    <h2>${esc(m.titre)}</h2>
    <p class="deck">${esc(m.chapo)}</p>
    <div class="lead-grid"><div><div class="lead-text">${paras}</div>${sources(m.sources)}</div>${versions}</div>
  </section>`;
}

function columns(edition) {
  const cols = packColumns(edition.articles);
  const indexOf = new Map(edition.articles.map((a, i) => [a, i]));
  return `<div class="cols">${cols.map((groups, idx) => {
    const canada = idx === 2 ? canadaBox(edition, "canada-desktop") : "";
    const html = groups.map((g) => `<div class="section">${esc(g.section)}</div>${g.articles.map((a) => story(a, `article-${indexOf.get(a)}`)).join("")}`).join("");
    return `<div class="col">${canada}${html}</div>`;
  }).join("")}</div>`;
}

function legend() {
  return `<div class="legend"><span>Niveaux de certitude :</span>${Object.entries(CERT).map(([k, v]) => `<span class="stamp ${k}">${v}</span>`).join("")}</div>
  <footer class="colophon">Le Wattson Times · Musk Radar · les estimations sont marquées ESTIMATION.</footer>`;
}

function kiosque(editions) {
  const cards = [...editions].reverse().map((ed) => `<a class="mini" href="/editions/${ed.date}">
    <div class="m-title">Le Wattson Times</div>
    <div class="m-folio">Musk Radar · n° ${ed.numero}<br>${esc(dateLong(ed.date))}</div>
    <p class="m-hed">${esc(ed.titreCourt || ed.manchette.titre)}</p>
  </a>`).join("");
  return `<section class="kiosque"><h2>Le kiosque</h2>
    <div class="kiosque-bar"><button type="button" data-kiosque-prev aria-label="Éditions précédentes">←</button><button type="button" data-kiosque-next aria-label="Éditions suivantes">→</button></div>
    <div class="rail" data-kiosque>${cards}</div></section>
    <script src="/kiosque.js"></script>`;
}

function pager(editions, edition) {
  const i = editions.findIndex((e) => e.date === edition.date);
  const prev = editions[i - 1];
  const next = editions[i + 1];
  return `<nav class="pager">${prev ? `<a href="/editions/${prev.date}">← Édition précédente</a>` : "<span></span>"}${next ? `<a href="/editions/${next.date}">Édition suivante →</a>` : "<span></span>"}</nav>`;
}

function editionPage(editions, edition, { home = false } = {}) {
  const body = `${masthead(edition)}
    ${lead(edition)}
    ${canadaBox(edition, "canada-mobile")}
    ${home ? kiosque(editions) : ""}
    ${columns(edition)}
    ${home ? "" : pager(editions, edition)}
    ${legend()}`;
  const title = home
    ? `Le Wattson Times — Musk Radar, ${dateLong(edition.date)}`
    : `Musk Radar · Édition n° ${edition.numero} · ${dateLong(edition.date)}`;
  return layout({ title, body, une: home });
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
  const body = `<header>${masthead({ numero: editions.at(-1).numero, date: editions.at(-1).date, tsla: null, speciale: false }).replace(/<div class="folio">[\s\S]*<\/div>/, "")}</header>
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
  const body = `<header>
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
fs.copyFileSync(path.join(ROOT, "src/kiosque.js"), path.join(DIST, "kiosque.js"));

const latest = editions.at(-1);
write(path.join(DIST, "index.html"), editionPage(editions, latest, { home: true }));
for (const ed of editions) {
  // Ancres stables pour les archives.
  const html = editionPage(editions, ed, { home: false })
    .replace('class="lead"', 'class="lead" id="manchette"')
    .replace(/<article class="story" id="[^"]*"/g, (m, offset, full) => m);
  write(path.join(DIST, "editions", `${ed.date}.html`), editionPage(editions, ed));
}
write(path.join(DIST, "archives", "index.html"), archivesPage(editions));
write(path.join(DIST, "a-propos", "index.html"), aboutPage());
console.log(`Site généré : ${editions.length} éditions.`);
