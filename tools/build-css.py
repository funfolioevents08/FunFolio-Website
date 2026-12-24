"""Bundle the home page stylesheets into one minified file: css/bundle.min.css.

Why: eight separate <link> stylesheets block the first paint one round trip each on slow phones.
One small file paints sooner (Lighthouse "render-blocking requests").

Edit the source files in css/ as usual, then run from the project root:
    python tools/build-css.py
and commit css/bundle.min.css too. index.html links only the bundle.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Same order as the old <link> tags in index.html. Order matters (later rules win).
FILES = ['base.css', 'components.css', 'sections.css', 'photos.css', 'gallery.css', 'booking.css', 'peekaboo.css', 'sf.css']


def minify(css: str) -> str:
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)       # comments
    css = re.sub(r'\s+', ' ', css)                         # runs of whitespace
    css = re.sub(r'\s*([{};,>])\s*', r'\1', css)           # space around punctuation (not ':' – breaks selectors like "a :hover")
    css = re.sub(r';}', '}', css)
    return css.strip()


def main():
    parts = []
    for name in FILES:
        src = (ROOT / 'css' / name).read_text(encoding='utf-8')
        parts.append(f'/* {name} */' + minify(src))
    out = ROOT / 'css' / 'bundle.min.css'
    out.write_text('\n'.join(parts) + '\n', encoding='utf-8', newline='\n')
    total = sum((ROOT / 'css' / n).stat().st_size for n in FILES)
    print(f'wrote css/bundle.min.css: {out.stat().st_size} bytes (sources {total} bytes)')


if __name__ == '__main__':
    main()
