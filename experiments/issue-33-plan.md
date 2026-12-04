# Issue 33 work plan

Objective: complete every requirement in PR 48 on issue-33-d7a2e12f6c66.

- [x] Read complete issue and all issue/PR conversations, inline comments and reviews (no acceptance feedback or required sub-issues).
- [x] Review related PRs 19 and 47 and existing shared-data tests.
- [x] Inventory every public function, rule set, golden and support declaration once, with per-engine implementation paths and explicit gaps.
- [x] Check deterministic inventory hashes and completeness in CI.
- [x] Have both engines verify the same ontology, translated and natural golden files.
- [x] Ship reusable `universal-translator sync` for arbitrary multi-language repositories, with drift reports and regression tests.
- [x] Investigate latest CI failures from saved logs and repair root causes.
- [x] Add release changeset and usage/schema documentation; run focused validation.
- [x] Merge latest main, review complete PR diff, commit and push atomic changes.
- [x] Update PR title/body with reproduction, tests, requirement evidence and Fixes #33; mark ready.
- [ ] Wait for current-head CI and review apps; address all findings; confirm clean worktree.

Initial CI: current commit 674c125656b7240b1b5a99b52ccb05fccc432658, runs created 2026-12-04T11:47:30Z. Security run 47328356585 fails Audit npm lock (examples/universal-app) and dependent Pipeline Status. Release run 47328356587 passed with implementation checks skipped because initial commit contains no implementation changes. Logs: ci-logs/security-47328356585.log.

Issue 32 is a contextual blocker for automatic derivation, not a required sub-issue: report drift honestly without claiming full self-translation.

Implementation evidence:

- `parity.json`, `data/parity/inventory-*.jsonl`: code modules with canonical public declarations and reexport routes; every shared golden and rule source; every support capability/target declaration.
- `scripts/build-parity-inventory.mjs --check`: exact regeneration and SHA-256 checks, called by the existing Rust/cross-language CI job.
- Existing JS/Rust ontology, grammar, machine-dialect and natural suites consume the shared files, as mapped in `docs/parity.md`; no engine behavior is replaced.
- `bin/sync.js`, CLI dispatch and `docs/parity.md`: reusable versioned manifest schema, arbitrary engines, module drift, new files, missing files/directories, known gaps, JSON/text reports and exit codes.
- `js/tests/sync.test.js`, `js/tests/parity-inventory.test.js`: manifest integrity, drift cases, symbol extraction and complete inventory regeneration without duplicate file ownership or declarations.
- Security failure root cause: `ci-logs/security-47328356585.log` lines 375–388, DOMPurify GHSA-hrxw-jjj6-2g2j below 3.5.0. Override locks 3.5.1; the same npm audit reporter now reports no advisories. Commit ab16dcd5.
- Focused validation: CLI/inventory, self-translation, lock policy and dependency regression tests pass. No local Rust build; existing CI runs both complete engines on an adequately provisioned runner.
- Self-review expanded shared contracts to all JSON/Links Notation data files and added Rust literal/comment masking plus implicit trait methods. The character/raw-string regression failed before the extractor fix and passes afterward (`ci-logs/rust-inventory-before.log`).
- Current-head CI investigation: Node, Bun and Deno artifact tests rejected the newly shipped `bin/sync.js`; the exact artifact list and installed-command regression now include it. Deno log `ci-logs/deno-145056390575.log` lines 2100–2111 and Node log `ci-logs/node-145056390481.log` line 3673 identify the failure. Local artifact test now passes, including npm 12's keyed JSON format.
- Security run 47337173767 found exponential regex backtracking in symbol extraction (`ci-logs/security-47337173767.log` lines 5877–5879). Removing the overlapping nested whitespace repetition fixes the cause; the ABI declaration regression still passes. Awaiting current-head CodeQL confirmation.
- CodeQL scan 47338495460 passed for aeaa3a78, and its review finding was answered and resolved. All JavaScript runtimes and the example app (including Safari) passed on that commit.
- A final inventory regression found TypeScript declarations separated from their implementation modules. Declaration files now share the implementation's module, and unqualified method names pair with Rust while preserving original names and locations. The regression fails before the fix (`ci-logs/typescript-pairing-before.log`) and passes afterward; all 17 focused inventory/sync tests pass. The resulting inventory has 4,190 entries and explicitly reports remaining baseline gaps.
