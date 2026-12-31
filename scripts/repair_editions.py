#!/usr/bin/env python3
"""Corrections mécaniques : espaces, casse, parenthèses, chapô distinct."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path("/workspace/editions")
SHORT = {
    "2026-10-29": "FSD v14.3.13 reste la build courante",
    "2026-10-31": "Pas de nouvelle build FSD en Amérique du Nord",
    "2026-11-01": "La build FSD v14.3.13 reste à 32,7 %",
    "2026-11-03": "Pas de nouvelle build FSD en Amérique du Nord",
    "2026-11-05": "Build 2026.38.5.12, même FSD v14.3.13",
    "2026-11-07": "Fin de production du Cybertruck à Giga Texas vers 2027",
    "2026-11-14": "Cybercab offert à l'achat personnel, sur invitation",
    "2026-11-20": "Première capture d'un vaisseau Starship",
    "2026-11-27": "TSLA signe sa meilleure semaine depuis mai 2025",
    "2026-12-01": "NVIDIA et SpaceX présentent un calcul orbital",
    "2026-12-04": "Aucun accord de fusion Tesla-SpaceX à l'assemblée",
    "2026-12-18": "FSD v15.1 arrive sur Model 3 HW4 et au Canada",
    "2026-12-22": "FSD v15.1.3 : 8,4 % de la flotte TeslaFi",
}


def clean(text: str) -> str:
    text = (text or "").replace("\u00a0", " ")
    text = re.sub(r"\(\s+", "(", text)
    text = re.sub(r"\s+\)", ")", text)
    text = re.sub(r"\s+,", ",", text)
    text = re.sub(r"[ \t]+", " ", text).strip()
    return text


def close_title(title: str) -> str:
    missing = title.count("(") - title.count(")")
    if missing > 0:
        title = title.rstrip(" ,;:") + (")" * missing)
    return title


def first_sentence(text: str) -> str:
    text = clean(text)
    m = re.search(r"(.+?[.!?])(?:\s|$)", text)
    return m.group(1).strip() if m else text


def fix(article: dict) -> dict:
    title = close_title(clean(article.get("titre", "")).lstrip(";, "))
    chapo = clean(article.get("chapo", "")).lstrip(";, ")
    body = clean(" ".join(article.get("texte") or [])).lstrip(";, ")
    if title and title[0].islower():
        title = title[0].upper() + title[1:]
    if title.startswith(("+", ">", "@")):
        # Le titre a été coupé sur une source. On reprend le chapô s'il est plus clair.
        if chapo and chapo[0].isupper():
            title = chapo.rstrip(".")
    # Chapô distinct du titre.
    if chapo.rstrip(".").lower() == title.rstrip(".").lower():
        candidate = first_sentence(body)
        if candidate and candidate.rstrip(".").lower() != title.rstrip(".").lower():
            chapo = candidate
        elif body and body.rstrip(".").lower() != title.rstrip(".").lower():
            chapo = body if len(body) < 220 else body[:217].rsplit(" ", 1)[0] + "."
    if chapo and chapo[0].islower():
        chapo = chapo[0].upper() + chapo[1:]
    # Le texte ne doit pas commencer par une ponctuation ni répéter seulement le chapô
    # quand une suite existe.
    if body.lower().startswith(chapo.lower()) and len(body) > len(chapo) + 8:
        rest = clean(body[len(chapo):].lstrip(" ."))
        if rest:
            body = rest[0].upper() + rest[1:] if rest[0].islower() else rest
    if body and body[0] in ";,":
        body = body.lstrip(";, ")
    if body and body[0].islower():
        body = body[0].upper() + body[1:]
    article["titre"] = title
    article["chapo"] = chapo
    article["texte"] = [body or chapo]
    seen = set()
    sources = []
    for src in article.get("sources") or []:
        if src.get("url") in seen:
            continue
        seen.add(src.get("url"))
        sources.append(src)
    article["sources"] = sources
    return article


def main() -> None:
    for path in sorted(ROOT.glob("*.json")):
        data = json.loads(path.read_text())
        data["titreCourt"] = SHORT[data["date"]]
        data["manchette"] = fix(data["manchette"])
        data["articles"] = [fix(a) for a in data["articles"]]
        for item in data["auCanada"]["items"]:
            item["texte"] = clean(item["texte"])
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        print(data["date"])


if __name__ == "__main__":
    main()
