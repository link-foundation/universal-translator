# Live Rosetta Code membership

The [hosted inventory check](https://github.com/link-foundation/universal-translator/actions/runs/52106571819/job/161119612764)
reported HTTP 403 at line 470. A local strict check also received HTTP
403 with `cf-mitigated: challenge` on the first request for
`Category:Programming_Tasks`. Neither category could be verified locally.

The [catalog verifier](../../../../../../scripts/rosetta-catalog.mjs)
requests `list=categorymembers` from the Rosetta Code MediaWiki API.
It compares page IDs, titles and category membership for main-namespace
pages across all batches of both programming and draft tasks. The
[coverage downloader](../../../../../../scripts/rosetta-code.mjs)
queries the same endpoint and combines titles into one set. That set
cannot detect a move from one category to the other or a replacement
page with the same title. Historical snapshots cannot establish current
membership either.

## Recovery and regression checks

A site administrator can allow read-only category queries from the
GitHub Actions runners. Rerun the Checks and release workflow after
access is available. To check from an authorized environment, run

```sh
ROSETTA_ALLOW_CLOUDFLARE_CHALLENGE=false bun scripts/rosetta-catalog.mjs check
```

A skipped check provides no evidence of freshness. A verified result
still leaves behavioral contract completeness to the separate inventory
step.

A simulated draft response returned every expected row along with a
diagnostic. Before the fix the verifier reported success. It now rejects
nonempty MediaWiki errors and warnings, even when the caller allows a
Cloudflare challenge. A warning can indicate truncation that hides a
new task. The stricter check also rejects advisory warnings for review.

```sh
bun test js/tests/rosetta-inventory.test.js
bun test js/tests/rosetta-conformance.test.js -t 'Rosetta Code task catalog'
```

All seven inventory tests and four focused catalog tests passed locally.
These tests simulate API responses and require no live access.
