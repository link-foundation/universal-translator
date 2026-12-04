# Shorten native verification by compiler cost

[Issue 34](https://github.com/link-foundation/universal-translator/issues/34)
identifies compiler startup for Kotlin, Scala, C#, Groovy and Visual Basic
as two thirds of native verification's worker time. The issue offers three
alternatives rather than requiring all three. This change uses option 2:
split the CI job by target cost.

## Requirements and implementation

| Requirement                                                   | Implementation                                                                          | Verification                                                                                      |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Shorten the native check without dropping programs or targets | Parallel `jvm-dotnet` and `other` legs of `native-translation`                          | Both legs run the complete program inventory with `--require-all`; CI reports their elapsed times |
| Preserve common-library verification                          | Both legs also run `--common-library`                                                   | Partition regression covers ordinary and common-library targets; CLI test exercises both routes   |
| Preserve each program under test                              | Existing translators and per-file compilers remain in use                               | Existing native output/file comparisons and compiler failure handling                             |
| Keep newly added targets covered                              | `other` is derived from `extensions`, rather than a second workflow list                | Partition test checks every pair exactly once across groups and workers                           |
| Preserve release and failure gates                            | Existing job id and dependencies, distinct per-leg concurrency keys, `fail-fast: false` | Workflow regression and existing pipeline-status checks                                           |
| Keep focused examples and experiments covered                 | Run the existing focused step once, in `other`                                          | Workflow regression and its existing native CI step                                               |

The issue has no required sub-issues and no additional conversation requirements.

## Choice and tradeoffs

Batch compilation would require changing the packages of Kotlin programs and
the repeated Scala `Main` objects. Separate jobs preserve those independent
programs. A compiler server would require new lifecycle and toolchain handling.
The chosen split adds a second toolchain installation and common-library step,
as the issue anticipates. Both jobs use the existing toolchain caches. The
540-second budgets remain unchanged. The five costly targets still start one
compiler per program; this solution reduces elapsed CI time by running the two
groups on separate runners, rather than reducing total compiler CPU time.

Each group keeps the rotating per-task worker assignment from issue 18. The
default CLI invocation still checks all targets; explicit language names and
`--tasks`, `--translator`, `--jobs`, `--shard`, and `--require-all` compose with
`--target-group=jvm-dotnet|other`. Invalid group and target names fail explicitly.
`NATIVE_DEBUG=1` prints elapsed milliseconds for successful pairs, including
translation, compilation and execution, to help investigate future cost changes.

## Reproduce and verify

Before this change, the entire inventory shares one runner's CPU budget:

```sh
node examples/programs/verify-native.mjs --require-all
```

The CI job now runs these commands concurrently on separate runners, then
repeats each with `--common-library`:

```sh
node examples/programs/verify-native.mjs --require-all --target-group=jvm-dotnet
node examples/programs/verify-native.mjs --require-all --target-group=other
```

Focused local regression checks use mocked compilers and small inputs:

```sh
node --test --test-timeout=30000 js/tests/native-target-groups.test.js js/tests/native-shards.test.js js/tests/ci-timeouts.test.js js/tests/native-setup-scripts.test.js
```

The CLI regression starts two workers, checks all five costly targets for
the Hello World source variants in both routes, and injects a Kotlin compiler
failure to verify the parent process exits unsuccessfully. It also checks that
timing diagnostics are disabled by default and available when requested.

Baseline: main commit `67f21c65`,
[run 47328121560](https://github.com/link-foundation/universal-translator/actions/runs/47328121560),
reported 312 seconds for ordinary translations and 277 seconds for
common-library translations. Its native job passed, while its Rust suite reached
the existing 540-second budget. These timings are runner-dependent; the split
run's measurements are recorded in the pull request.
