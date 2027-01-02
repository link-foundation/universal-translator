"""Compare pinned template blobs with local files, without extracting or executing them."""
import gzip
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile

cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)
report = Path("dev/log/issues/104/pulls/105/comparison")
pins = report / "pins.json"
versions = json.loads(pins.read_text()) if pins.exists() else {}
patterns = {
    "runners": r"^\s*runs-on:\s*(.+)",
    "timeouts": r"^\s*timeout-minutes:\s*(.+)",
    "events": r"^\s*types:\s*(.+)",
    "paths": r"^\s*paths(?:-ignore)?:",
    "soft": r"continue-on-error:|\|\| true",
    "audit": r"npm audit|cargo audit|cargo deny|dependency-review",
    "release": r"changeset|release-metadata|publish",
    "recovery": r"unacquired|rerun-failed|infrastructure-failures",
}


def fetch(path, endpoint):
    if not path.exists():
        temp = path.with_suffix(".part")
        with temp.open("wb") as stream:
            subprocess.run(["gh", "api", endpoint], stdout=stream, check=True)
        temp.replace(path)
    return path


def inspect_file(data):
    lines = data.decode("utf8", errors="replace").splitlines()
    return {k: [i for i, line in enumerate(lines, 1) if re.search(pattern, line)]
            for k, pattern in patterns.items() if re.search(pattern, "\n".join(lines), re.M)}


def digest(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def examine(lang):
    repo = f"repos/link-foundation/{lang}-ai-driven-development-pipeline-template"
    rev = versions.get(lang, "HEAD")
    tree = json.loads(fetch(cache / f"{lang}.json", f"{repo}/git/trees/{rev}?recursive=1").read_text())
    assert not tree["truncated"] and rev in ("HEAD", tree["sha"])
    versions[lang] = tree["sha"]
    files = {f["path"]: f["sha"] for f in tree["tree"] if f["type"] == "blob"}
    archive = fetch(cache / f"{lang}.tar.gz", f"{repo}/tarball/{tree['sha']}")
    result = {}

    def record(name, content):
        assert files[name] == digest(content), name
        local = Path(name)
        status = "missing"
        if local.is_file():
            status = "identical" if digest(local.read_bytes()) == files[name] else "different"
        row = {"blob": files[name], "local": status}
        if name.startswith((".github/", "scripts/")) or status == "different":
            row["lines"] = inspect_file(content)
        result[name] = row

    with tarfile.open(archive, mode="r|gz") as tar:
        for member in tar:
            name = member.name.partition("/")[2]
            if member.isfile() and name in files:
                content = tar.extractfile(member).read()
                if digest(content) == files[name]:
                    record(name, content)
    for name in sorted(files.keys() - result.keys()):
        import base64
        blob = fetch(cache / files[name], f"{repo}/git/blobs/{files[name]}")
        record(name, base64.b64decode(json.loads(blob.read_text())["content"]))
    return result


rows = {"local": {str(p): {"blob": digest(p.read_bytes()), "lines": inspect_file(p.read_bytes())}
                  for folder in [".github/workflows", "scripts"]
                  for p in Path(folder).rglob("*") if p.is_file()}}
for language in "js rust python cpp java csharp go php".split():
    rows[language] = examine(language)
for lang, files in rows.items():
    print(lang, len(files), sum(p.startswith(".github/workflows/") for p in files),
          sum(p.startswith("scripts/") for p in files),
          *(sum(f.get("local") == status for f in files.values())
            for status in ["identical", "different"]))
pins.write_text(json.dumps(versions, indent=2) + "\n")
(report / "inventory.json.gz").write_bytes(gzip.compress(json.dumps(rows, sort_keys=True).encode(), mtime=0))
