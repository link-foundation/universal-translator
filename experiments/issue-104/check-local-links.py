"""Check relative Markdown links in the issue 104 case study, without network I/O."""
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

root = Path(__file__).resolve().parents[2]
study = root / 'dev/log/issues/104/pulls/105'
broken = checked = 0
for source in sorted(study.rglob('*.md')):
    for number, line in enumerate(source.read_text().splitlines(), 1):
        # A computed call like `alias["test"](value)` is literal code.
        line = re.sub(r'`[^`]*`', '', line)
        for href in re.findall(r'\]\(([^\s)]+)\)', line):
            url = urlsplit(href)
            if url.scheme or url.netloc or not url.path:
                continue
            checked += 1
            target = (source.parent / unquote(url.path)).resolve()
            if not target.is_relative_to(root) or not target.exists():
                print(f'{source.relative_to(root)}:{number} missing {href}')
                broken += 1
print(f'{checked} local links, {broken} broken')
raise SystemExit(bool(broken))
