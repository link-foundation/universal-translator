# December 19 work plan and retrospective

The acceptance criterion for [issue 57](https://github.com/link-foundation/universal-translator/issues/57)
is complete recursive understanding and behavioral verification for every
task, language and supported edition in both engines. Keep [PR 58](https://github.com/link-foundation/universal-translator/pull/58)
unmerged until the whole matrix passes. There are no linked sub-issues,
issue comments, inline reviews or submitted reviews at the start of this check.

## Why progress stalled

At 34d387fd the 727 commits since main populated 203 of 1,793 contracts.
Individual scanner fixes repeatedly exercised the same small sample while
1,590 tasks still lacked programs and oracles. The inventory failure prevents
the native shards from exercising even the populated tasks. An interrupted
Rocq change then introduced three failing tests. Replaying all changes from
the older recovery branch would overwrite later fixes.

## Work and evidence required in this PR

- [ ] Compare recovery by file, reproduce the Rocq failure, test positive
      and negative CST examples, regenerate parity and verify both inventories.
- [ ] Bulk draft task families from pinned specifications. Require independent
      algorithms and expected results. Exercise original, translated and recovered
      programs, binary input and recursive ontology equivalence in both engines.
- [ ] Inventory external sources, remove bundled upstream originals where
      reproducible acquisition is possible and retain provenance and required
      notices. Use nested Links, common terminology, grammar substitutions,
      and round trips for each supported language. Check the meta-language
      and meta-ontology integration and upstream reports.
- [ ] Audit both directions of repository JavaScript and Rust translation,
      preserving source behavior through the shared meta language.
- [ ] Separate CI feedback on implemented tasks from the mandatory complete
      inventory and execution gates. Show a single progress bar, exact missing
      cases and reproducible failures. Keep release and merge blocked on gaps.
- [ ] Preserve logs, analyses, test commands, comparison data and external
      reproductions here. Compare results with the latest head, review the
      full change, verify main ancestry and address review findings.

Run independent grammar, source acquisition and contract work concurrently.
Run focused checks locally and use CI for memory-intensive validation.
For each failure, group by the earliest failing stage and shared feature,
then replay that group across all affected tasks before claiming coverage.
