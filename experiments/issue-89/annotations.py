"""Extract annotated problems without replicating complete CI logs or environment data."""

import itertools
import sys
import zipfile

with zipfile.ZipFile(sys.argv[1]) as archive:
    for path in archive.namelist():
        if '/' in path or not path.endswith('.txt'):
            continue
        with archive.open(path) as source:
            line = 0
            while lines := list(itertools.islice(source, 1500)):
                for entry in lines:
                    line += 1
                    if b'##[warning]' in entry or b'##[error]' in entry:
                        print(f'{path}:{line}', entry.decode(errors='replace').strip())
