# Inherited scope at issue 104

[All merges and review links](index.md) · [Screenshot audit](screenshots.md) ·
[Offline records](threads.jsonl.gz) · [Active checklist](../../../../../../../docs/REQUIREMENTS.md)

The January 1, 2027 snapshot contains **40 merged PRs**, their 335
conversation comments, 18 review submissions and 27 inline comments,
plus **53 merge-closed issues** and their ten comments. Review submissions
include empty bodies. Some conversation entries are automated run reports.
The counts refer to records, not separate feature requests.

The [previous inventory](../../../../99/pulls/102/history/README.md) covers
49 of those issues. All 49 closing PR numbers, merge commits and SHA-256
digests of titles, bodies and comments still match. Of the 40 PRs, 38
were final closers. Include [the scoped package rename](https://github.com/link-foundation/universal-translator/pull/4)
and [Nix packaging](https://github.com/link-foundation/universal-translator/pull/101)
even though neither was a final closer. A reference in a description
can precede actual closure by a later PR.

## Why the release policy changed

1. [PR 68](https://github.com/link-foundation/universal-translator/pull/68#issuecomment-7935649247)
   allowed a temporary inventory warning to permit releases.
2. [PR 91](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8115874753)
   required incomplete inventory and parity to fail visibly again. Its
   [later clarification](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8159456778)
   separated translation from native verification. In ordinary CI, run
   both translator implementations without requiring target compilers.
   Missing translation remains a failure. Make native execution and
   output comparison explicitly selectable.
3. [PR 102](https://github.com/link-foundation/universal-translator/pull/102)
   merged on January 1 at 13:03 UTC while checks ran. The description
   reports 868 incomplete contracts and 62 open parity requirements at
   `1bb98d6a9`. Its [intermediate policy](https://github.com/link-foundation/universal-translator/commit/3a754a44f4f4a05615eb9e534c4bbadd9964fb7a)
   still fed both reports into Pipeline Status. Those counts describe
   that revision only. The successful Nix and app jobs did not establish
   end-to-end publication.
4. [Issue 104](https://github.com/link-foundation/universal-translator/issues/104)
   requires independent outcomes. Exercise a failing completeness report
   alongside successful release smoke tests and then invert the outcomes.
   Verify the library, CLI, API, Docker and app checks protect publication
   and that neither skipped nor failed completeness jobs prevent npm,
   GitHub Releases or Pages. Check the actual published identities.

## Additions after the previous issue inventory

All four had a final GitHub ClosedEvent naming PR 102. The original
H99.1 in the merge inventory was a cross-cutting evidence audit, so it
did not account for issue 99's own editor requirements.

- [83](https://github.com/link-foundation/universal-translator/issues/83)
  expands the historical 1,758-task baseline to every task and supported
  language. Use UT-57.1 for reviewed behavioral coverage, including
  live membership and drafts. Count independent originals, round trips
  and executed comparisons separately.
- [99](https://github.com/link-foundation/universal-translator/issues/99)
  requires many-to-many mappings, implicit declarations, mapped string
  data, per-symbol selection with distinct context contrast, custom
  highlighting and contextual language names. Recheck every random
  example. Test immediate switching during execution, startup labels,
  repeat-load caching, shrinking panes and matching release versions.
  Check relative layout, folded functions including main, whitespace
  exceptions, inherited code styles and naming rules across languages.
  Use the [original replays](../../../../99/pulls/102/README.md) and
  [follow-up evidence](../../../../99/pulls/102/follow-up.md) alongside
  the [screenshots](screenshots.md). Selected examples cannot establish
  language-wide behavior.
- [100](https://github.com/link-foundation/universal-translator/issues/100)
  and its [follow-up](https://github.com/link-foundation/universal-translator/issues/100#issuecomment-8220800654)
  require a pinned offline build, wrapped CLI, usable contributor shell
  and documented installation. [PR 101](https://github.com/link-foundation/universal-translator/pull/101)
  records four evaluated systems and build, run and develop checks on
  x86-64 Linux. Other platform execution remains unverified by that run.
- [103](https://github.com/link-foundation/universal-translator/issues/103)
  was [added explicitly](https://github.com/link-foundation/universal-translator/pull/102#issuecomment-8252388355).
  The [API documentation](../../../../../../../docs/api.md) distinguishes
  the published 0.33.0 reader from the same-version Git revision.
  Validate the first published build supporting indented groups and
  parsed, generalized and adapted rules against the [corrected call](https://github.com/link-foundation/universal-translator/issues/103#issuecomment-8249189149).
  Confirm `print("hi", end="")` before recommending the Anygram guard be removed.

## Conditions found in PR discussions

These refine the H rows. Track them when assessing completion even
where the issue title or an earlier test described a narrower scope.

| Area | Acceptance test and source |
| --- | --- |
| H1, H6, H8 | Reparse and re-emit each [original solution](https://github.com/link-foundation/universal-translator/pull/5#issuecomment-7106301969), starting with JavaScript and Rust in both directions. Inspect [shared helpers](https://github.com/link-foundation/universal-translator/pull/5#issuecomment-7131215220) for whole task implementations, prefer indented data definitions and exercise fragments independently. |
| H1, H14, H16 | Combine the [top 50 programming languages](https://github.com/link-foundation/universal-translator/pull/5#issuecomment-7092772656) with [at least 30 natural languages](https://github.com/link-foundation/universal-translator/pull/5#issuecomment-7145130071), Lean, Rocq, semantic primes and the named controlled language standards. Check natural-to-formal and reverse paths on algorithm bodies. |
| H10, H16, H99 | Check [source organization and test coverage](https://github.com/link-foundation/universal-translator/pull/5#issuecomment-7146732093), [recovery, tracker rollover, decomposition and default wrapping](https://github.com/link-foundation/universal-translator/pull/17#issuecomment-7224705483) and [missed upstream reports](https://github.com/link-foundation/universal-translator/pull/17#issuecomment-7291172775). Compare each historical failure with its reproduction and linked report. |
| H31, H32, H50 | Test [automatic self-translation in both directions](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7763469256), PEG, ANTLR and Tree-sitter conversion, CST round trips and Meta Language use of Meta Ontology. Check [substitution-based merging](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7778637854) and [source provenance](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7856480077). Keep upstream originals external and audit license obligations independently of notation. |
| H57 | Automate conformance checks and verify the [single CLI progress bar and readable summary](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7825274938) distinguish completed, incomplete and untested tasks. Report [progress by language](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7879230367), including Python, JavaScript, Rust and Go. |
| H66, H77, H81, H85 | Check [recursive definitions and indented parity data](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8077518609), [references versus repeated definitions](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8077977517), [locked landing pages for every language, dependency updates and upstream workarounds](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8095766705). |
| H88, H89 | Test [real Rattle support](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8163007538) against the [specific feedback](screenshots.md). Verify [staged rules](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8115874753) on parsed, generalized and adapted meanings, the generalized CST default and extensible text hooks. |

The [PR 91 review](https://github.com/link-foundation/universal-translator/pull/91#pullrequestreview-6517497921)
reported 419 refusals on an older revision. The final description reports
zero on 48 reference programs and nine resolved threads. Retain the
[indexed inline examples](index.md) as regression cases for ready PRs
with grammar changes, wide Java collection elements, C NUL ordering,
C and Objective-C absolute values, C# member naming, Rust mapping
variants, reference file content and both Agda scanner findings.
The remaining inline records include earlier CodeQL findings and replies.
A resolved thread alone cannot establish present-day conformance.

## Offline replay

Each gzip line expands to a REST issue or merged PR with its conversation.
Issues include the final GraphQL closing event. PRs include review and
inline arrays. Match comments by full API URL. The capture retains the
original text, dates, authors and links, including links to external logs.
It does not mirror every external link or reconstruct edits to older texts.

From the repository root, inspect one thread or refresh the snapshot.

```sh
python3 experiments/issue-104/history.py 91
python3 experiments/issue-104/history.py --refresh
```

Refresh uses authenticated paginated GitHub REST and GraphQL calls.
It can include later edits to old records. Reconcile any changed counts
with the [index](index.md) before replacing historical evidence.
