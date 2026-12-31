# Le Wattson Times

Journal statique. Chaque édition s’appelle **Musk Radar** : une veille sourcée sur Tesla, xAI, SpaceX et l’écosystème Musk, avec un regard canadien et québécois. Les nouvelles des États-Unis et d’ailleurs restent en entier. Le Canada s’ajoute par l’encadré « Au Canada » et par la pertinence canadienne déjà présente dans le Radar.

Parution prévue : mardi et vendredi, 6 h (heure de l’Est).

Le site public visé est [https://wattson-times.vercel.app](https://wattson-times.vercel.app), projet Vercel `wattson-times`. Il reste en `noindex`.

## Pages

- `/` : la une, soit l’édition la plus récente, puis le kiosque.
- `/editions/AAAA-MM-JJ` : une édition, avec les liens vers l’édition précédente et la suivante.
- `/archives` : recherche plein texte, filtres par section, niveau de certitude, Canada et États-Unis.
- `/a-propos` : méthode, niveaux de certitude, sources datées, estimations.
- `/derniere-edition.json` : dernière édition publiée, pour la tuile DT Lab. Le fichier est régénéré au build.

## Ajouter une édition

1. Créer `editions/AAAA-MM-JJ.json`.
2. Lancer `npm test` puis `npm run build`.
3. Le validateur fait échouer le build si un article n’a pas de source (nom, URL, date) ou de niveau de certitude, ou si le texte contient une mention personnelle interdite.

Le numéro, la date et le nom de fichier doivent concorder. Le numéro suit l’ordre chronologique. L’édition du 22 décembre 2026 est le n° 13, pas le n° 1. Il n’y a pas d’édition du 24 novembre 2026.

### Format

```json
{
  "numero": 13,
  "date": "2026-12-22",
  "speciale": false,
  "nom": "Musk Radar",
  "lieu": "Québec",
  "periode": "du 18 déc. (~17 h) au 22 déc. (~7 h 30), heure de Toronto (HNE)",
  "titreCourt": "FSD v15.1.3 : 8,4 % de la flotte TeslaFi",
  "tsla": {
    "symbole": "TSLA",
    "prix": 391.54,
    "devise": "USD",
    "variationPct": -0.46,
    "dateCloture": "2026-12-21",
    "source": {
      "nom": "StockQuote — historique TSLA",
      "url": "https://www.stockquote.io/stocks/TSLA/history",
      "date": "2026-12-22"
    }
  },
  "manchette": {
    "section": "À la une",
    "titre": "FSD v15.1.3 passe en déploiement élargi",
    "chapo": "Contre 0,1 % le 18 décembre.",
    "texte": ["La FSD v15.1.3 est passée en déploiement élargi."],
    "certitude": "fait_confirme",
    "regions": ["Canada", "États-Unis"],
    "sources": [
      {
        "nom": "Not a Tesla App — versions, 22 déc. 2026",
        "url": "https://www.notateslaapp.com/software-updates/",
        "date": "2026-12-22"
      }
    ]
  },
  "articles": [],
  "auCanada": {
    "titre": "Au Canada",
    "sousTitre": "Disponibilité, prix et décisions qui touchent le Canada et le Québec",
    "items": [
      { "texte": "Au Canada, 16 installations de la .8 sur 411.", "certitude": "fait_confirme" }
    ]
  }
}
```

Champs obligatoires d’un article ou de la manchette : `section`, `titre`, `chapo`, `texte`, `certitude`, `regions`, `sources`.

Niveaux de certitude : `fait_confirme`, `annonce_officielle`, `rumeur_non_confirme`, `speculation`.

Régions : `Canada`, `États-Unis`, `International`. Un article peut en porter plusieurs.

`tsla` est omis seulement si le Radar ne donne aucun cours. Quand il est présent, il porte le prix, la date de clôture et la source citée dans l’édition. L’encadré boursier n’affiche que ces champs. Une variation absente n’est pas affichée. Aucun cours n’est lu en direct. `speciale` vaut `true` pour une édition hors calendrier, comme celle du 1er décembre 2026.

Un chiffre calculé reste marqué `ESTIMATION` dans le texte.

## Procédure des routines d’édition

Les routines automatiques publient une édition ainsi :

1. Créer la branche `edition/AAAA-MM-JJ` à partir de `main`.
2. Ajouter uniquement `editions/AAAA-MM-JJ.json`.
3. Lancer `npm test` et `npm run build`. Ne pas ouvrir la pull request si le validateur échoue.
4. Pousser la branche et ouvrir une pull request vers `main`.
5. Attendre que la CI soit verte.
6. Fusionner la pull request. Vercel reconstruit alors le site.

Ne pas fusionner une édition dont le fichier contient un nom personnel, un tutoiement, ou un article sans source ni niveau de certitude.

## Commandes

```bash
npm test
npm run build
```

Le site généré est dans `dist/`.
