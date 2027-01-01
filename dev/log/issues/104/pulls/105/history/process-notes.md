# What the historical process records establish

[Merge evidence by issue and PR](process.md) covers the 49 closures
in the [original register](../../../../99/pulls/102/history/merges.jsonl)
and separately includes the four issues closed with PR 102. The second
table covers all 40 merged PRs, including 4 and 101 without a closure.
The [discussion index](index.md) gives the titles, counts and inline links.

## Read the request first

- **Collect** asks for repository evidence, online research, requirements,
  existing components, solution plans and delivery in one PR.
- **Full** adds log collection, chronology, causes, checking similar cases
  elsewhere, diagnostics if causes remain unclear and reports for applicable
  upstream defects. Those reports should give a reproduction, workaround and
  proposed fix. Issue 56 adds this in its follow-up. **Session** marks a
  further single-session instruction. The PR table includes later requests.
- **Templates** is issue 10's separate CI template comparison. Its study
  identifies JS as the reference, enumerates ports and differences and
  links template issues 319 and 320. A summary of seven other templates
  cannot establish that every workflow and script in every tree was compared.
- A dash in Request means no general process template identified in that
  issue. Specific work still applies, including individual bug reproductions,
  the self-translation inventory in 32 and the research in 33. See the
  [separate research audit](../history-audits.md). PR-level requests and
  umbrella issues can cover more than one row.

## Evidence and gaps

All 12 original full requests have changed studies with timeline and cause
pointers. Eight have log-like paths. The other four illustrate why file
names alone cannot settle the question.

| Issue | What survives in the linked merge tree |
| --- | --- |
| 8 | The requirements table ties Russian input to issue-8 tests, cites a Rosetta fixture and records per-task timing with verbose coverage. R13 attributes every cause locally. The study gives regression targets without the replay marker used here. |
| 12 | Layout measurements, screenshots and discussion snapshots accompany the study. It documents browser debug mode and CLI trace. |
| 14 | Captured issue and PR discussions and example data accompany the study. R22 documents tracing. Escalation history cannot be established from the data inventory. |
| 81 | Compressed before and after output, CI excerpts, review checks and terminal probes survive under descriptive names. The parent study links separate child studies. |

For 8, 12 and 14 these artifacts leave completeness of original run logs
unresolved. Even thousands of log paths in 57 cannot establish that every
relevant run was captured. For 56 the study explains why tracing sufficed
and why no new upstream report was warranted. For 69 the discussion of a
second workflow explains the token-trigger problem. For 71 the study weighs
switching to the upstream deployment action against losing retries and
links template issue 377. These last two decisions lack the narrow A marker.
For 99 the study includes a timeline, initial snapshots and later checks.
Its historical register cannot independently validate its own completeness.

The grouped merges require reading sibling records. PR 68 pairs 65 with
56. PR 82 combines the seven children of 81 with 81 and 85. PR 91 groups
88, 89, 97 and 98. PR 102 groups 83, 99, 100 and 103. A closing merge
confirms the route taken for each issue. It cannot establish delivery of
every requirement within that PR. In particular, later fixes cannot count
as evidence at an earlier merge. The 21 original issues with zero matching
changed files have no direct study evidence by this test. This includes
cases with evidence elsewhere and cases without a dedicated study request.

### Limits and continuity

Read the issue and linked discussion in chronological order before
applying a limit. The issue numbers below refer to the first table and
the PR numbers to the second.

- Issues 14 and 16 offered conditional escalation. PR 17 also requested
  session recovery and grouped Formal AI failure reports with comparative
  examples. Issue 18 allowed three parallel agents.
- PR 58 added single-session delivery and successive instructions for two
  and then three assistants, changing effort. Issue 67 allowed three.
  Issue 81 and PR 82 specify up to three at low effort.
- Issue 89 and PR 91 initially specify twelve. The [later instruction](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8130071403)
  raises that to 24. An [execution update](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8130427040)
  reports three running. The [reference to a previous session](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8115874753)
  prevents treating this PR as proof of uninterrupted work.
- Issue 99 allowed 24 with a subgroup of up to five. A [PR 102 follow-up](https://github.com/link-foundation/universal-translator/pull/102#issuecomment-8252388355)
  asks for up to three at low effort.

There is no independent session or concurrency ledger here. Compliance
with model, effort, escalation, parallelism and uninterrupted-session
requirements remains unverified. The records also cannot certify every
online search, alternative considered, replay executed, diagnostic branch
exercised or upstream report's completeness. Current test results cannot
supply these historical facts.

## Reproduce offline

From the repository root in a complete checkout with the merge objects
and first parents available, run the following with Git and Python 3.

```sh
python3 experiments/issue-104/process.py > /tmp/issue-104-process.md
diff -u dev/log/issues/104/pulls/105/history/process.md /tmp/issue-104-process.md
```

The script cross-checks the original merge SHAs, merge and closure times
against the archived threads. For each merge it selects added and modified
paths under `docs/case-studies/issue-I/` or `dev/log/issues/I/pulls/P/`.
It excludes unchanged files inherited from earlier PRs. The Logs link
opens the first path containing a separate log or logs token below those
roots. It can include indexes. The source links use merge SHAs. Offline,
use `git show SHA:path` with the SHA and path from a file link.

The script scans the first 1,500 lines of each selected Markdown file up to
256 KiB, excluding nested history archives. It prefers README files, then
lexical order. Each letter links to the first matching line.

| Letter | Candidate |
| --- | --- |
| R | External URL for research |
| T | Timeline or chronology |
| C | Cause heading, table field or root cause phrase |
| P | Reproduction, replay or shell block |
| A | Alternative, trade-off or existing component |
| D | Debug, verbose or tracing reference |
| U | Numbered GitHub issue outside this repository |

These are search aids. Links may be references to existing discussions,
requests or responses. The Reports column counts URLs, including
duplicates across PRs and pre-existing tickets. A missing marker leaves
the question open. No external page, run or attachment is fetched.
