# Controlled inputs for the four-language tasks

## Separating source generation from verification

At 15:34 UTC the four priority languages had 1,199 inputs each. Only 633
tasks had inputs in any of the 71 controlled profiles. The gap was exactly
the set of priority tasks. Adding independent sentences by copying translator
output would make a shared writer error invisible. Hand-authoring over
40,000 nearly identical texts would make the next change hard to review.

The [fixture reader](../../../experiments/issue-57-session/controlled-python.py)
uses Python's standard AST to read the separately authored Python programs.
It accepts the idioms in these examples and fails closed on unknown
statements. It compares helper definitions with expected syntax trees.
A [second step](../../../examples/rosetta/priority/controlled.mjs) fills the
public sentence patterns. Neither step uses the program translator to
generate the example. There are 566 [recipes](../../../examples/rosetta/priority/controlled.jsonl)
with a revision, a Python digest, the unlocalized slots and a digest over
all 71 rendered programs. These programs are independent of the JavaScript
reference and both translators. They share the Python algorithm and the
public vocabularies, so executing the results against expected behavior
remains necessary. The [commands](../../../examples/rosetta/priority.md#controlled-inputs)
print a page or check it in both directions.

## Failures found by running both directions

1. The [first English source pass](data/2026-12-21/batch251-red-all.log.gz)
   failed on 365 of 546 generated pages. Many failed when a Python
   interpolated string became a JavaScript template with another quoted
   expression in a field. In the [reproducer](data/2026-12-21/batch252-red.log.gz)
   line 11 reports an unclosed opening brace. The lexer lost track of the
   active delimiter. Both readers now track nested fields, quoted strings
   and comments. The [202 focused tests](data/2026-12-21/batch252-suite2.log.gz)
   include the regression. The fixture reader also preserves signed numeric
   literals and distinguishes a single conversion from a sequence of joins.
2. [Nine failures](data/2026-12-21/batch252-en.log.gz) remained in English
   when reading the independent sources and exercising generated text.
   [Line 11](data/2026-12-21/batch253-red.log.gz) compares a declaration
   and a while loop with a counting loop. The natural reader missed the
   normalization used for stable counters. It also let a changing end
   expression be evaluated on every iteration. Both readers now capture
   changing bounds in order. The [146 tests](data/2026-12-21/batch253b-suite.log.gz)
   passed, then [line 195 of the architecture check](data/2026-12-21/batch257b-sync.log.gz)
   caught imports from the formal layer into both natural readers. Sharing
   the rules in the meta layer restored the [842 checks](data/2026-12-21/batch258-sync.log.gz).
   Replaying pages 117, 250, 423, 475, 1557, 7936, 10013, 11965, 12316,
   12699, 14232 and 18712 passed [852 page and profile checks](data/2026-12-21/batch258-all.log.gz).
3. The other 20 pages include closures, callbacks, matrices and structured
   inputs. All [1,420 checks](data/2026-12-21/batch254c-all.log.gz) passed
   with private variable names, as did [all 566 in English](data/2026-12-21/batch254d-en.log.gz).
   Private names alone would lose the point of pages 6667 and 7361.
   [Escaping every mixed-case identifier](data/2026-12-21/batch255-names.log.gz)
   changed ordinary camel-case names into literals and failed 1,420
   comparisons on other pages. Escaping Unicode names and case collisions
   preserves the distinction on [both identifier pages](data/2026-12-21/batch258b-case.log.gz)
   in all profiles. [Mutation checks](data/2026-12-21/batch259-mutations.log.gz)
   also reject changes to the matrix stride, row escape, helper changes,
   effects in reordered arguments and unsupported statements.

## Hosted evidence and acceptance

At 8bf55c73 the [Bun log](data/2026-12-21/job-156884510626.log.gz) lines
10338–10340 records 5,430 passes and zero failures. The [Rust job](data/2026-12-21/job-156884510702.log.gz)
passed too. At ab495013 [Bun](data/2026-12-21/job-156894984739.log.gz) lines
10430–10433 records 5,437 passes and [Rust](data/2026-12-21/job-156894984896.log.gz)
finished successfully at 16:00 UTC. In the [draft log](data/2026-12-21/checks-50832308029.log.gz)
lines 589 and 787 record 596 absent, 564 incomplete and exit status 1.
The next push cancelled the direct checks at line 804. GitHub [could not
retrieve](data/2026-12-21/checks-50832308029.err.gz) job 156892878410.
These earlier results do not verify the new readers.

The [regeneration check](data/2026-12-21/batch259-build.log.gz) covers
40,186 independent inputs. Inventory expands one page at a time. The
[contract tests](data/2026-12-21/batch259-test.log.gz) guard against missing,
stale, duplicate and edited recipes. Native observations can be reused for
the same task, target, code and run, including input and filesystem settings.
Each engine still performs each semantic comparison. The priority shards
exercise both directions in the controlled profiles. Their results and
runtime budgets must be checked separately. The [inventory](data/2026-12-21/batch259-inventory.log.gz)
still exits 1 with 633 populated, 566 incomplete and 594 absent.
The remaining 48 textual profiles and both binary inputs are outstanding for
each priority page. The full gate and repository self-translation stay open.
