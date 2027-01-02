"""Render the H99.1 evidence index from the two archives and local merge trees."""

import gzip
import json
import os
from pathlib import Path
import re
import subprocess
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[2]
HERE = ROOT / "dev/log/issues/104/pulls/105/history"
URL = "https://github.com/link-foundation/universal-translator"


def git(*args):
    return subprocess.check_output(
        ["git", *args], cwd=ROOT, text=True, errors="replace",
        env={**os.environ, "GIT_NO_LAZY_FETCH": "1", "GIT_NO_REPLACE_OBJECTS": "1"},
    )


with gzip.open(HERE / "threads.jsonl.gz") as stream:
    threads = {x["number"]: x for x in map(json.loads, stream)}
prs = {n: x for n, x in threads.items() if x.get("merged_at")}
with (ROOT / "dev/log/issues/99/pulls/102/history/merges.jsonl").open() as stream:
    pairs = {r["issue"]: r for r in map(json.loads, stream)}
assert len(pairs) == 49 and len(prs) == 40
for i, row in pairs.items():
    pr = prs[row["pr"]]
    assert (row["commit"], row["merged"]) == (pr["merge_commit_sha"], pr["merged_at"])
    assert row["closed"] == threads[i]["closed_at"]
mapping = {i: row["pr"] for i, row in pairs.items()}
mapping.update(dict.fromkeys([83, 99, 100, 103], 102))
assert set(mapping) == threads.keys() - prs.keys()

# Curated scope. PR-wide requests are indexed separately below.
collect = {1, 6, 18, 66, 89}
full = {8, 12, 14, 16, 50, 56, 57, 59, 67, 69, 71, 81, 99}
session = {56, 66, 67, 69, 71, 81, 89, 99}
rules = {
    "R": r"https?://(?!github\.com/link-foundation/universal-translator|localhost|127\.)",
    "T": r"timeline|chronolog|sequence of events|^#+ .*sequence",
    "C": r"root cause|^#+ .*cause|\| +cause[, ]",
    "P": r"reproduc|replay|^ *\x60{3}(?:bash|sh|console|shell)",
    "A": r"alternative|trade.off|other components|options considered|existing (?:libraries|components)|rejected",
    "D": r"\bdebug(?:ging)?\b|verbose|tracing",
    "U": r"https?://github\.com/(?!link-foundation/universal-translator/)[\w.-]+/[\w.-]+/issues/\d+",
}
print("""# H99.1 merge-time evidence

Read [the audit notes](process-notes.md) for interpretation and reproduction.
Each issue links to its request and each PR to the exact merge. **Files**
counts surviving paths added or modified relative to the first parent
under that issue's own study directory. **Logs** is the subset with a
log-like path. Letters link to candidate lines in changed study Markdown.
A dash means no match under these rules. Shared PRs can have records under
another issue. The final four issues supplement the original 49.

| Issue | PR | Request | Files | Logs | Candidate lines |
| --- | --- | --- | ---: | ---: | --- |""")
stats = {}
for i, p in mapping.items():
    sha = prs[p]["merge_commit_sha"]
    paths = [f"docs/case-studies/issue-{i}", f"dev/log/issues/{i}/pulls/{p}"]
    request = "full" if i in full else "collect" if i in collect else "templates" if i == 10 else "—"
    if i in session:
        request += " + session"
    if i == 56:
        request = f"[{request}]({URL}/issues/56#issuecomment-7925118197)"
    files = git("diff", "--no-ext-diff", "--no-renames", "--diff-filter=AM",
                "--name-only", sha + "^1", sha, "--", *paths).splitlines()
    logs = [f for f in files if re.search(r"(?:^|[./_-])logs?(?:$|[./_-])", f.split(paths[1] + "/")[-1], re.I)]
    links = {}
    for path in sorted(files, key=lambda f: (not f.endswith("/README.md"), f)):
        if not path.endswith(".md") or "/history/" in path:
            continue
        ref = sha + ":" + path
        if int(git("cat-file", "-s", ref)) > 256 * 1024:
            continue
        for line, body in enumerate(git("cat-file", "blob", ref).splitlines()[:1500], 1):
            for key, pattern in rules.items():
                if key not in links and re.search(pattern, body, re.I):
                    links[key] = f"[{key}]({URL}/blob/{sha}/{quote(path)}#L{line})"
    log_link = f"[{len(logs)}]({URL}/blob/{sha}/{quote(logs[0])})" if logs else "0"
    stats[i] = (len(files), len(logs), links)
    candidates = " ".join(links[k] for k in rules if k in links) or "—"
    roots = [f"[{sum(f.startswith(d + '/') for f in files)}]({URL}/tree/{sha}/{d})"
             for d in paths if any(f.startswith(d + "/") for f in files)]
    print(f"| [{i}]({threads[i]['html_url']}) | [{p}]({URL}/commit/{sha}) | {request} | {' + '.join(roots) or '0'} | {log_link} | {candidates} |")

print("""
## PR-level discussion

Counts include the archived description, conversation, review bodies and
inline comments. **Runs** counts distinct repository Actions run IDs linked.
**Reports** counts distinct GitHub issue URLs in other repositories.
**Discussion** links comments mentioning single-PR or session delivery,
agent limits or escalation. See [discussion counts](index.md) for scope.

| PR | Issues | Runs | Reports | Discussion |
| --- | --- | ---: | ---: | --- |""")
for p, pr in prs.items():
    comments = pr["conversation"] + pr["reviews"] + pr["inline"]
    body = "\n".join(x.get("body") or "" for x in [pr, *comments])
    runs = set(re.findall(re.escape(URL) + r"/actions/runs/(\d+)", body))
    reports = set(re.findall(rules["U"], body, re.I))
    issues = ", ".join(str(i) for i, n in mapping.items() if n == p) or "—"
    refs = [c for c in comments if re.search(
        r"single (?:pull request|working session)|(?:up to|to up) \d+ (?:parallel|GPT).*?agents?|escalate only",
        c.get("body") or "", re.I | re.S)]
    sources = " ".join(f"[{n}]({c['html_url']})" for n, c in enumerate(refs, 1))
    print(f"| [{p}]({pr['html_url']}) | {issues} | {len(runs)} | {len(reports)} | {sources or '—'} |")

print("\n## Original 49 issues\n")
for name, predicate in [("Changed study files", lambda r: r[0]), ("Log-like paths", lambda r: r[1]),
                        *((k, lambda r, k=k: k in r[2]) for k in rules)]:
    print(f"- {name} in {sum(bool(predicate(stats[i])) for i in pairs)} of 49")
