"""Summarize native Rosetta shard failures from a GitHub Actions log ZIP."""
from collections import Counter
from itertools import islice
from pathlib import Path
import re
import sys
from zipfile import ZipFile

SHARD = re.compile(r"^\d+_Native Rosetta Code conformance \(shard (\d+)_\d+\)\.txt$")
LABEL = re.compile(r"^(.*?) / (independent \S+ reference behavior|(?:JavaScript|Rust) [←→] \S+?): (.*)$")


def rows(stream):
    line = 0
    while chunk := list(islice(stream, 1500)):
        for raw in chunk:
            line += 1
            text = raw.decode(errors="replace").partition("Z ")[2].rstrip()
            yield line, re.sub(r"\x1b\[[0-9;]*[a-zA-Z]", "", text)


def report(archive):
    errors = Counter()
    finished = 0
    for name in archive.namelist():
        match = SHARD.match(name)
        if not match:
            continue
        shard = match[1]
        extra = 0
        with archive.open(name) as stream:
            for line, text in rows(stream):
                if "Rosetta Code conformance shard finished" in text:
                    finished += 1
                failure = LABEL.match(text)
                if failure:
                    task, label, message = failure.groups()
                    errors[label] += 1
                    extra = 0
                    if message == "No available native runner for swift@1":
                        continue
                    print(f"{shard}:{line} {task} / {label}: {message[:180]}")
                    extra = 12
                elif text.startswith("[") or " / " in text:
                    extra = 0
                elif extra and text.strip():
                    print(f"  {line} {text[:200]}")
                    extra -= 1
    print(f"Finished shards: {finished}")
    for label, count in errors.most_common():
        print(f"{label}: {count}")


if __name__ == "__main__":
    with ZipFile(Path(sys.argv[1])) as logs:
        report(logs)
