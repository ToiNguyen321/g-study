#!/usr/bin/env python3
"""Render offline legal content as static public pages without network access.

The committed JSON is the source of truth. --check detects stale HTML. Updating
the dependency notice inventory is separate from rendering, so CI needs no Pods.
Publication and legal clearance are deliberately not performed by this script.
"""
import argparse
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / 'src/presentation/screens/settings/components/app-information'


def escape(value):
    return html.escape(value, quote=True)


def render_page(kind, documents, publisher, notices):
    titles = {
        'privacy': ('Chính sách quyền riêng tư', 'Privacy policy'),
        'terms': ('Điều khoản sử dụng', 'Terms of use'),
        'copyright': ('Bản quyền và giấy phép', 'Copyright and licenses'),
    }
    vi_title, en_title = titles[kind]
    blocks = []
    for locale, title in [('vi', vi_title), ('en', en_title)]:
        blocks.append(f'<section lang="{locale}" id="{locale}"><h1>{escape(title)} · GStudy English</h1>')
        if kind == 'copyright':
            rights_text = ('Quyền của bên thứ ba và giấy phép riêng được bảo lưu.' if locale == 'vi'
                           else 'Third-party rights and separate licenses are preserved.')
            blocks.append(f'<p>© {publisher["copyrightYear"]} {escape(publisher["name"])}. '
                          f'{rights_text}</p>')
            for notice in notices:
                blocks.append(f'<details><summary>{escape(notice["title"])}</summary>'
                              f'<p>{escape(notice["source"])}</p>'
                              f'<pre>{escape(notice["text"])}</pre></details>')
        else:
            for section in documents[kind][locale]:
                blocks.append(f'<h2>{escape(section["title"])}</h2><p>{escape(section["body"])}</p>')
            blocks.append('<p><a href="https://developers.google.com/ml-kit/terms">ML Kit terms</a> · '
                          '<a href="https://policies.google.com/privacy">Google privacy policy</a></p>')
        blocks.append(f'<p><a href="mailto:{escape(publisher["supportEmail"])}">'
                      f'{escape(publisher["supportEmail"])}</a></p></section>')
    return '\n'.join([
        '<!doctype html>', '<html lang="vi"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        f'<title>{escape(vi_title)} · GStudy English</title>',
        '<style>body{font:1rem/1.65 system-ui,sans-serif;max-width:52rem;margin:auto;padding:1.5rem;'
        'color:#0f172a;background:#f8fafc}h1{font-size:1.8rem}h2{font-size:1.2rem;margin-top:2rem}'
        'a{color:#0f766e}p,pre{white-space:pre-wrap;overflow-wrap:anywhere}'
        'pre{font:inherit}summary{cursor:pointer;padding:.8rem 0}section{margin:3rem 0}'
        '@media(prefers-color-scheme:dark){body{color:#f1f5f9;background:#0f172a}a{color:#5eead4}}</style>',
        '</head><body><nav aria-label="Documents">'
        '<a href="privacy.html">Quyền riêng tư</a> · <a href="terms.html">Điều khoản</a> · '
        '<a href="copyright.html">Bản quyền</a> · <a href="#en">English</a></nav><main>',
        *blocks, '</main></body></html>', '',
    ])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    documents = json.loads((CONTENT / 'documents.json').read_text())
    publisher = json.loads((CONTENT / 'publisher.json').read_text())
    index = json.loads((ROOT / 'src/assets/legal/index.json').read_text())
    texts = json.loads((ROOT / 'src/assets/legal/texts.json').read_text())
    notices = [dict(notice, text=texts[notice['id']]) for notice in index]
    for kind in ('privacy', 'terms'):
        assert len(documents[kind]['vi']) == len(documents[kind]['en']), kind
    stale = []
    for kind in ('privacy', 'terms', 'copyright'):
        path = ROOT / f'app-docs/store/{kind}.html'
        expected = render_page(kind, documents, publisher, notices)
        if args.check:
            if not path.exists() or path.read_text() != expected:
                stale.append(str(path.relative_to(ROOT)))
        else:
            path.write_text(expected)
    if stale:
        raise SystemExit('Stale legal pages: ' + ', '.join(stale))
    print('Legal pages match bundled content.' if args.check else 'Generated 3 legal pages.')


if __name__ == '__main__':
    main()
