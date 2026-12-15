# Builds three tiny EPUBs in one series for the library tests:
# two declare it the EPUB 3 way (belongs-to-collection), one the Calibre way.
import sys, zipfile, pathlib

BOOKS = [
    ('holmes-1.epub', 'A Study in Scarlet', 1, 'epub3'),
    ('holmes-2.epub', 'The Sign of the Four', 2, 'calibre'),
    ('holmes-3.epub', 'The Adventures of Sherlock Holmes', 3, 'epub3'),
]

def opf(title, n, style):
    series = (
        f'<meta property="belongs-to-collection" id="c1">Sherlock Holmes</meta>'
        f'<meta refines="#c1" property="collection-type">series</meta>'
        f'<meta refines="#c1" property="group-position">{n}</meta>'
        if style == 'epub3' else
        f'<meta name="calibre:series" content="Sherlock Holmes"/><meta name="calibre:series_index" content="{n}"/>'
    )
    return f'''<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:uuid:00000000-0000-4000-8000-00000000000{n}</dc:identifier>
<dc:title>{title}</dc:title><dc:creator>Arthur Conan Doyle</dc:creator><dc:language>en</dc:language>
<meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>{series}
</metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="c1"/></spine></package>'''

def xhtml(title, body):
    return f'''<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>{title}</title></head>
<body>{body}</body></html>'''

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
for name, title, n, style in BOOKS:
    with zipfile.ZipFile(out / name, 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
        z.writestr('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        z.writestr('OEBPS/content.opf', opf(title, n, style))
        z.writestr('OEBPS/nav.xhtml', xhtml(title, '<nav epub:type="toc"><ol><li><a href="c1.xhtml">One</a></li></ol></nav>'))
        z.writestr('OEBPS/c1.xhtml', xhtml(title, f'<h1>{title}</h1>' + '<p>It was a dark and foggy night in Baker Street.</p>' * 40))
