"""Fingerprint downloaded session logs without republishing worker internals.

Use gh gist view ID --raw >DIR/ID.log for the eight gist IDs in the
conversation. Use the public log path's directory as the ninth ID.
Run python3 experiments/issue-57-session/session-evidence.py DIR.
"""

from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import sys


def summarize(path):
    digest = hashlib.sha256()
    stamps = []
    levels = Counter()
    codes = []
    with path.open('rb') as stream:
        for index, line in enumerate(stream, 1):
            digest.update(line)
            stamp = re.match(
                rb'^(?:Timestamp: |Finished: |\[|# Solve.mjs Log - )'
                rb'(\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d\.\d{3}Z?)', line
            )
            if stamp:
                stamps.append(stamp[1].decode('ascii'))
            level = re.match(rb'^\[[^\]]{1,32}\] \[(ERROR|INFO|WARN|DEBUG)\]', line)
            if level:
                levels[level[1].decode('ascii')] += 1
            code = re.fullmatch(rb'Exit Code: (\d+)\s*', line)
            if code:
                codes.append(dict(line=index, code=int(code[1])))
    if not stamps:
        raise ValueError(f'No session timestamps in {path}')
    return dict(id=path.stem, bytes=path.stat().st_size, sha256=digest.hexdigest(),
                first=stamps[0], last=stamps[-1], events=levels, exits=codes)


if __name__ == '__main__':
    rows = (summarize(path) for path in sorted(Path(sys.argv[1]).glob('*.log')))
    print(json.dumps(sorted(rows, key=lambda row: row['last']), indent=2))
