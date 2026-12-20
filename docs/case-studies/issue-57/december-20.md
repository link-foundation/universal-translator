# December 20 plan and evidence

[Issue 57](https://github.com/link-foundation/universal-translator/issues/57)
requires all tasks in all supported languages in [one PR](https://github.com/link-foundation/universal-translator/pull/58).
Keep the release gate red until both engines pass every required check.
There are no linked sub-issues. The [December 19 requirement map](december-19.md)
covers the first six requests. The [seventh request](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7879230367)
prioritizes Python, JavaScript, Rust and Go and asks for progress by language.

## Work plan

- [x] Read the issue and all discussions, compare the recovery patch,
      verify the base and identify failures by commit and log line.
- [ ] Fix checkout credential detection and distinguish unavailable live
      verification from a broken permalink. Test actual failures and controls.
- [ ] Quantify each language separately, including the four priority readers.
      Separate published source coverage, semantic readings, contract
      completeness and executed comparisons. Show gaps in the CLI and CI.
- [ ] Group the pinned task statements by behavior. Draft families in parallel
      with independent algorithms, test vectors and expected observations.
      Verify every task across all 123 textual profiles and both binary
      readers. Run both engines, recursive equivalence and native checks.
- [ ] Address shared parsing and generation failures first across the four
      languages, then verify every affected reader and writer. Keep the
      nested grammar conversions, substitutions, round trips, notices and
      upstream integration checks in scope. Verify whole modules and the
      entire repository through the meta language in both directions.
- [ ] Archive evidence, compare related implementations and upstream reports,
      reproduce unresolved failures and update this plan with verification.
      Check fresh CI, review findings, branch history and release metadata.

## Why change the order

The previous session added 32 contracts. At that rate the remaining
1,558 would take another 49 equally productive batches. A fixture count
alone cannot tell us whether the same language construct blocks hundreds
of published programs or just one. Sampling a convenient program for each
page can hide regressions in a second language. Track each language against
its own available source set and the entire catalog. Use the first failing
stage to select shared fixes. Keep the production comparison independent
of these diagnostics. Use hosted runners for compilers and full matrices.
