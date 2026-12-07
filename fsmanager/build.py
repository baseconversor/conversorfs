#!/usr/bin/env python3
"""Gera dist/fs-mod-manager.html como arquivo único, preservando scripts remotos."""
import pathlib
import re

root = pathlib.Path(__file__).resolve().parent
project_root = root.parent
html = (root / "index.html").read_text(encoding="utf-8")


def local_file(src):
    if src.startswith(("https://", "http://", "//", "data:")):
        return None
    base = project_root if src.startswith("/") else root
    path = (base / src.lstrip("/")).resolve()
    if path != project_root and project_root not in path.parents:
        raise ValueError(f"Recurso fora do projeto: {src}")
    if not path.is_file():
        raise FileNotFoundError(f"Recurso local não encontrado: {src}")
    return path


def inline_css(match):
    attrs, quote, href, tail = match.groups()
    path = local_file(href)
    if path is None:
        return match.group(0)
    css = path.read_text(encoding="utf-8")
    return "<style>\n" + css + "\n</style>"


# Incorpora todas as folhas CSS locais; URLs externas continuam como links.
html = re.sub(
    r"""<link\b([^>]*?)\bhref=(["'])([^"']+)\2([^>]*)>""",
    inline_css,
    html,
    flags=re.IGNORECASE,
)


def inline_script(match):
    attrs, quote, src, tail = match.groups()
    path = local_file(src)
    if path is None:
        return match.group(0)
    js = path.read_text(encoding="utf-8").replace("</script", "<\\/script")
    remaining_attrs = attrs + tail
    return "<script" + remaining_attrs + ">\n" + js + "\n</script>"


# Incorpora scripts locais mesmo quando possuem atributos como defer/async.
html = re.sub(
    r"""<script\b([^>]*?)\bsrc=(["'])([^"']+)\2([^>]*)>\s*</script>""",
    inline_script,
    html,
    flags=re.IGNORECASE,
)

# A base absoluta do site não deve redirecionar caminhos ao abrir o arquivo local.
html = re.sub(r"""<base\b[^>]*>""", "", html, flags=re.IGNORECASE)

out = root / "dist" / "fs-mod-manager.html"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html, encoding="utf-8")
print(f"Gerado: {out}")
