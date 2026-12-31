# Requirements inherited by issue 99

On 2026-12-31 the GitHub closed-items query returned 88 records, including
39 pull requests. Each of the other 49 had a final closing event whose
closer was a merged pull request. There were **37 distinct closing PRs**
and **eight comments on the issues**. The last such merge was PR 91.
PR 101 also merged before this review, but was not the closer of any of
these issues. Open threads such as 83, 99 and 100 need separate tracking.

The [active checklist](../../../../../../../docs/REQUIREMENTS.md#ut-991-recheck-requirements-from-every-issue-closed-by-a-merge)
contains 67 checks keyed to these issues and one cross-cutting check for
historical delivery evidence. H21.2, for example, tracks the array-growth
request in the comment on issue 21. A merge proves which change closed an
issue. The evidence for a feature must also show what ran and what behavior
was observed. An unverified box does not imply that the entire feature is
absent.

## Source and method

[merges.jsonl](merges.jsonl) records the GitHub issue and closing PR numbers,
merge time and commit, REST close time, GraphQL closing event time, issue
comment IDs, checklist count and digest of the original wording. Times use UTC.
The two close timestamps can differ by up to two seconds. Matching on time
would be ambiguous, particularly for PR 82. The explicit closer resolves it.

The previous investigation already archived the [issue records](../../../../89/pulls/91/issues.jsonl.gz)
and [comment records](../../../../89/pulls/91/issues-comments.jsonl.gz).
Use the separate records for [89](../../../../89/pulls/91/issue-89.json),
[97](../../../../89/pulls/91/issue-97.json) and [98](../../../../89/pulls/91/issue-98.json)
and their corresponding comment arrays. All 49 titles, bodies and eight
comment texts match the fresh API data. The digest is SHA-256 of UTF-8
JavaScript JSON.stringify applied to an array of title, body and successive
comment bodies ordered by numeric ID. Null bodies for 75 and 76 are deliberate.
Their titles and comments carry requirements.

To inspect exact wording offline in a full checkout, run these commands.

```sh
node scripts/check-active-requirements.mjs --issue=21
node scripts/check-active-requirements.mjs --parity
```

For a fresh comparison, paginate the two REST collections. Keep issue records
without a pull_request field and match comments by their complete issue URL.
The comment query returned 322 records across four pages before filtering.
PR discussions, inline reviews and unrelated open issues are outside that
eight-comment count. The wider [prior discussion index](../../../../89/pulls/91/README.md)
and [inherited acceptance inventory](../../../../../../../docs/case-studies/issue-16/REQUIREMENTS.md)
retain review-specific follow-ups.

```sh
repo=link-foundation/universal-translator
gh api --paginate --slurp "repos/$repo/issues?state=closed&per_page=100"
gh api --paginate --slurp "repos/$repo/issues/comments?per_page=100"
gh api graphql -F number=21 -f query='
query($number:Int!) {
  repository(owner:"link-foundation", name:"universal-translator") {
    issue(number:$number) {
      timelineItems(last:1, itemTypes:[CLOSED_EVENT]) {
        nodes {
          ... on ClosedEvent {
            createdAt
            closer {
              __typename
              ... on PullRequest { number mergedAt mergeCommit { oid } }
            }
          }
        }
      }
    }
  }
}'
```

Repeat the last query for each issue or batch the issue fields with aliases.
Check the returned PR number and merge time against the REST PR records.
Preserve the snapshot when reviewing later issues so its scope remains clear.

## Review decisions

- Issues 1–16 already have detailed historical inventories. Recheck their
  evidence, including superseded instructions such as the package scope
  in issue 2 and the later default editor decision.
- Issue 18 proposed an 80% Rosetta milestone. Issues 57 and 99 require
  complete coverage. Issue 71's earlier temporary warning policy cannot
  justify a passing release with missing tasks.
- Issues 20–30 allowed some documented refusals. A declared refusal can
  explain a limitation and still fail the later parity requirement in 89.
- The comments on 76, 77, 97 and 98 expand the scope to additional languages,
  regular expressions in every programming language and configurable macro
  strategies. The reply on 78 acknowledges the report without adding a test.
- The original check validated group IDs and checkbox syntax. A whole issue
  could disappear from a surviving group. The validator now checks every
  historical item ID and rejects duplicates, missing records and checked
  rows without an `[Evidence](relative-path)` link to a nonempty local file.
  The full release parity job additionally checks the archived source
  digests and fails on unfinished groups. Sparse structural jobs need no
  compressed files. A reviewer must inspect linked tests and observed
  results before closing each item. A file's existence cannot prove semantics.

## Closing events

| Merge date | PR | Issue | Checks | Issue comments |
| --- | --- | --- | --- | --- |
| 2026-11-16 | [3](https://github.com/link-foundation/universal-translator/pull/3) | [2](https://github.com/link-foundation/universal-translator/issues/2) Rename @link-foundation/example-package-name to universal-translator before first publish | H2.1–2 | — |
| 2026-11-25 | [5](https://github.com/link-foundation/universal-translator/pull/5) | [1](https://github.com/link-foundation/universal-translator/issues/1) A tool to do translation between languages | H1.1–4 | — |
| 2026-11-25 | [9](https://github.com/link-foundation/universal-translator/pull/9) | [8](https://github.com/link-foundation/universal-translator/issues/8) Better translation quality | H8.1–2 | — |
| 2026-11-25 | [7](https://github.com/link-foundation/universal-translator/pull/7) | [6](https://github.com/link-foundation/universal-translator/issues/6) Fixes and improvements | H6.1–3 | — |
| 2026-11-25 | [11](https://github.com/link-foundation/universal-translator/pull/11) | [10](https://github.com/link-foundation/universal-translator/issues/10) Check for all false positives, false negatives, warnings and errors in CI/CD and fix them all | H10.1 | — |
| 2026-11-25 | [13](https://github.com/link-foundation/universal-translator/pull/13) | [12](https://github.com/link-foundation/universal-translator/issues/12) Improve and polish the UI/UX and the entire codebase | H12.1–2 | — |
| 2026-11-26 | [15](https://github.com/link-foundation/universal-translator/pull/15) | [14](https://github.com/link-foundation/universal-translator/issues/14) CST must be by default, that means whitespace should be preserved as close as possible in translation and other fixes and improvements | H14.1–2 | — |
| 2026-12-01 | [17](https://github.com/link-foundation/universal-translator/pull/17) | [16](https://github.com/link-foundation/universal-translator/issues/16) Fixes and improvements | H16.1–3 | — |
| 2026-12-02 | [19](https://github.com/link-foundation/universal-translator/pull/19) | [18](https://github.com/link-foundation/universal-translator/issues/18) Plan real, perfect solution, while implementing full architecture redesign | H18.1–2 | — |
| 2026-12-02 | [35](https://github.com/link-foundation/universal-translator/pull/35) | [25](https://github.com/link-foundation/universal-translator/issues/25) Rust writer spells a text built at run time as &str | H25.1 | — |
| 2026-12-02 | [36](https://github.com/link-foundation/universal-translator/pull/36) | [23](https://github.com/link-foundation/universal-translator/issues/23) Shortest round-trip printing of reals in Fortran, Pascal, Ada and Lean | H23.1 | — |
| 2026-12-02 | [37](https://github.com/link-foundation/universal-translator/pull/37) | [20](https://github.com/link-foundation/universal-translator/issues/20) Function values, closures and higher-order functions in the meta language | H20.1 | — |
| 2026-12-02 | [38](https://github.com/link-foundation/universal-translator/pull/38) | [21](https://github.com/link-foundation/universal-translator/issues/21) Records, maps, stacks and queues in whole programs | H21.1–2 | [7327447466](https://github.com/link-foundation/universal-translator/issues/21#issuecomment-7327447466) |
| 2026-12-02 | [40](https://github.com/link-foundation/universal-translator/pull/40) | [24](https://github.com/link-foundation/universal-translator/issues/24) Text built outside a print in C, Objective-C, Pascal, Fortran, Ada and Zig | H24.1 | — |
| 2026-12-02 | [39](https://github.com/link-foundation/universal-translator/pull/39) | [22](https://github.com/link-foundation/universal-translator/issues/22) Real numbers in machine targets, Bash and Rocq | H22.1 | — |
| 2026-12-02 | [41](https://github.com/link-foundation/universal-translator/pull/41) | [26](https://github.com/link-foundation/universal-translator/issues/26) Text length, indexing, characters and comparison in every target | H26.1 | — |
| 2026-12-02 | [42](https://github.com/link-foundation/universal-translator/pull/42) | [27](https://github.com/link-foundation/universal-translator/issues/27) Reading input, files and command-line arguments | H27.1 | — |
| 2026-12-03 | [45](https://github.com/link-foundation/universal-translator/pull/45) | [30](https://github.com/link-foundation/universal-translator/issues/30) Classes, objects, threads and networking through the common library | H30.1 | — |
| 2026-12-03 | [43](https://github.com/link-foundation/universal-translator/pull/43) | [28](https://github.com/link-foundation/universal-translator/issues/28) Resolve library members by the ontology instead of refusing unknown members | H28.1 | — |
| 2026-12-03 | [44](https://github.com/link-foundation/universal-translator/pull/44) | [29](https://github.com/link-foundation/universal-translator/issues/29) Declare every refusal in support.lino (queries, records, native entry) | H29.1 | — |
| 2026-12-03 | [46](https://github.com/link-foundation/universal-translator/pull/46) | [31](https://github.com/link-foundation/universal-translator/issues/31) Translate full programming-language grammars into the grammar and ontology data | H31.1 | — |
| 2026-12-04 | [47](https://github.com/link-foundation/universal-translator/pull/47) | [32](https://github.com/link-foundation/universal-translator/issues/32) Translate the JavaScript engine to Rust with the translator itself | H32.1 | — |
| 2026-12-04 | [49](https://github.com/link-foundation/universal-translator/pull/49) | [34](https://github.com/link-foundation/universal-translator/issues/34) Shorten the native check: one compiler process per program for the JVM and .NET targets takes two thirds of its time | H34.1 | — |
| 2026-12-04 | [48](https://github.com/link-foundation/universal-translator/pull/48) | [33](https://github.com/link-foundation/universal-translator/issues/33) Keep multi-language repositories in sync with a parity contract | H33.1 | — |
| 2026-12-04 | [51](https://github.com/link-foundation/universal-translator/pull/51) | [50](https://github.com/link-foundation/universal-translator/issues/50) It should be impossible to have hardcoded templates in our repository | H50.1 | — |
| 2026-12-04 | [60](https://github.com/link-foundation/universal-translator/pull/60) | [52](https://github.com/link-foundation/universal-translator/issues/52) Translation issue: auto → rust | H52.1 | — |
| 2026-12-04 | [63](https://github.com/link-foundation/universal-translator/pull/63) | [53](https://github.com/link-foundation/universal-translator/issues/53) Translation issue: lean → rust | H53.1 | — |
| 2026-12-05 | [64](https://github.com/link-foundation/universal-translator/pull/64) | [59](https://github.com/link-foundation/universal-translator/issues/59) We must disable windows and macos tests, so we can iterate in our CI/CD faster and make our CI/CD even smarted | H59.1 | — |
| 2026-12-05 | [62](https://github.com/link-foundation/universal-translator/pull/62) | [54](https://github.com/link-foundation/universal-translator/issues/54) Translation issue: english → python | H54.1 | — |
| 2026-12-05 | [61](https://github.com/link-foundation/universal-translator/pull/61) | [55](https://github.com/link-foundation/universal-translator/issues/55) Translation issue: auto → python | H55.1 | — |
| 2026-12-21 | [58](https://github.com/link-foundation/universal-translator/pull/58) | [57](https://github.com/link-foundation/universal-translator/issues/57) We need to support all Rosetta code tasks | H57.1 | — |
| 2026-12-22 | [68](https://github.com/link-foundation/universal-translator/pull/68) | [56](https://github.com/link-foundation/universal-translator/issues/56) Translation issue: python → c | H56.1–2 | [7925118197](https://github.com/link-foundation/universal-translator/issues/56#issuecomment-7925118197) |
| 2026-12-22 | [68](https://github.com/link-foundation/universal-translator/pull/68) | [65](https://github.com/link-foundation/universal-translator/issues/65) Translation to Python failed with lots of errors | H65.1 | — |
| 2026-12-22 | [70](https://github.com/link-foundation/universal-translator/pull/70) | [69](https://github.com/link-foundation/universal-translator/issues/69) CI/CD is green but there is no deployment to GitHub Pages and better UI/UX | H69.1 | — |
| 2026-12-22 | [72](https://github.com/link-foundation/universal-translator/pull/72) | [71](https://github.com/link-foundation/universal-translator/issues/71) Fix CI/CD so we have release produced | H71.1 | — |
| 2026-12-22 | [73](https://github.com/link-foundation/universal-translator/pull/73) | [67](https://github.com/link-foundation/universal-translator/issues/67) Make sure we support all the best ideas, but only if they are better from our old repositories and other UI/UX and quality improvements  | H67.1–3 | — |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [66](https://github.com/link-foundation/universal-translator/issues/66) We need to support translating questions to any language | H66.1–2 | — |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [75](https://github.com/link-foundation/universal-translator/issues/75) Need a doumentation on main site for install and use | H75.1 | [7986974940](https://github.com/link-foundation/universal-translator/issues/75#issuecomment-7986974940) |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [76](https://github.com/link-foundation/universal-translator/issues/76) Support elixir and crystal language | H76.1 | [7997872596](https://github.com/link-foundation/universal-translator/issues/76#issuecomment-7997872596) |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [77](https://github.com/link-foundation/universal-translator/issues/77) Support blood programming language | H77.1 | [8068083204](https://github.com/link-foundation/universal-translator/issues/77#issuecomment-8068083204) |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [78](https://github.com/link-foundation/universal-translator/issues/78) Unable to translate C->CPP | H78.1 | [7999010173](https://github.com/link-foundation/universal-translator/issues/78#issuecomment-7999010173) |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [79](https://github.com/link-foundation/universal-translator/issues/79) Translation bugs | H79.1–2 | — |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [80](https://github.com/link-foundation/universal-translator/issues/80) UI/UX improvements | H80.1 | — |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [81](https://github.com/link-foundation/universal-translator/issues/81) We need fixes and improvements | H81.1 | — |
| 2026-12-26 | [82](https://github.com/link-foundation/universal-translator/pull/82) | [85](https://github.com/link-foundation/universal-translator/issues/85) Guard the inventory migration with whole-document LiNo checks | H85.1 | — |
| 2026-12-30 | [91](https://github.com/link-foundation/universal-translator/pull/91) | [88](https://github.com/link-foundation/universal-translator/issues/88) Our translator must be production ready, not fake | H88.1 | — |
| 2026-12-30 | [91](https://github.com/link-foundation/universal-translator/pull/91) | [89](https://github.com/link-foundation/universal-translator/issues/89) Ensure all languages full parity | H89.1 | — |
| 2026-12-30 | [91](https://github.com/link-foundation/universal-translator/pull/91) | [97](https://github.com/link-foundation/universal-translator/issues/97) Support TypeScript regex literals in Elixir translations | H97.1 | [8124649186](https://github.com/link-foundation/universal-translator/issues/97#issuecomment-8124649186) |
| 2026-12-30 | [91](https://github.com/link-foundation/universal-translator/pull/91) | [98](https://github.com/link-foundation/universal-translator/issues/98) Cant translate macros C->CPP | H98.1 | [8163030360](https://github.com/link-foundation/universal-translator/issues/98#issuecomment-8163030360) |
