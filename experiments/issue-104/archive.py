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
    details = log.with_suffix(".json")
    # A superseded check can have a complete job list and an empty
    # Actions archive. Keep the cancellation evidence without a fake log.
    if not log.stat().st_size:
        if not details.exists() or not details.stat().st_size:
            continue
        info = json.loads(details.read_bytes())
        if info.get("conclusion") != "cancelled":
            continue
        pack(details, details.name)
        url = "https://github.com/link-foundation/universal-translator/actions/runs/" + log.stem
        rows.append(f'| [{log.stem}]({url}) | {info["createdAt"]} | `{info["headSha"][:9]}` | {info["name"]} | cancelled | [jobs]({details.name}.gz) · no log returned |')
        continue
    info = runs.get(log.stem) or json.loads(details.read_bytes())
    if "workflowName" not in info:
        info["workflowName"] = info["name"]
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
             "issues-105-reactions.json", "164799971370.log",
             "strict-before.log", "strict-after.log", "strict-new.log",
             "new-cargo3.log", "proof-regression.log", "164814008887.log",
             "164814008670.log", "164814008922.log", "164813907748.log",
             "164817071206.log", "164817071191.log", "164820109436.log",
             "164820109571.log", "164820109797.log", "164820100145.log",
             "164821620350.log", "selection-before.log", "selection-after.log",
             "derive-7-before.log", "derive-7-tests.log", "runtime-before.log",
             "runtime-after.log", "bun-self.log", "links-before.log",
             "links-after.log", "bash-small2.log",
             "blank-before.log", "blank-after.log", "blank-focused.log",
             "strict-blank.log", "nest-before.log", "nest-after.log",
             "parity-final2.log", "164826373772.log", "164826373891.log",
             "164826373607.log", "164826693329.log", "164829931087.log",
             "164828928337.log", "164828928633.log", "164828928693.log",
             "cargo-535-before.log", "cargo-535-after.log", "spans-before.log",
             "spans-row-before.log", "spans-rs-before.log", "spans-after.log",
             "declarations-before.log", "declarations-after.log", "typed-forward.log",
             "typed-forward-bun.log", "typed-derived.log", "inv-c5e-more.log",
             "typed-self.log", "typed-self.jsonl", "self-report-7.md",
             "parity-three.log", "open-three.log", "164833458203.log",
             "164833458267.log", "164833458273.log", "verdict-before.log",
             "verdict-after.log", "preamble-before.log", "preamble-after.log",
             "levels-nested.log", "levels-final.log", "parity-four.log",
             "164837099093.log", "164837204860.log", "164837204863.log",
             "164837205054.log", "rattle-core-before.log", "rattle-core-after.log",
             "parity-five.log", "solvers-js.log", "solvers-native.log", "sql-readback.log",
             "readback-causes.log", "machine104-arm.log", "machine104-llvm.log",
             "machine-nasm.log", "machine-gas.log", "machine-jvm.log", "machine-cil.log",
             "inv-machine.log", "inv-machine-after.log", "wasm-25-before.log",
             "wasm-25.log", "wasm-25-after.log", "wasm-packed.log",
             "wasm-packed-final.log", "check-binary-25.log", "check-binary-25-final.log",
             "jvm-add.log", "jvm-25-after.log", "parity-six.log", "fixture-six.log",
             "path-before.log", "path-after.log", "path.sql", "path-native.log",
             "path-rosetta.log", "path-tests.log", "parity-seven.log", "fixture-seven.log",
             "merged-seven.log", "open-seven.log", "164843396532.log",
             "164848179062.log", "164848179185.log", "164848179159.log",
             "rattle-split-before.log", "rattle-split-final.log",
             "164852082051.log", "164852082226.log", "164852082242.log",
             "164856630089.log", "164856630154.log", "164858841700.log",
             "164858841807.log", "164863146518.log", "164864663475.log",
             "164864663670.log", "164864663878.log", "164864667865.log",
             "164864668083.log", "164864668133.log", "164866554233.log",
             "164866554299.log", "cal-placeholder-before.log", "cal-probe-before.log",
             "cal-probe.log", "cal-native-3.log", "calendar-final.log",
             "procedures-before.log", "procedures-after.log", "procedure-all.log",
             "sql-lint-after.log", "goldens-after.log", "bun-drift-after.log",
             "parity-nine.log", "fixture-nine.log", "rattle-rest-before.log",
             "rattle-rest-trace.log", "rattle-guards-before.log", "rattle-78.log",
             "rattle-errors-before.log", "rattle-native-before.log", "rattle-native-after.log",
             "rattle-errors-native.log", "neg-trace.log", "neg-trace-after.log",
             "rattle-errors-pinned.log", "negative-checked.log", "core-deps-before.log",
             "rattle-siblings-after.log", "portable-closure-before.log", "portable-closure-after.log",
             "portable-1917-after.log", "parity-thirteen.log", "fixture-thirteen.log",
             "164871825406.log", "164871825557.log", "164871825565.log",
             "164871826072.log", "164871826312.log", "164871992513.log", "164871992563.log",
             "164871833717.log", "164871834058.log", "164871834118.log",
             "pinned-errors-next.log", "rattle-error-tests.log", "rattle-error-bun.log",
             "rattle-language-before.log", "rattle-language-after.log", "language-translations.log",
             "8217-probe.log", "10218-probe.log", "bits-integers.log", "bits-integers-build.log",
             "bits-integers-bun.log", "bits-integers-native.log", "scanner-before.log",
             "scanner-after.log", "scanner-node.log", "scanner-native.log",
             "164873742070.log", "trit-tests.log", "7687-probe.log", "7687-native.log",
             "7687-nested.log", "sql-turns-before.log", "sql-turns-after.log",
             "sql-turns-digests.log", "turns-native.log", "rattle-union-before.log",
             "rattle-union-after.log", "rattle-union-grammar-check.log",
             "rattle-union-errors.log", "parity-fourteen.log", "fixture-fourteen.log",
             "164884434144.log", "164884434368.log", "164884434379.log",
             "164884516095.log", "164884516196.log", "164884515911.log",
             "conditional-helper-before.log", "conditional-helper-after.log",
             "conditional-helper-batch.log", "conditional-helper-bun.log",
             "7687-helper-replay.log", "parity-fifteen.log", "fixture-fifteen.log",
             "rattle-diagnostics-before.log", "rattle-diagnostics-after.log",
             "rattle-diagnostics-suite.log", "rattle-diagnostics-corpus.log",
             "rattle-diagnostics-bun.log", "parity-sixteen.log", "fixture-sixteen.log",
             "164890101957.log", "164890102213.log", "164890102273.log",
             "164890192848.log", "164890192862.log", "164890193137.log",
             "164890961596.log", "164890961703.log", "macro-before.log",
             "macro-after.log", "rattle-fragment-suite.log", "rattle-fragment-corpus.log",
             "power-order-before.log", "power-order-after.log", "powers-probe.log",
             "powers-build.log", "powers-digests.log", "powers-suite.log",
             "powers-after.log", "powers-final.log", "parity-seventeen.log",
             "fixture-seventeen.log", "engel-native.log", "engel-build.log",
             "engel-digests.log", "engel-probe.log", "engel-suite.log",
             "goodstein-native.log", "goodstein-build.log", "goodstein-digests.log",
             "goodstein-probe.log", "goodstein-suite.log", "exact-suite.log",
             "164890961598.log", "164900872164.log", "164900872432.log", "164900872441.log",
             "164900885427.log", "164900885581.log", "164900885626.log", "164900893882.log",
             "164900893886.log", "164900893893.log", "164901060150.log", "164901060170.log",
             "164901416063.log", "164901416096.log", "164901416127.log", "164901614187.log",
             "164902342516.log", "164902342537.log", "164906514817.log", "164907446123.log",
             "egypt-native.log", "egypt-budget.log", "egypt-probe-before.log",
             "egypt-build.log", "egypt-digests.log", "egypt-probe.log", "egypt-checks.log",
             "language-before.log", "language-next.log", "interpreter-free.log",
             "interpreter-small.log", "interpreter-stage.log", "position-orig.log",
             "position-fixed.log", "position-tests-before.log", "position-tests-after.log",
             "rattle-position-suite.log", "rattle-position-corpus.log", "parity-eighteen.log",
             "fixture-eighteen.log", "kotlin-before.log", "kotlin-after.log",
             "kotlin-missing.log", "kotlin-suite.log", "position-kt.txt", "position-js.txt",
             "stage-preamble.log", "prepared-mir.log", "stage-verbose.log",
             "parity-nineteen.log", "fixture-nineteen.log", "rattle-layout-before.log",
             "rattle-layout-after.log",
             "164908212388.log", "field-before.log", "field-after.log",
             "rattle-field-suite.log", "rattle-field-corpus.log", "stage-field.log",
             "parity-twenty.log", "fixture-twenty.log", "goodstein-link.log",
             "rattle-exe-before.log", "rattle-exe-after.log", "rattle-exe-ci.log",
             "rattle-free-exe.log", "rattle-programs.json",
             "164909868135.log", "164909868571.log", "164909868726.log", "164909868539.log",
             "164909868549.log", "164909868575.log", "164909868614.log", "164909868665.log",
             "164909868701.log", "164909868572.log", "164909868581.log", "164909868624.log",
             "164909868643.log", "164901614183.log", "launcher-preamble-before.log",
             "launcher-preamble-after.log", "tasks-14186.log", "perm-build.log",
             "perm-probe.log", "perm-checks.log", "perm-native.log", "perm-digests.log",
             "perm-cycles.log", "perm-deck.log", "sql-guards-before.log",
             "sql-guards-after.log", "guards-native.log", "guards-post.log",
             "guards-checks.log", "parity-twentyone.log", "fixture-twentyone.log",
             "lower-diagnose.log", "pig-before.log",
             "perm-inventory.log",
             "164909868577.log", "164909868594.log", "164909869727.log", "164909868563.log",
             "164909868593.log", "164909868611.log", "164909868631.log", "164909868746.log",
             "text-three.log", "eager-before.log", "eager-after.log", "eager-unsafe.log",
             "eager-checks.log", "eager-checks-two.log", "eager-compare-five.log",
             "eager-native-five.log", "eager-hosted.log", "eager-lint-two.log",
             "eager-format.log", "parity-eager.log", "fixture-eager.log",
             "triangle-build.log", "triangle-digests.log", "triangle-native.log",
             "triangle-checks.log", "triangle-probe.log", "triangle-lint.log",
             "rattle-with-proofs.json", "rattle-graph-dry.log", "rattle-verdict-test.log",
             "rattle-verdict-after.log", "rattle-verdict-lint.log", "rattle-verdict-format.log",
             "rattle-workflows-full.log", "rattle-proof-dispatch.log", "rattle-optimizer-check.log",
             "optimizer-before.log", "optimizer-after.log", "optimizer-graph.log",
             "optimizer-lint.log", "164909868619.log", "164909868659.log",
             "164909868769.log", "164909868841.log", "164909868861.log",
             "164909868911.log", "164909868798.log", "164909868877.log",
             "164909868880.log", "164909868893.log", "native-sql-gaps.log",
             "164909868818.log", "164909868820.log", "164909868835.log",
             "164909868855.log", "164909868869.log", "164909868973.log",
             "164909868090.log", "164909868707.log", "164909868712.log",
             "164909868832.log", "164909868870.log", "164909868901.log",
             "flow-speed-before.log", "flow-speed-after.log", "flow-13005.log",
             "flow-test.log", "flow-format.log", "flow-lint.log",
             "batch-sql-before.log", "batch-sql-draft.log", "batch-sql-after.log",
             "priority-tasks-before.log", "priority-tasks-after.log", "priority-tasks-lint.log",
             "priority-native-tasks.log", "priority-two-bash.log", "sort-before.log",
             "sort-after.log", "sort-python.log", "sort-javascript.log",
             "sort-lint.log",
             "164909868625.log", "164909868657.log", "164909868727.log",
             "164909868742.log", "164909868749.log", "164909868754.log",
             "164909868782.log", "164909868791.log", "164909868826.log",
             "164909868844.log", "164909868862.log", "164909868864.log",
             "164909868871.log", "164909868875.log", "164909868879.log",
             "164909868889.log", "164909868890.log", "164909868900.log",
             "164909868919.log", "164909868942.log", "164909868992.log",
             "164909869012.log", "164909869753.log", "164909869788.log",
             "164910434897.log", "164910435243.log", "164910435281.log",
             "164912168982.log", "164912169215.log", "164912169298.log",
             "branches-before-2006.log", "branches-before-9910.log", "branches-counted.log",
             "branches-draft-2006.log", "branches-draft-9910.log", "branches-fixtures.log",
             "branches-native.log", "branches-plans.log", "branches-suite-final.log",
             "branches-suite.log", "branches-tests.log", "stable-build-check.log",
             "stable-build.log", "stable-commit.log", "stable-digests-final.log",
             "stable-digests.log", "stable-draft.log", "stable-focused.log",
             "stable-format.log", "stable-initial.log", "stable-inputs-final.log",
             "stable-inputs.log", "stable-jvm-build.log", "stable-lint.log",
             "stable-loaded.log", "stable-machine-final.log", "stable-machine.log",
             "stable-native-final.log", "stable-native.log", "stable-package.log",
             "stable-recipe-before.log", "stable-recipe-draft.log", "stable-regression-before.log",
             "stable-regression.log", "stable-reject.log", "stable-sql-before.log",
             "stable-sql-draft.log", "stable-sql-draft2.log", "stable-sql-final.log",
             "stable-translations.log", "stable-verifydigests.log", "tropical-before.log",
             "tropical-draft.log", "tropical-fixtures.log", "tropical-native.log",
             "tropical-plans.log", "tropical-suite.log", "tropical-tests.log",
             "variants-after.log", "variants-before.log", "variants-compiler.log",
             "variants-graph.log", "variants-small.log", "variants.json",
             "164909869009.log", "164909869039.log", "164909873452.log",
             "164909873461.log", "164909873491.log", "164909873501.log",
             "164909873579.log", "164909873598.log", "164909873647.log",
             "164910435210.log", "164912169248.log", "164915284733.log",
             "164915284751.log", "164915284753.log", "164915284783.log",
             "164915284927.log", "164915284992.log", "164915285024.log",
             "164940603726.log", "164940603871.log", "164940604039.log",
             "164940604089.log", "164975825754.log", "carry-native.log",
             "carry-tests.log", "counters-after.log", "counters-before.log",
             "counters-probes.log", "counters-tests.log", "dense-after.log",
             "dense-before.log", "dense-format.log", "dense-inventory.log",
             "dense-plans.log", "dense-sql.log", "factorial-build.log",
             "factorial-candidate.log", "factorial-checks.log", "factorial-digests.log",
             "factorial-primary.log", "factorial-probes.log", "factorial-tests.log",
             "factorial-trace.log", "fibonacci-after.log", "fibonacci-changes.log",
             "fibonacci-mutable.log", "inventory-renewed.log", "jacob-build.log",
             "jacob-digests.log", "jacob-example.log", "jacob-missing-path.log",
             "jacob-probes.log", "jacob-recheck.log", "jacob-rehash.log",
             "jacob-tests.log", "libstage-after.log", "libstage-before.log",
             "libstage-corpus.log", "libstage-fmt.log", "libstage-format.log",
             "libstage-lint.log", "libstage-updated.log", "linked-after.log",
             "linked-before.log", "linked-common.log", "loops-fixtures.log",
             "loops-suite.log", "loops-tests.log", "markov-candidate.log",
             "markov-format.log", "markov-native.log", "markov-primary.log",
             "markov-trace.log", "next-11308.log", "next-12109.log",
             "next-8178.log", "next-9802.log", "paraffins-build.log",
             "paraffins-candidate.log", "paraffins-digests.log", "paraffins-primary.log",
             "paraffins-trace.log", "pell-before-probes.log", "pell-before-tests.log",
             "pell-build.log", "pell-digests.log", "pell-factors.log",
             "pell-native.log", "pell-probes.log", "pell-recheck.log",
             "pell-rehash.log", "pell-repeated-counter.log", "pell-signed.log",
             "pell-tests.log", "poulet-build.log", "poulet-candidate.log",
             "poulet-checks.log", "poulet-digests.log", "poulet-native.log",
             "poulet-primary.log", "poulet-probes.log", "poulet-tests.log",
             "poulet-trace.log", "prime-after.log", "prime-before.log",
             "prime-commit.log", "prime-fixtures.log", "prime-native.log",
             "prime-plans.log", "prime-search.log", "prime-suite.log",
             "prime-tests.log", "prime-trace-after.log", "prime-trace.log",
             "retest-after.log", "retest-before-18638.log", "retest-before-7978.log",
             "retest-before.log", "retest-fixtures.log", "retest-lint.log",
             "retest-native.log", "retest-plans.log", "retest-suite.log",
             "retest-tests.log", "retest-trace.log", "sequences-initial.log",
             "164795367760.log", "164795367850.log", "164797952300.log",
             "164797952305.log", "164814125341.log", "164852108516.log",
             "164852108748.log", "164852108796.log", "164858841455.log",
             "164863820621.log", "164866554218.log", "164991923217.log",
             "164991923388.log", "164991923487.log", "164991923662.log",
             "164991931817.log", "164991931856.log", "164991931862.log",
             "164992715753.log", "164993932156.log", "164996224599.log",
             "164996224958.log", "164996225189.log", "164996242620.log",
             "164996242825.log", "164996242945.log", "164996243125.log",
             "164998066474.log", "165000384584.log", "165000384834.log",
             "165000479009.log", "165000479230.log", "dyn-corpus.log",
             "dyn-inventory.log", "dyn-js-BEFORE.log", "dyn-js-after.log",
             "dyn-lint.log", "dyn-rust-BEFORE.log", "dyn-rust-after.log",
             "dyn-suite.log", "fixtures-next-after.log", "fixtures-next-before.log",
             "next-append-digests.log", "next-append-existing.log", "next-input-checks.log",
             "next-input-readback.log", "next-line-before.log", "next-line-checks.log",
             "next-line-digests.log", "next-line-first.log", "next-line-native.log",
             "next-line-second.log", "next-line-test.log", "proof-tail-before.log",
             "proof-tail-corpus.log", "proof-tail-inventory.log", "proof-tail-lint.log",
             "proof-tail-suite.log", "rattle-dual-after.log", "rattle-dual-before.log",
             "rattle-dual-ci.log", "recipe-after.log", "recipe-current.log",
             "recipe-precheck.log", "recipe-screen.log",
             "165000384784.log", "165000384933.log", "165004655758.log",
             "165004656006.log", "165004656030.log", "165004656089.log",
             "165004660608.log", "165004660698.log", "demo-drift.log",
             "demo-fragment-check.log", "jvm-sequences.log", "10451-js-before.log",
             "13068-js-before.log", "seq-batch-after.log", "seq-batch-before.log",
             "seq-batch-timing.log", "seq-counted.log", "seq-fixtures.log",
             "seq-guards.log", "seq-input-checks.log", "seq-inventory.log",
             "seq-lint-new.log", "seq-native.log", "seq-parity.log", "seq-probe.log",
             "seq-scalar-after.log", "seq-scalar-before.log", "seq-sql-before.log",
             "165002684629.log", "165002684577.log", "165012142213.log",
             "165012142268.log", "165016121553.log", "165016121755.log",
             "165016121938.log", "165016121760.log", "165016149202.log",
             "165016149363.log", "165016149328.log", "165022108043.log",
             "165022108232.log", "tails-test-before.log", "tails-before.log",
             "tails-after.log", "tails-tests.log", "tails-stage.log",
             "tails-parity.log", "tails-inventory.log", "library-real-before.log",
             "library-real-after.log", "library-real-probe.log",
             "library-real-probe2.log", "library-native-before.log",
             "library-native-probe3.log", "library-native-after.log",
             "library-real-suite2.log", "lib-inventory.log", "lib-parity.log",
             "keywords-after.log", "keywords-before.log", "keyword-rust.log",
             "keyword-self.jsonl", "keyword-self.log", "keyword-derived.log",
             "keyword-port.patch", "keyword-forward.md", "first-programs.json",
             "first-programs-proof.log", "first-programs-node.log",
             "first-programs-stage.log", "first-programs-before.log",
             "first-programs-after.log",
             "seq-suite.log", "seq-suite-after.log", "seq-survey.log", "seq-trace.log"]:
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
