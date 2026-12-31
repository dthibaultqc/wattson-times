#!/usr/bin/env python3
"""Convertit les Radars Musk (txt + liens extraits des PDF) en editions/*.json.

Les PDF d'origine restent hors du dépôt. Le JSON publié est expurgé des
mentions personnelles et conserve toutes les nouvelles, y compris
canadiennes, américaines et internationales.
"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

SRC = Path("/tmp/musk-radar/musk-radar-pdfs")
LINKS = Path("/tmp/radar-links/links.json")
OUT = Path("/workspace/editions")

DATES = [
    "2026-10-29", "2026-10-31", "2026-11-01", "2026-11-03", "2026-11-05",
    "2026-11-07", "2026-11-14", "2026-11-20", "2026-11-27", "2026-12-01",
    "2026-12-04", "2026-12-18", "2026-12-22",
]

MONTHS = {
    "janv": 1, "janvier": 1, "fevr": 2, "févr": 2, "février": 2, "fevrier": 2,
    "mars": 3, "avr": 4, "avril": 4, "mai": 5, "juin": 6, "juil": 7, "juillet": 7,
    "aout": 8, "août": 8, "sept": 9, "septembre": 9, "oct": 10, "octobre": 10,
    "nov": 11, "novembre": 11, "dec": 12, "déc": 12, "décembre": 12, "decembre": 12,
}

CANADA_RE = re.compile(
    r"Canada|canadien|canadienne|Québec|Quebec|québécois|Transports Canada|"
    r"\$\s*CA|CA/mois|\bCAD\b|Hydro-Québec|Gaspésie|Gatineau|Brossard|"
    r"Mississauga|Surrey|Keremeos|Nipawin|Deschambault|Saint-Léonard|"
    r"Repentigny|Terrebonne|Wandering River|Sainte-Anne-des-Monts|Norwood|"
    r"Montréal|Circuit électrique|Outaouais|C\.-B\.|Saskatchewan|Alberta|"
    r"Carney|Telesat|Ontario",
    re.I,
)
US_RE = re.compile(
    r"É\.-U\.|Etats-Unis|États-Unis|américain|américaine|Texas|Austin|Houston|"
    r"Dallas|Californie|Floride|Miami|NHTSA|\bFAA\b|Round Rock|Fort Worth|"
    r"San Antonio|Vandenberg|Starbase|Memphis|Arizona|Nasdaq|\bSEC\b|Waymo|"
    r"\bDMV\b|Giga Texas|É\.-U",
    re.I,
)
WORLD_RE = re.compile(
    r"Europe|\bUE\b|Chine|Suisse|Australie|Corée|Japon|Royaume-Uni|Afrique|"
    r"Allemagne|France|Pays-Bas|Finlande|Italie|Espagne|Norvège|Océanie|"
    r"International|mondial",
    re.I,
)


def fold(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", s).strip().lower()


def squash(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").replace("\u00a0", " ")).strip()


def parse_fr_date(token: str, year: int = 2026) -> str:
    token = squash(token).lower().replace("1er", "1")
    m = re.search(r"(\d{1,2})\s*([a-zéû]+)", token)
    if not m:
        return ""
    day = int(m.group(1))
    mon = m.group(2).rstrip(".")
    month = None
    for key, val in MONTHS.items():
        if mon.startswith(fold(key)) or fold(key).startswith(mon):
            month = val
            break
    if not month or not (1 <= day <= 31):
        return ""
    return f"{year:04d}-{month:02d}-{day:02d}"


def normalize_radar(raw: str) -> str:
    raw = raw.replace("\f", "\n").replace("\u00a0", " ")
    lines = []
    for line in raw.splitlines():
        if re.match(r"^\s*Radar Musk\b", line):
            continue
        if re.match(r"^\s*Page \d+ de \d+\s*$", line):
            continue
        lines.append(line.rstrip())
    text = "\n".join(lines)
    # Recolle les césures de fin de ligne : « Self- » + « Driving ».
    text = re.sub(r"(\w)-\n\s*(\w)", r"\1\2", text)
    return text


def section_label(title: str) -> str:
    t = fold(title)
    rules = [
        ("essentiel", "À la une"),
        ("fsd", "Tesla et FSD"),
        ("logiciel", "Tesla et FSD"),
        ("approbation", "Réglementation"),
        ("reglementation", "Réglementation"),
        ("europe", "Réglementation"),
        ("robotaxi", "Robotaxi et Cybercab"),
        ("cybercab", "Robotaxi et Cybercab"),
        ("vehicule", "Véhicules et production"),
        ("production", "Véhicules et production"),
        ("recharge", "Recharge et énergie"),
        ("energie", "Recharge et énergie"),
        ("bourse", "Bourse et entreprise"),
        ("tsla", "Bourse et entreprise"),
        ("fusion", "Bourse et entreprise"),
        ("assemblee", "Bourse et entreprise"),
        ("gouvernance", "Bourse et entreprise"),
        ("optimus", "Optimus et robotique"),
        ("terafab", "Optimus et robotique"),
        ("robotique", "Optimus et robotique"),
        ("xai", "xAI et Grok"),
        ("grok", "xAI et Grok"),
        ("spacex", "SpaceX et Starlink"),
        ("starlink", "SpaceX et Starlink"),
        ("starship", "SpaceX et Starlink"),
        ("neuralink", "Neuralink"),
        ("boring", "The Boring Company"),
        ("canada", "Canada"),
    ]
    for key, label in rules:
        if key in t:
            return label
    return squash(title) or "Autres"


def is_section_header(line: str) -> bool:
    s = line.strip()
    if not s or s.startswith("•") or s.startswith("◦"):
        return False
    if re.match(r"^\d+\.\s+\S", s):
        return True
    if re.match(r"^L['’]essentiel\b", s, re.I):
        return True
    if re.match(r"^Ce qui te concerne", s, re.I):
        return True
    if re.match(r"^Tableau des versions", s, re.I):
        return True
    return False


def split_sections(text: str) -> tuple[str, list[tuple[str, str]], str]:
    lines = text.splitlines()
    preamble = []
    sections = []
    canada = []
    mode = "pre"
    current = None
    buf = []
    for line in lines:
        if re.match(r"^\s*Ce qui te concerne", line, re.I):
            if current is not None:
                sections.append((current, "\n".join(buf)))
            mode = "canada"
            current = None
            buf = []
            continue
        if mode == "canada":
            canada.append(line)
            continue
        if is_section_header(line) and mode != "canada":
            if current is not None:
                sections.append((current, "\n".join(buf)))
            elif buf:
                preamble.extend(buf)
            current = re.sub(r"^\s*\d+\.\s+", "", line).strip()
            buf = []
            mode = "sec"
            continue
        if mode == "pre":
            preamble.append(line)
        else:
            buf.append(line)
    if current is not None:
        sections.append((current, "\n".join(buf)))
    return "\n".join(preamble), sections, "\n".join(canada)


def split_items(block: str) -> list[str]:
    items = []
    current = []
    for line in block.splitlines():
        if re.match(r"^\s*•\s+", line):
            if current:
                items.append(squash(" ".join(current)))
            current = [re.sub(r"^\s*•\s+", "", line)]
        elif re.match(r"^\s*◦\s+", line):
            current.append(re.sub(r"^\s*◦\s+", "", line))
        elif current:
            if line.strip():
                current.append(line.strip())
        elif line.strip() and not line.strip().startswith("Build"):
            # Paragraphe hors puce, assez long pour être une nouvelle.
            if len(line.strip()) > 50:
                items.append(squash(line))
    if current:
        items.append(squash(" ".join(current)))
    return [it for it in items if len(it) > 40]


CERT_RULES = [
    (re.compile(r"^Fait confirmé(?:\s*\([^)]*\))?", re.I), "fait_confirme"),
    (re.compile(r"^Annonce officielle\s*/\s*fait confirmé", re.I), "annonce_officielle"),
    (re.compile(r"^Annonce officielle\s*\+\s*Rumeur[^—–]*", re.I), "rumeur_non_confirme"),
    (re.compile(r"^Annonce officielle(?:\s*\([^)]*\))?", re.I), "annonce_officielle"),
    (re.compile(r"^Rumeur\s*/\s*(?:source\s+)?non confirmée(?:\s*\([^)]*\))?", re.I), "rumeur_non_confirme"),
    (re.compile(r"^Spéculation(?:\s*\([^)]*\))?", re.I), "speculation"),
]


def detect_cert(item: str) -> tuple[str, str, bool]:
    s = item.strip()
    for rx, key in CERT_RULES:
        m = rx.match(s)
        if m:
            rest = s[m.end():].lstrip(" —–-:").strip()
            return key, rest, False
    if re.match(r"^Contexte\b", s, re.I):
        return "annonce_officielle", s, True
    if re.match(r"^Correction\b", s, re.I):
        return "fait_confirme", s, True
    return "", s, True


def infer_cert(text: str, known: list[tuple[str, str]]) -> str:
    ft = fold(text)
    best = ""
    best_score = 0
    for cert, blob in known:
        fb = fold(blob)
        # score = shared significant tokens
        ta = set(re.findall(r"[a-z0-9]{4,}", ft))
        tb = set(re.findall(r"[a-z0-9]{4,}", fb))
        if not ta or not tb:
            continue
        score = len(ta & tb)
        if score > best_score:
            best_score = score
            best = cert
    if best_score >= 3 and best:
        return best
    # Prudence : sans étiquette d'origine et sans rapprochement sûr.
    if re.search(r"\b(dit|annonce|écrit|selon musk|elon)\b", text, re.I):
        return "annonce_officielle"
    return "rumeur_non_confirme"


def title_and_body(text: str) -> tuple[str, str]:
    text = squash(text)
    m = re.match(r"^(.{8,150}?)\s*[:：]\s+(.+)$", text)
    if m and "http" not in m.group(1):
        return squash(m.group(1)).rstrip(" ."), squash(m.group(2))
    m = re.match(r"^(.{8,150}?)\s+[—–]\s+(.+)$", text)
    if m:
        return squash(m.group(1)).rstrip(" ."), squash(m.group(2))
    parts = re.split(r"(?<=[\.\!\?])\s+", text, maxsplit=1)
    title = parts[0].strip()
    if len(title) > 150:
        title = title[:147].rsplit(" ", 1)[0] + "…"
    body = parts[1].strip() if len(parts) > 1 else text
    return title.rstrip("."), body


def regions_for(text: str) -> list[str]:
    found = []
    if CANADA_RE.search(text):
        found.append("Canada")
    if US_RE.search(text):
        found.append("États-Unis")
    if WORLD_RE.search(text) or not found:
        found.append("International")
    # Déduplique en gardant l'ordre Canada, États-Unis, International.
    order = ["Canada", "États-Unis", "International"]
    return [r for r in order if r in found]


def date_from_label(label: str) -> str:
    m = re.search(
        r"(\d{1,2})\s*(janv|févr|fevr|mars|avr|mai|juin|juil|août|aout|sept|oct|nov|déc|dec)\.?",
        label,
        re.I,
    )
    if not m:
        return ""
    return parse_fr_date(m.group(0))


def usable_links(links: list[dict]) -> list[dict]:
    out = []
    for link in links:
        label = squash(link.get("label", "")).strip(" ·•")
        if len(label) < 8:
            continue
        if fold(label) in {"nov.", "dec.", "déc.", "oct."}:
            continue
        out.append({"label": label, "url": link["url"]})
    # Les libellés longs d'abord, pour éviter qu'un fragment vole le lien.
    out.sort(key=lambda x: len(x["label"]), reverse=True)
    return out


def sources_for(item: str, links: list[dict], used: set[str]) -> list[dict]:
    hay = fold(item)
    found = []
    for link in links:
        key = link["url"] + "|" + fold(link["label"])
        label_f = fold(link["label"])
        if len(label_f) < 8:
            continue
        if label_f in hay:
            if key in used:
                # Même source déjà prise par un autre article : on la recopie
                # quand même, une source peut étayer deux nouvelles.
                pass
            used.add(key)
            found.append({
                "nom": link["label"],
                "url": link["url"],
                "date": date_from_label(link["label"]),
            })
    # Ordre d'apparition dans le texte.
    found.sort(key=lambda s: hay.find(fold(s["nom"])))
    # Déduplique URL+nom
    uniq = []
    seen = set()
    for s in found:
        k = (s["url"], fold(s["nom"]))
        if k in seen:
            continue
        seen.add(k)
        uniq.append(s)
    return uniq


TUTOYER = re.compile(
    r"(?<![\w’'])(?:ton|ta|tes|toi|te|t['’])(?![\w])",
    re.I,
)


def has_tutoiement(text: str) -> bool:
    return bool(TUTOYER.search(text or ""))


def rewrite_public(text: str) -> str:
    """Reformule les adresses personnelles en faits publics, sans rien ajouter."""
    if not text:
        return ""
    rules = [
        (r"Ta Model 3 Highland LR 2024 \(HW4\) roule déjà sous",
         "Au Canada, des Model 3 ont reçu"),
        (r"Ta Model 3 Highland LR 2024 \(HW4\) est maintenant directement dans la vague de FSD v15",
         "Au Canada, la vague FSD v15 vise aussi les Model 3 HW4"),
        (r"Ta Model 3 Highland LR 2024 HW4 peut recevoir",
         "Au Canada, des Model 3 Highland LR 2024 HW4 peuvent recevoir"),
        (r"Ta Model 3 Highland \(HW4\) devrait recevoir",
         "En Amérique du Nord, une Model 3 Highland HW4 peut recevoir"),
        (r"Ta Model 3 Highland \(HW4\) n['’]a rien de nouveau",
         "Pour les Model 3 Highland HW4, rien de nouveau"),
        (r"Ta Model 3 HW4 devrait recevoir",
         "Au Canada, une Model 3 HW4 peut recevoir"),
        (r"Ta Model 3 Highland HW4\s*:",
         "Model 3 Highland HW4 :"),
        (r"Ta Model 3 déjà achetée n['’]est pas concernée",
         "Une Model 3 déjà achetée n'est pas concernée par ce rabais"),
        (r"ta Model 3 déjà achetée",
         "une Model 3 déjà achetée"),
        (r"Ta Highland a aussi droit à",
         "Les Model 3 et Model Y rafraîchis ont droit à"),
        (r"Ta Highland 2024 a cette caméra",
         "La Model 3 Highland 2024 a cette caméra"),
        (r"ta Highland HW4 n['’]est pas « déclassée »",
         "une Model 3 Highland HW4 n'est pas « déclassée »"),
        (r"Ta voiture est en",
         "Des véhicules suivis sont en"),
        (r"ta voiture", "le véhicule"),
        (r"Ta Model 3 2024 n['’]est pas touchée",
         "Une Model 3 de 2024 n'est pas touchée"),
        (r"ton abonnement FSD(?: au Canada| Canada)?",
         "l'abonnement FSD au Canada"),
        (r"Ton abonnement FSD(?: au Canada| Canada)?",
         "L'abonnement FSD au Canada"),
        (r"ton abonnement", "l'abonnement"),
        (r"Ton abonnement", "L'abonnement"),
        (r"ton Starlink Mini(?: en Roam)?", "le Starlink Mini au Canada"),
        (r"Ton Starlink Mini(?: en Roam)?", "Le Starlink Mini au Canada"),
        (r"ton forfait Roam", "le forfait Roam au Canada"),
        (r"ta facture Roam", "la facture Roam"),
        (r"ton FSD", "le FSD au Canada"),
        (r"Pour ton réabonnement de mai 2027",
         "Pour un réabonnement"),
        (r"pour ton retour au FSD en mai 2027",
         "pour un retour au FSD"),
        (r"Comme ton abonnement a pris fin début novembre 2026, tu ne serais admissible qu['’]à partir de novembre 2027 environ, donc après mai\.",
         "Le parrainage exige de n'avoir eu ni abonnement ni essai FSD dans les 12 mois précédents."),
        (r"Tu es abonné à 99 \$ CA/mois : rien à faire, l['’]Early Access Program n['’]a toujours pas d['’]ouverture annoncée pour le Canada\.",
         "Le tarif reste 99 $ CA/mois. L'Early Access Program n'a toujours pas d'ouverture annoncée pour le Canada."),
        (r"rien pour ton abonnement au Canada",
         "rien pour l'abonnement FSD au Canada"),
        (r"le chantier le plus proche de Terrebonne",
         "un chantier au Québec"),
        (r"à environ 25 minutes de Terrebonne",
         "dans l'est de Montréal"),
        (r"Saint-Léonard reste le site le plus proche de Terrebonne une fois ouvert",
         "Saint-Léonard est un chantier de l'est de Montréal"),
        (r"Dans ta ville, un Superchargeur",
         "Au Québec, un Superchargeur"),
        (r"tu charges surtout à la maison, mais c['’]est le premier vrai V4 annoncé au Québec",
         "c'est le premier vrai V4 annoncé au Québec"),
        (r"ce qui ne t['’]affecte que si tu recharges en ville",
         "ce qui touche les recharges sur bornes municipales"),
        (r"La 2026\.44\.1 de ta voiture",
         "La 2026.44.1"),
        (r"\(ta version\)", ""),
        (r"2026\.44\.1 \(ta version\)", "2026.44.1"),
        (r"depuis l['’]auto ou l['’]appli", "depuis l'auto ou l'appli"),
        (r"Si tu remarques que FSD",
         "Si des conducteurs remarquent que FSD"),
        (r"Si tu utilises l['’]API Grok dans tes projets de géomatique, le filigrane arrive le 7 nov\., sans changement de code requis\.",
         "Le filigrane de l'API Grok arrive le 7 nov., sans changement de code requis."),
        (r"Si tu utilises Grok Bot, ",
         "Pour Grok Bot, "),
        (r"si tu ne l['’]as pas encore, ça peut prendre quelques jours",
         "le rythme a ralenti, donc la réception peut prendre quelques jours"),
        (r"si ce n['’]est pas déjà fait",
         "si ce n'est pas déjà fait"),
        (r"si tu es sur ce palier",
         "pour ce palier"),
        (r"planifie encore avec Circuit électrique",
         "il faut encore compter sur le Circuit électrique"),
        (r"Assure-toi que ton réglage logiciel reste sur « Avancé » et que l['’]auto se connecte au Wi-Fi : tu pourrais recevoir",
         "Un véhicule dont le réglage logiciel est sur « Avancé » et qui se connecte au Wi-Fi pourrait recevoir"),
        (r"rien à changer de ton côté",
         "aucun changement annoncé au Canada"),
        (r"t['’]aidera avant les recharges rapides",
         "aide avant les recharges rapides"),
        (r"Si elle t['’]est proposée, le préconditionnement manuel",
         "Le préconditionnement manuel"),
        (r"le mois d['’]essai par parrainage ne t['’]est ouvert, selon les règles actuelles, qu['’]environ 12 mois après la fin de ton abonnement \(vers novembre 2027\)",
         "le mois d'essai par parrainage n'est ouvert, selon les règles actuelles, qu'environ 12 mois après la fin d'un abonnement"),
        (r"Pour ton Starlink Mini au Canada",
         "Pour le Starlink Mini au Canada"),
        (r"David Faber, ", ""),
        (r"David Faber", "CNBC"),
        (r"Préparé par [^·\n]+", ""),
        (r"pour David Thibault", ""),
        (r"David Thibault", ""),
    ]
    out = text
    for pat, rep in rules:
        out = re.sub(pat, rep, out)
    out = squash(out)
    return out


def drop_if_personal(text: str) -> str:
    text = rewrite_public(text)
    if re.search(r"David|Thibault|Stela", text):
        return ""
    if has_tutoiement(text):
        # Dernier essai : retirer les phrases encore au tutoiement.
        kept = []
        for sent in re.split(r"(?<=[\.\!\?])\s+", text):
            sent = rewrite_public(sent)
            if sent and not has_tutoiement(sent) and not re.search(r"David|Thibault|Stela", sent):
                kept.append(sent)
        text = squash(" ".join(kept))
    return text


def regions_and_clean_article(section: str, item: str, links: list[dict], used: set[str], known: list[tuple[str, str]]) -> dict | None:
    cert, rest, inferred = detect_cert(item)
    if not cert:
        cert = infer_cert(item, known)
        inferred = True
    title, body = title_and_body(rest)
    title = drop_if_personal(title)
    body = drop_if_personal(body)
    if not title or not body:
        return None
    sources = sources_for(item, links, used)
    if not sources:
        return None
    chapo = body.split(". ")[0].strip()
    if len(chapo) > 240:
        chapo = chapo[:237].rsplit(" ", 1)[0] + "…"
    if chapo and chapo[-1] not in ".!?…":
        chapo += "."
    blob = f"{title} {chapo} {body}"
    return {
        "section": section,
        "titre": title,
        "chapo": chapo,
        "texte": [body],
        "certitude": cert,
        "certitudeDeduite": inferred,
        "regions": regions_for(blob),
        "sources": sources,
    }


def extract_tsla(text: str) -> dict | None:
    # Isole le passage boursier pour ne pas prendre un cours SPCX.
    window = text
    m = re.search(r"(Bourse TSLA|TSLA\s*:).{0,900}", text, re.S | re.I)
    if m:
        window = m.group(0)
    price = None
    var = None
    close = ""
    patterns = [
        r"clôtur[ée]e?\s+(?:à\s+)?(\d{3},\d{2})\s*\$\s*US(?:\s*\(([+−\-]\d+(?:,\d+)?)\s*%\))?",
        r"fermeture[^\d]{0,30}(\d{3},\d{2})\s*\$\s*US(?:\s*\(([+−\-]\d+(?:,\d+)?)\s*%\))?",
        r"TSLA[^\d]{0,40}(\d{3},\d{2})\s*\$\s*US",
        r"clôturant à\s+(\d{3},\d{2})\s*\$\s*US(?:\s*\(([+−\-]\d+(?:,\d+)?)\s*%\))?",
    ]
    for pat in patterns:
        found = list(re.finditer(pat, window, re.I))
        if found:
            hit = found[-1]
            price = float(hit.group(1).replace(",", "."))
            if hit.lastindex and hit.lastindex >= 2 and hit.group(2):
                var = float(hit.group(2).replace("−", "-").replace(",", "."))
            break
    if price is None:
        return None
    if var is None:
        vm = re.search(r"([+−\-]\d+,\d+)\s*%\s*sur la séance", window)
        if vm:
            var = float(vm.group(1).replace("−", "-").replace(",", "."))
    dm = re.search(
        r"(?:clôture|fermeture|clôturé|Fermeture)[^\d]{0,40}(\d{1,2}\s*(?:oct|nov|déc)\.?)",
        window,
        re.I,
    )
    if dm:
        close = parse_fr_date(dm.group(1))
    return {
        "symbole": "TSLA",
        "prix": price,
        "devise": "USD",
        "variationPct": var,
        "dateCloture": close,
    }


def period_label(preamble: str, raw: str) -> str:
    for src in (preamble, raw):
        m = re.search(r"Fenêtre couverte\s*:\s*(.+)", src)
        if m:
            return squash(m.group(1))
        m = re.search(r"couverture\s*:\s*([^·\n]+)", src)
        if m:
            return squash(m.group(1))
    return ""


def canada_items(canada_raw: str, articles: list[dict]) -> list[dict]:
    text = squash(canada_raw)
    text = re.sub(r"Radar Musk.*", "", text)
    items = []
    for sent in re.split(r"(?<=[\.\!\?])\s+", text):
        sent = drop_if_personal(sent)
        if len(sent) < 30:
            continue
        if not (CANADA_RE.search(sent) or re.search(r"FSD|Supercharge|Starlink|Transports Canada|99 \$", sent)):
            continue
        cert = "fait_confirme"
        if re.search(r"rumeur|non confirmé", sent, re.I):
            cert = "rumeur_non_confirme"
        items.append({"texte": sent, "certitude": cert})
    if len(items) < 2:
        for art in articles:
            if "Canada" not in art.get("regions", []):
                continue
            items.append({"texte": art["chapo"], "certitude": art["certitude"]})
            if len(items) >= 5:
                break
    uniq = []
    seen = set()
    for it in items:
        k = fold(it["texte"])[:90]
        if k in seen:
            continue
        seen.add(k)
        uniq.append(it)
    return uniq[:8]


def versions_table(text: str) -> dict | None:
    if "2026.44.25" not in text:
        return None
    rows = []
    for m in re.finditer(
        r"(2026\.\d+\.\d+(?:\.\d+)?)\s+(v?[\d\.]+|Sans v15(?: \(Fêtes\))?|N/D|v14\.3\.13 / Lite(?: \(Fêtes\))?)\s+(\d{1,2}(?:–\d{1,2})?\s*déc\.?)\s+(\d+(?:,\d+)?\s*%)",
        text,
    ):
        rows.append({
            "build": m.group(1),
            "fsd": squash(m.group(2)),
            "sortie": squash(m.group(3)),
            "teslafi": squash(m.group(4)).replace(" ", ""),
        })
    if len(rows) < 3:
        return None
    return {"titre": "Versions logicielles", "lignes": rows}


def build_edition(numero: int, date: str, raw_links: list[dict]) -> dict:
    raw = (SRC / f"radar-musk-{date}.txt").read_text()
    text = normalize_radar(raw)
    preamble, sections, canada_raw = split_sections(text)
    links = usable_links(raw_links)
    used: set[str] = set()

    detailed = []
    essentiel_raw = []
    known = []
    for title, block in sections:
        label = section_label(title)
        items = split_items(block)
        if fold(title).startswith("l'essentiel") or fold(title).startswith("tableau"):
            if fold(title).startswith("l'essentiel"):
                essentiel_raw.extend(items)
            continue
        for item in items:
            cert, _, inferred = detect_cert(item)
            if cert and not inferred:
                known.append((cert, item))
            art = regions_and_clean_article(label, item, links, used, known)
            if art:
                detailed.append(art)

    # Manchette : premier point de L'essentiel, sinon premier article détaillé.
    manchette = None
    if essentiel_raw:
        lead = essentiel_raw[0]
        cert, rest, inferred = detect_cert(lead)
        if not cert:
            cert = infer_cert(lead, known)
            inferred = True
        title, body = title_and_body(rest if cert else lead)
        # Si le découpage a mangé le titre, reprendre le point entier nettoyé.
        if len(title) < 12:
            title, body = title_and_body(drop_if_personal(lead))
        title = drop_if_personal(title)
        body = drop_if_personal(body) or drop_if_personal(lead)
        sources = sources_for(lead, links, used)
        if not sources and detailed:
            sources = detailed[0]["sources"]
        if title and body and sources:
            chapo = body if len(body) < 240 else body[:237].rsplit(" ", 1)[0] + "…"
            manchette = {
                "section": "À la une",
                "titre": title,
                "chapo": chapo,
                "texte": [body],
                "certitude": cert,
                "certitudeDeduite": inferred,
                "regions": regions_for(title + " " + body),
                "sources": sources,
            }
    if manchette is None:
        if not detailed:
            raise SystemExit(f"Rien à publier pour {date}")
        manchette = detailed[0]
        detailed = detailed[1:]

    box_items = canada_items(canada_raw, [manchette, *detailed])
    special = "speciale" in fold(raw) or "édition spéciale" in raw.lower()
    edition = {
        "numero": numero,
        "date": date,
        "speciale": special,
        "nom": "Musk Radar",
        "lieu": "Québec",
        "periode": period_label(preamble, raw),
        "tsla": extract_tsla(text),
        "manchette": manchette,
        "articles": detailed,
        "auCanada": {
            "titre": "Au Canada",
            "sousTitre": "Disponibilité, prix et décisions qui touchent le Canada et le Québec",
            "items": box_items,
        },
    }
    table = versions_table(text)
    if table:
        edition["versions"] = table
    return edition


def main() -> None:
    links = json.loads(LINKS.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    for i, date in enumerate(DATES, start=1):
        edition = build_edition(i, date, links.get(f"radar-musk-{date}.pdf", []))
        (OUT / f"{date}.json").write_text(json.dumps(edition, ensure_ascii=False, indent=2) + "\n")
        print(
            f"{date} n°{i} arts={len(edition['articles'])} "
            f"canada={len(edition['auCanada']['items'])} "
            f"tsla={None if not edition['tsla'] else edition['tsla']['prix']} "
            f"lead={edition['manchette']['titre'][:70]}"
        )


if __name__ == "__main__":
    main()
