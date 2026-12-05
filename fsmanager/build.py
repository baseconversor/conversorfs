#!/usr/bin/env python3
"""Gera dist/fs-mod-manager.html (arquivo único, para abrir direto no celular)."""
import re, pathlib
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + (root / 'css/style.css').read_text() + '</style>')
def inline(m):
    js = (root / m.group(1)).read_text().replace('</script', '<\\/script')
    return '<script>\n' + js + '\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist/fs-mod-manager.html').write_text(html)
