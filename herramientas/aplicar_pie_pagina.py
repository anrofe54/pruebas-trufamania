#!/usr/bin/env python3
"""Actualiza el pie común de las páginas HTML de la raíz, sin publicar."""

import argparse
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FUENTE = ROOT / "fragmentos" / "pie-pagina.json"
EXCEPCIONES = {"index.html", "google586dea1f497d9505.html", "edisclaimer.htm"}
IDIOMA = re.compile(r"""<html\b[^>]*\blang=["'](es|en)["']""", re.I)
ID_PIE = re.compile(r"""\bid\s*=\s*["']pie["']""", re.I)
PIE = re.compile(
    r'<div id="pie">[ \t]*\r?\n[ \t]*<h5>(?P<texto>[^\r\n]*?)</h5>'
    r'[ \t]*\r?\n[ \t]*</div>'
)


def textos_del_pie():
    fuente = json.loads(FUENTE.read_text(encoding="utf-8"))
    periodo, nombre, correo = (fuente[k] for k in ("periodo", "nombre", "correo"))
    derechos = fuente["derechos"]
    valores = (periodo, nombre, correo, derechos["es"], derechos["en"])
    if any(not isinstance(v, str) or not v.strip() or "\n" in v or "\r" in v for v in valores):
        raise ValueError("Cada valor del pie debe ser texto de una sola línea.")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", correo):
        raise ValueError("El correo del pie no es válido.")
    periodo, nombre, correo = map(html.escape, (periodo, nombre, correo))
    comun = f'&copy; {periodo} {nombre} <a href="mailto:{correo}">{correo}</a>.'
    return {i: f"{comun} {html.escape(derechos[i])}" for i in ("es", "en")}


def actualizar_pagina(datos, textos):
    original = datos.decode("utf-8")
    idioma = IDIOMA.search(original)
    pie = PIE.search(original)
    if not idioma or not pie or len(ID_PIE.findall(original)) != 1:
        raise ValueError("No se encontró un único pie común con idioma es o en.")
    a, b = pie.span("texto")
    return (original[:a] + textos[idioma[1].lower()] + original[b:]).encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Escribe los cambios locales.")
    args = parser.parse_args()
    try:
        textos = textos_del_pie()
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"{FUENTE.name}: {error}", file=sys.stderr)
        return 1

    cambios, errores = [], []
    revisadas = 0
    paginas = sorted(p for p in ROOT.iterdir() if p.is_file() and p.suffix.lower() in {".htm", ".html"})
    for p in paginas:
        if p.name in EXCEPCIONES:
            continue
        revisadas += 1
        try:
            actual = p.read_bytes()
            nuevo = actualizar_pagina(actual, textos)
            if nuevo != actual:
                cambios.append((p, nuevo))
        except (OSError, ValueError) as error:
            errores.append(f"{p.name}: {error}")

    if errores:
        print("\n".join(errores), file=sys.stderr)
        print("No se escribió ningún archivo.", file=sys.stderr)
        return 1

    print(f"Páginas revisadas: {revisadas}. Cambios: {len(cambios)}.")
    for p, nuevo in cambios:
        print(p.name)
        if args.apply:
            p.write_bytes(nuevo)
    if not args.apply:
        print("Simulación: no se modificó ningún archivo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
