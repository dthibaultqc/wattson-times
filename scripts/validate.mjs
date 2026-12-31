#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.join(ROOT, "editions");
const CERT = new Set(["fait_confirme", "annonce_officielle", "rumeur_non_confirme", "speculation"]);
const REGIONS = new Set(["Canada", "États-Unis", "International"]);
const BANNED = [
  [/\bDavid\b/i, "David"],
  [/\bThibault\b/i, "Thibault"],
  [/\bStela\b/i, "Stela"],
];
const TUTOIEMENT = /(?<![\p{L}\p{N}’'])(?:ton|ta|tes|toi|te)(?![\p{L}\p{N}])/iu;
const EMOTICON = /(?:[:;=]-?[)D(])|\p{Extended_Pictographic}/u;

function walkStrings(value, trail, out) {
  if (typeof value === "string") out.push([trail, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, `${trail}[${i}]`, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) walkStrings(v, trail ? `${trail}.${k}` : k, out);
  }
}

function stripEnglishQuotes(text) {
  return text.replace(/«[^»]*»/g, " ").replace(/"[^"]*"/g, " ").replace(/“[^”]*”/g, " ");
}

function checkSources(sources, where, errors) {
  if (!Array.isArray(sources) || sources.length === 0) {
    errors.push(`${where} : aucune source`);
    return;
  }
  sources.forEach((s, i) => {
    if (!s || !s.nom || !s.url || !s.date) {
      errors.push(`${where} : source ${i + 1} incomplète (nom, URL et date requis)`);
    } else if (!/^https?:\/\//.test(s.url)) {
      errors.push(`${where} : URL invalide (${s.url})`);
    }
  });
}

function norm(text) {
  return String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function checkQuality(article, where, errors) {
  const title = article.titre || "";
  const chapo = article.chapo || "";
  const texte = Array.isArray(article.texte) ? article.texte.join(" ") : (article.texte || "");
  if (title && (/^[a-zàâäéèêëïîôùûüç]/.test(title) || /^[;,.):]/.test(title))) {
    errors.push(`${where} : le titre commence par une minuscule ou une ponctuation`);
  }
  for (const [label, value] of [["titre", title], ["chapô", chapo], ["texte", texte]]) {
    if ((value.match(/\(/g) || []).length > (value.match(/\)/g) || []).length) {
      errors.push(`${where} : parenthèse non fermée dans le ${label}`);
    }
    if (/\(\s|\s\)/.test(value)) errors.push(`${where} : espace parasite dans le ${label}`);
  }
  if (norm(title) && norm(title) === norm(chapo)) errors.push(`${where} : le chapô répète le titre`);
  const titleKey = title.trim().toLowerCase();
  const chapoKey = chapo.trim().toLowerCase();
  if (titleKey && chapoKey.startsWith(titleKey)) errors.push(`${where} : le chapô commence par le titre`);
  if (/^\s*[;,]/.test(texte)) errors.push(`${where} : le texte commence par une ponctuation`);
}

function checkArticle(article, where, errors) {
  if (!article || typeof article !== "object") {
    errors.push(`${where} : article manquant`);
    return;
  }
  if (!article.titre) errors.push(`${where} : titre manquant`);
  if (!article.section) errors.push(`${where} : section manquante`);
  if (!CERT.has(article.certitude)) errors.push(`${where} : niveau de certitude manquant ou inconnu`);
  if (!Array.isArray(article.regions) || article.regions.length === 0 || article.regions.some((r) => !REGIONS.has(r))) {
    errors.push(`${where} : région manquante (Canada, États-Unis ou International)`);
  }
  const texte = Array.isArray(article.texte) ? article.texte.join(" ") : article.texte;
  if (!texte) errors.push(`${where} : texte manquant`);
  checkSources(article.sources, where, errors);
  checkQuality(article, where, errors);
}

export function validateEdition(data, file) {
  const errors = [];
  if (!Number.isInteger(data.numero) || data.numero < 1) errors.push(`${file} : numéro manquant`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date || "")) errors.push(`${file} : date invalide`);
  if (!data.periode) errors.push(`${file} : période couverte manquante`);
  if (!data.titreCourt) errors.push(`${file} : titreCourt manquant`);
  const titles = new Set();
  for (const article of [data.manchette, ...(data.articles || [])]) {
    const key = norm(article?.titre);
    if (key && titles.has(key)) errors.push(`${file} : article en double (${article.titre})`);
    if (key) titles.add(key);
  }
  if (!data.manchette) errors.push(`${file} : manchette manquante`);
  else {
    checkArticle(data.manchette, `${file} manchette`, errors);
    if ((data.manchette.titre || "").length > 110) errors.push(`${file} : manchette de plus de 110 caractères`);
  }
  if (!Array.isArray(data.articles) || data.articles.length === 0) errors.push(`${file} : aucun article`);
  else data.articles.forEach((a, i) => checkArticle(a, `${file} article ${i + 1}`, errors));
  if (!data.auCanada || !Array.isArray(data.auCanada.items) || data.auCanada.items.length === 0) {
    errors.push(`${file} : encadré Au Canada manquant`);
  }
  if (data.tsla) {
    if (typeof data.tsla.prix !== "number" || !data.tsla.dateCloture) {
      errors.push(`${file} : cours TSLA incomplet`);
    }
    const src = data.tsla.source;
    if (!src || !src.nom || !src.url || !src.date) {
      errors.push(`${file} : source TSLA incomplète (nom, URL et date requis)`);
    } else if (!/^https?:\/\//.test(src.url)) {
      errors.push(`${file} : URL TSLA invalide (${src.url})`);
    }
  }
  const strings = [];
  walkStrings(data, "", strings);
  for (const [trail, text] of strings) {
    for (const [rx, label] of BANNED) {
      if (rx.test(text)) errors.push(`${file} ${trail} : mention interdite « ${label} »`);
    }
    const visible = stripEnglishQuotes(text);
    if (TUTOIEMENT.test(visible)) errors.push(`${file} ${trail} : tutoiement`);
    if (!/^https?:\/\//.test(text) && EMOTICON.test(text)) errors.push(`${file} ${trail} : émoticône`);
  }
  return errors;
}

export function validateAll(dir = DIR) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const errors = [];
  const numeros = new Set();
  const dates = new Set();
  if (files.length === 0) errors.push("Aucune édition dans editions/");
  for (const file of files) {
    let data;
    try {
      data = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    } catch (err) {
      errors.push(`${file} : JSON illisible (${err.message})`);
      continue;
    }
    if (file !== `${data.date}.json`) errors.push(`${file} : le nom doit être ${data.date}.json`);
    if (numeros.has(data.numero)) errors.push(`${file} : numéro ${data.numero} en double`);
    if (dates.has(data.date)) errors.push(`${file} : date en double`);
    numeros.add(data.numero);
    dates.add(data.date);
    errors.push(...validateEdition(data, file));
  }
  return errors;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const errors = validateAll();
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log("Éditions valides.");
}
