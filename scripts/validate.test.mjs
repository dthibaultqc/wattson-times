#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateEdition } from "./validate.mjs";

const base = {
  numero: 1,
  date: "2026-10-29",
  periode: "du 28 au 29 octobre",
  titreCourt: "Titre court",
  manchette: {
    section: "À la une",
    titre: "Titre",
    chapo: "Chapô.",
    texte: ["Texte."],
    certitude: "fait_confirme",
    regions: ["États-Unis"],
    sources: [{ nom: "Source", url: "https://example.com", date: "2026-10-29" }],
  },
  articles: [{
    section: "Tesla et FSD",
    titre: "Article",
    chapo: "Chapô.",
    texte: ["Texte."],
    certitude: "fait_confirme",
    regions: ["Canada"],
    sources: [{ nom: "Source", url: "https://example.com", date: "2026-10-29" }],
  }],
  auCanada: { titre: "Au Canada", items: [{ texte: "Fait canadien.", certitude: "fait_confirme" }] },
};

function fails(mut, needle) {
  const data = structuredClone(base);
  mut(data);
  const errors = validateEdition(data, "test.json");
  if (!errors.some((e) => e.includes(needle))) {
    console.error("Attendu un échec contenant", needle, errors);
    process.exit(1);
  }
}

fails((d) => { d.manchette.sources = []; }, "aucune source");
fails((d) => { delete d.manchette.certitude; }, "certitude");
fails((d) => { d.manchette.texte = ["Note pour David."]; }, "David");
fails((d) => { d.manchette.texte = ["Ta voiture roule."]; }, "tutoiement");
fails((d) => { d.manchette.texte = ["Préparé par Stela."]; }, "Stela");
fails((d) => { d.manchette.titre = "reprise partielle"; }, "minuscule");
fails((d) => { d.manchette.chapo = "Titre"; }, "chapô répète");
fails((d) => { d.manchette.texte = ["; suite"]; }, "ponctuation");
fails((d) => { d.manchette.titre = "Round Rock (rappel"; }, "parenthèse");
fails((d) => { d.articles[0].titre = "Titre"; d.manchette.chapo = "Autre chapô."; }, "double");
fails((d) => { d.tsla = { prix: 391.54, dateCloture: "2026-12-21" }; }, "source TSLA");
fails((d) => { d.manchette.chapo = "Titre et la suite."; }, "commence par le titre");
fails((d) => { d.manchette.titre = "M".repeat(111); d.manchette.chapo = "Chapô distinct."; }, "110 caractères");
fails((d) => { d.manchette.texte = ["Déploiement élargi ;)"]; }, "émoticône");

const ok = validateEdition(base, "test.json");
if (ok.length) {
  console.error(ok);
  process.exit(1);
}
console.log("Tests du validateur réussis.");
