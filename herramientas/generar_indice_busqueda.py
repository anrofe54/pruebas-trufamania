#!/usr/bin/env python3
"""Genera el índice estático de Trufamania a partir del contenido HTML."""

import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
HEADINGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
BLOCKS = HEADINGS | {"main", "br", "p", "div", "li", "tr", "td", "hr", "blockquote", "table"}
CONTENT_IDS = {"central", "entero", "contenido"}
SKIP_IDS = {"columnaI", "columnaD", "idiomas", "menu", "pie", "busqueda-interna"}
SKIP_TAGS = {"header", "nav", "footer"}
CONTAINERS = {"main", "div"} | SKIP_TAGS


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.language = ""
        self.species = False
        self.noindex = False
        self.depth = 0
        self.content_depth = 0
        self.skip_depth = 0
        self.raw_tag = None
        self.sections = []
        self.start_section(None)
        self.heading = None
        self.heading_text = []
        self.italic = False

    def start_section(self, anchor):
        self.section = {"anchor": anchor, "title": "", "name": "", "title_parts": [], "parts": [], "captions": [], "accessions": set()}
        self.sections.append(self.section)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "html":
            self.language = attrs.get("lang", "").lower().split("-")[0]
        if tag == "body":
            self.species = "pagina-ficha-especie" in attrs.get("class", "").split()
        if tag == "meta" and (attrs.get("name") or "").lower() == "robots":
            self.noindex |= "noindex" in re.split(r"[,\s]+", (attrs.get("content") or "").lower())
        if tag in CONTAINERS:
            self.depth += 1
            if (tag == "main" or attrs.get("id") in CONTENT_IDS) and not self.content_depth:
                self.content_depth = self.depth
            if tag in SKIP_TAGS or attrs.get("id") in SKIP_IDS:
                self.skip_depth = self.skip_depth or self.depth
        if not self.content_depth or self.skip_depth:
            return
        if tag in {"script", "style"}:
            self.raw_tag = tag
        if tag in HEADINGS:
            if attrs.get("id"):
                self.start_section(attrs["id"])
            self.heading = tag
            self.heading_text = []
        if tag in {"em", "i"}:
            self.italic = True
        if tag in BLOCKS:
            self.section["parts"].append("\n")
        # Las galerías también publican descripciones como títulos de Shadowbox.
        if tag == "img" and attrs.get("alt"):
            self.section["captions"].append(attrs["alt"])
        if tag == "a":
            if "shadowbox" in (attrs.get("rel") or "").lower() and attrs.get("title"):
                self.section["captions"].append(attrs["title"])
            target = urlsplit(attrs.get("href") or "")
            if target.hostname == "www.ncbi.nlm.nih.gov" and target.path.startswith("/nuccore/"):
                self.section["accessions"].add(target.path.rstrip("/").rsplit("/", 1)[-1])

    def handle_endtag(self, tag):
        if tag == self.raw_tag:
            self.raw_tag = None
        if self.content_depth and not self.skip_depth:
            if tag in BLOCKS:
                self.section["parts"].append("\n")
            if tag == self.heading:
                if not self.section["title"]:
                    title = clean("".join(text for text, _ in self.heading_text))
                    self.section["title"] = title
                    if self.species:
                        self.section["title_parts"] = self.heading_text
                        name_parts = []
                        for text, italic in self.heading_text:
                            if italic:
                                name_parts.append(text)
                            elif name_parts:
                                rank = re.search(r"\b(var\.|forma|sp\. aff\.)\s*$", text)
                                if rank:
                                    name_parts.append(rank[1])
                        self.section["name"] = clean(" ".join(name_parts))
                self.heading = None
            if tag in {"em", "i"}:
                self.italic = False
        if tag in CONTAINERS:
            if self.depth == self.content_depth:
                self.content_depth = 0
            if self.depth == self.skip_depth:
                self.skip_depth = 0
            self.depth -= 1

    def handle_data(self, data):
        if self.content_depth and not self.skip_depth and not self.raw_tag:
            self.section["parts"].append(data.replace("\n", " "))
            if self.heading:
                if self.heading_text and self.heading_text[-1][1] == self.italic:
                    previous, italic = self.heading_text[-1]
                    self.heading_text[-1] = (previous + data, italic)
                else:
                    self.heading_text.append((data, self.italic))


def clean(text):
    return " ".join(text.split())


def entries(path):
    page = Page()
    page.feed(path.read_text(encoding="utf-8-sig"))
    page.close()
    if page.noindex or page.language not in {"es", "en"}:
        return
    url = quote(path.relative_to(ROOT).as_posix())
    for section in page.sections:
        passages = [clean(part) for part in "".join(section["parts"]).split("\n")]
        passages.extend(clean(caption) for caption in section["captions"])
        passages = list(dict.fromkeys(part for part in passages if part))
        if not passages:
            continue
        anchor = section["anchor"]
        title = section["title"] or path.stem.removesuffix(" English")
        yield {
            "url": f"{url}#{quote(anchor)}" if anchor else url,
            "lang": page.language,
            "title": title,
            "name": section["name"],
            **({"titleParts": section["title_parts"]} if section["title_parts"] else {}),
            "text": passages,
            "accessions": sorted(section["accessions"]),
        }


def main():
    pages = sorted(
        path for path in ROOT.rglob("*")
        if path.is_file() and path.suffix.lower() in {".htm", ".html"}
        and not any(part.startswith((".", "_")) for part in path.relative_to(ROOT).parts)
    )
    index = [entry for page in pages for entry in entries(page)]
    output = ROOT / "Scripts" / "indice-busqueda.json"
    output.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(index)} entradas en {output.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
