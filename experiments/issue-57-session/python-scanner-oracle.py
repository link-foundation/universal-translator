"""Cross-check full Python scanner fixtures with CPython without executing them."""

import json
from pathlib import Path
import sys
import warnings

fixtures = Path(__file__).resolve().parents[2] / "data/grammars/python/scanner-samples.json"
if sys.version_info < (3, 14):
    sys.exit("CPython 3.14 or newer is required for template strings")

failures = []
for case in json.loads(fixtures.read_text(encoding="utf-8")):
    name = case["feature"]
    # Backtick repr is part of the upstream Python 2 grammar.
    expected = case["ok"] and name != "legacy"
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", SyntaxWarning)
        try:
            compile(case["source"], name, "exec", dont_inherit=True)
        except SyntaxError:
            accepted = False
        else:
            accepted = True
    print(json.dumps({"feature": name, "expected": expected, "accepted": accepted}))
    if expected != accepted:
        failures.append(name)
if failures:
    sys.exit(f"Unexpected CPython result for {failures}")
