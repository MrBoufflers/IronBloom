"""Assemble le jeu en une seule page HTML autonome : dist/iron-bloom.html (ou site/index.html avec --site, pour Netlify)."""
import html, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
lire = lambda p: (ROOT / p).read_text(encoding="utf-8")

def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<i>\1</i>", t)
    return t

def markdown(md):
    """Convertisseur Markdown minimal (titres, tableaux, listes, blocs de code, séparateurs) pour le livret."""
    out, lignes, i = [], md.splitlines(), 0
    while i < len(lignes):
        l = lignes[i]
        if l.startswith("```"):
            j = i + 1
            while j < len(lignes) and not lignes[j].startswith("```"): j += 1
            out.append("<pre>" + html.escape("\n".join(lignes[i + 1:j]), quote=False) + "</pre>"); i = j + 1; continue
        m = re.match(r"^(#{1,4}) (.*)", l)
        if m:
            n = len(m.group(1)); out.append(f"<h{n}>{inline(m.group(2))}</h{n}>"); i += 1; continue
        if l.strip() == "---": out.append("<hr>"); i += 1; continue
        if l.startswith("|"):
            rows = []
            while i < len(lignes) and lignes[i].startswith("|"):
                rows.append([c.strip() for c in lignes[i].strip().strip("|").split("|")]); i += 1
            tete, corps = rows[0], [r for r in rows[1:] if not all(re.fullmatch(r":?-+:?", c) for c in r)]
            out.append("<table><thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in tete) + "</tr></thead><tbody>"
                       + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in corps) + "</tbody></table>")
            continue
        if re.match(r"^\s*(- |\d+\. )", l):
            ordonnee = bool(re.match(r"^\s*\d+\. ", l)); items = []
            while i < len(lignes) and re.match(r"^\s*(- |\d+\. )", lignes[i]):
                items.append(re.sub(r"^\s*(- |\d+\. )", "", lignes[i])); i += 1
            tag = "ol" if ordonnee else "ul"
            out.append(f"<{tag}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>"); continue
        if not l.strip(): i += 1; continue
        par = []
        while i < len(lignes) and lignes[i].strip() and not re.match(r"^(#|\||```|---$|\s*(- |\d+\. ))", lignes[i]):
            par.append(lignes[i]); i += 1
        out.append("<p>" + inline(" ".join(par)) + "</p>")
    return "\n".join(out)

# docs/versions.md : « ## X.Y.Z (date) » puis des puces → bouton « Nouveautés »
versions = []
for blk in re.split(r"^## ", lire("docs/versions.md"), flags=re.M)[1:]:
    tete, *reste = blk.strip().splitlines()
    versions.append({"v": tete.split(" ")[0], "items": [l[2:].strip() for l in reste if l.startswith("- ")]})
livret = markdown(lire("docs/sources/livret-v1.1.md"))

page = f"""<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Iron Bloom</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@400;700&family=Federo&display=swap" rel="stylesheet">
<style>{lire("src/style.css")}</style></head>
<body><div id="app"></div>
<script>const VERSIONS = {json.dumps(versions, ensure_ascii=False)};
const LIVRET = {json.dumps(livret, ensure_ascii=False)};</script>
<script>{lire("src/engine.js")}</script>
<script>{lire("src/ia.js")}</script>
<script>{lire("src/ui.js")}</script>
</body></html>
"""
site = "--site" in sys.argv
out = ROOT / ("site/index.html" if site else "dist/iron-bloom.html")
out.parent.mkdir(exist_ok=True)
out.write_text(page, encoding="utf-8")
print(out.relative_to(ROOT), len(page) // 1024, "Ko")
