"""Match the app's selection pool against the captured native demo run."""

from collections import Counter
import gzip
import json
from pathlib import Path
import re

programs = Path("examples/programs")
names = {path.name for path in programs.glob("*.js")}
pool = {}
for line in (programs / "fragments/demo-inputs.jsonl").read_text().splitlines():
    name, kind, inputs = json.loads(line)
    assert (name, kind) not in pool
    assert inputs or kind == "Function"
    pool[name, kind] = inputs

print(len(names), "demo programs")
for kind in ("Function", "Statement", "Expression"):
    assert {name for name, group in pool if group == kind} == names
    inputs = [part for name in names for part in pool[name, kind]]
    print(kind, len(inputs), "selections,", len(set(inputs)), "distinct inputs")

log = Path("dev/log/issues/104/pulls/105/evidence/164901614183.log.gz")
results = Counter()
common = False
with gzip.open(log, "rt") as source:
    for line in source:
        if "bun examples/programs/verify-native.mjs --require-all" in line:
            common = "--common-library" in line
        match = re.search(r" (PASS|SKIP|FAIL) ([^ /]+\.js) -> (rust|python)\b", line)
        if match and match[2] in names:
            results[common, match[3], match[2], match[1]] += 1

for common in (False, True):
    for target in ("python", "rust"):
        skipped = {"temperature-conversion.js", "real-array.js"} if common else set()
        for name in names:
            verdict = "SKIP" if name in skipped else "PASS"
            key = common, target, name, verdict
            assert results.pop(key, 0) == 1, key
        print("common" if common else "default", target, len(names - skipped),
              "passed,", len(skipped), "skipped")
assert not results, results
