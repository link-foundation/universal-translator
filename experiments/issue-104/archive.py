"""Pack captured job metadata and logs without changing source line numbers."""
import gzip
import json
import re
import sys
from pathlib import Path

source = Path(sys.argv[1])
dest = Path("dev/log/issues/104/pulls/105/evidence")
dest.mkdir(parents=True, exist_ok=True)
# GitHub masks Actions secrets. Also remove credentials from URLs and signed
# downloads, any remaining token-like strings, and ephemeral network addresses.
patterns = [
    rb"(?:gh[pousr]_|github_pat_|npm_)[a-zA-Z0-9_]{20,}",
    rb"https?://[^\s/]+:[^\s/]+@",
    rb"(?i)(?:sig|token|x-amz-signature)=[a-zA-Z0-9/_.%+-]{12,}",
    rb"\b(?:\d{1,3}\.){3}\d{1,3}\b",
    rb"\x1b\[[0-9;]*[a-zA-Z]",
]
filters = [re.compile(pattern) for pattern in patterns]


def pack(path, name):
    with path.open("rb") as raw, (dest / (name + ".gz")).open("wb") as output:
        with gzip.GzipFile(filename="", fileobj=output, mode="wb", mtime=0, compresslevel=6) as compact:
            for line in raw:
                for regex in filters:
                    line = regex.sub(b"[redacted]" if regex is not filters[-1] else b"", line)
                compact.write(line)


runs = {}
for name in ("main", "branch"):
    data = source / (name + ".json")
    pack(data, data.name)
    for run in json.loads(data.read_bytes()):
        runs[str(run["databaseId"])] = run

rows = []
for log in sorted((source / "ci-logs").glob("*.log")):
    if not log.stat().st_size:
        continue
    info = runs[log.stem]
    details = log.with_suffix(".json")
    for path in (log, details):
        pack(path, path.name)
    status = info["conclusion"] or info["status"]
    url = "https://github.com/link-foundation/universal-translator/actions/runs/" + log.stem
    rows.append(f'| [{log.stem}]({url}) | {info["createdAt"]} | `{info["headSha"][:9]}` | {info["workflowName"]} | {status} | [log]({log.name}.gz) · [jobs]({details.name}.gz) |')
for name in ["issue-104.json", "pr-105.json", "issues-104-comments.json",
             "issues-104-sub_issues.json", "pulls-105-comments.json",
             "pulls-105-reviews.json", "issues-105-comments.json",
             "preview-before.log", "preview-after.log", "main-replay.log",
             "release-race.log", "release.log", "smoke.log", "guards.log",
             "portable.log", "parity2.log", "changesets.log", "open.log",
             "rattle-ci.log", "cargo.log", "sparse.log", "linktests.log", "threads.json",
             "issues-105-reactions.json", "164799971370.log"]:
    pack(source / name, name)
(dest / "README.md").write_text("""# Captured Actions evidence

The initial [main run list](main.json.gz) contains twenty runs. The
[branch list](branch.json.gz) identifies the revisions submitted to CI.
The table links captured failures and superseded runs. Log line numbers
refer to decompressed files. The GitHub CLI sometimes cannot aggregate
a large or cancelled workflow. In those cases the log concatenates
numbered job files from the Actions archive in archive order. Each JSON
file records job IDs, steps, timestamps and results. The packer strips
terminal styling and redacts token patterns, signed query parameters,
URL credentials and IPv4-shaped strings, including dotted version strings.
GitHub also masks Actions secrets. No credentials are required to read
the local copies.

| Run | Created (UTC) | Commit | Workflow | Result | Captured data |
| --- | --- | --- | --- | --- | --- |
""" + "\n".join(rows) + "\n")
