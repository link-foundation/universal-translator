# Turning a question into executable code

[Issue 66](https://github.com/link-foundation/universal-translator/issues/66) ·
[Pull request 82](https://github.com/link-foundation/universal-translator/pull/82) ·
[User guide](../../../../../../docs/questions.md)

“Which CPU your machine has?” leaves two decisions open. Whose machine should
supply the answer, and which interface can provide it? An application holding
an inventory needs a field of an existing record. A program running on the
target machine may instead need a system call. These are different functions
with different inputs. The intermediate representation has to preserve that
distinction even when both functions return the same string.

## Evidence and timeline

- 2026-12-11. The [request](issue-66.json) supplied CPU and GPU examples.
  The recorded [comments](issue-66-comments.json) and [subissues](issue-66-subs.json)
  were empty. [Earlier work](../../../../../../docs/case-studies/issue-16/QUESTIONS.md)
  handled reflection on source programs. A source symbol's documentation
  cannot establish the value of a field in a running application. Existing
  collection queries also require a collection and a projection.
- 2026-12-24. [Issue 81](https://github.com/link-foundation/universal-translator/issues/81)
  grouped this change with language and editor work for one PR.
- 2026-12-25, 21:34–21:40 UTC. Commits `338223d62` and `43cada020` introduced
  a shared lookup model and target rules in JavaScript and Rust. `f68c3e1bc`
  added evidence collection and experiments. `842eff95d` connected dialects
  and API selection to ordinary translation.
- 21:42–21:45 UTC. `377fb8192` connected trusted discovery to the live API.
  `7b2b9cbd5` documented the contracts. `e4f5b7cce` preserved explicit
  bindings in reverse translation. `94ecc3db9` added a repeatable comparison
  of generated SQL, Python and JavaScript with independent results.

## Requirements and implementation choices

1. **Generate an answering function for every registered language.**
   Parse the two example questions as `machine.cpu` and `machine.gpu`.
   Represent each as a `Question` with aspect `lookup`. Render a native
   function, a model projection, a host getter or a controlled description
   according to the target. An invented hardware library per target would
   leave dependencies unspecified. The [shared expressions](../../../../../../data/translation/questions.lino)
   make host requirements explicit. Model parameters and no-argument reads
   both occur in the test fixtures.
2. **Return a more informative natural-language explanation.**
   Recognize the complete emitted body and report the input, interface and
   result in English. A match on the name alone would misdescribe modified
   code. Regression tests change the body and check that recognition fails.
3. **Choose a simple implementation using target context.**
   Prefer a known native binding, then a portable model. The [binding catalog](../../../../../../data/translation/questions.lino)
   records the available implementations. For example, [Node's CPU API](https://nodejs.org/api/os.html#oscpus)
   already provides model names. Some targets use [Linux procfs](https://www.kernel.org/doc/html/latest/filesystems/proc.html).
   This preference avoids unnecessary dependencies. It cannot prove a
   globally shortest algorithm or infer installed packages on another machine.
4. **Support virtual models and standard query settings.**
   Use the same two identifiers for object reads, SQL, [LINQ](https://learn.microsoft.com/en-us/dotnet/csharp/linq/get-started/query-expression-basics),
   [GraphQL](https://graphql.org/learn/queries/), [JSONPath](https://www.rfc-editor.org/rfc/rfc9535.html),
   [yq](https://mikefarah.gitbook.io/yq/operators/traverse-read), [XPath](https://www.w3.org/TR/xpath-31/)
   and [Links Notation queries](https://github.com/link-foundation/link-cli/blob/main/docs/HOW-IT-WORKS.md).
   yq is a specific implementation choice for YAML. A projection is enough
   for these questions. Joins, schema discovery and general query evaluation
   fall outside this adapter. Each dialect keeps its own result cardinality.
5. **Cover OS, firmware, drivers, programs and web services.**
   Select a binding explicitly or use the default. Firmware uses the Linux
   [BIOS version attribute](https://github.com/torvalds/linux/blob/master/drivers/firmware/dmi-id.c).
   GPU names use [NVIDIA's utility](https://docs.nvidia.com/deploy/nvidia-smi/).
   Program bindings can read the runtime version or call a supplied getter.
   Web bindings receive a trusted URL and project a JSON response. Unsupported
   explicit choices fail. Translation performs no device reads.
6. **Expand missing context from public sources and relevant passages.**
   A trusted JavaScript caller supplies examples or an independent verifier
   and, if desired, approved public search terms. Try local evidence first,
   then [GitHub](https://docs.github.com/en/rest/search/search#search-issues-and-pull-requests),
   [answered Stack Overflow questions](https://api.stackexchange.com/docs/advanced-search),
   [their answers](https://api.stackexchange.com/docs/answers-on-questions)
   and npm metadata. Extract short property accesses and known signatures.
   Rank by relevance, votes and acceptance. Collapse duplicate paths before
   testing. This keeps private examples out of queries and prevents arbitrary
   client requests from initiating public searches.
7. **Formalize, simplify and verify each proposed algorithm.**
   [Formal AI](https://github.com/link-assistant/formal-ai/blob/main/rust/src/knowledge.rs)
   informed the separation of evidence from the selected fact. Reduce each
   proposal to a known binding and generate code locally. Require a reverse
   translation plus an example comparison or trusted experiment. A highly
   voted incorrect battery field loses to a lower-ranked correct one in the
   tests. Failure returns an attempt history. Retrieved code never runs.
   The live path checks the worker's final output against the verified text.
   Rust can reuse the resulting field through the shared translation model.
8. **Keep the investigation, implementation and experiments together.**
   This directory records the source request, [research index](research.txt.gz)
   and [verification logs](verification.txt.gz) in the same PR. The index
   includes documentation checks and matched filenames from searches in
   link-foundation and link-assistant/formal-ai.

## What ran

Run from the repository root with dependencies installed.

```sh
node --test --test-concurrency=1 js/tests/{lookup-questions,question-discovery}.test.js
bun test js/tests/{lookup-questions,question-discovery}.test.js
deno test -A --cached-only --node-modules-dir=manual --no-check js/tests/{lookup-questions,question-discovery}.test.js
node --test --test-concurrency=1 js/tests/{queries,questions,live-api}.test.js
node experiments/issue-81/verify-questions.mjs
node experiments/issue-81/verify-questions.mjs --public --skip-stack
```

All 14 focused tests passed on each runtime. Deno ran without type checking
because the offline type cache was incomplete. All 40 related Node regression
tests passed. The focused set exercises all registered targets through
round trips. It executes selected JavaScript and Python bindings on fixtures.
This does not establish native compilation for every target. Rust builds
were outside this focused run.

The [experiment](../../../../../../experiments/issue-81/verify-questions.mjs)
used different CPU and GPU values. SQLite and Python both returned `alpha`
for CPU. Public discovery found [a GitHub discussion](https://github.com/aws/aws-emulator/issues/801)
containing evidence for `program.version`. The built-in JavaScript function
returned the interpreter's actual version. The Stack Exchange service had
rate-limited requests, so the public run skipped it. Controlled responses
exercise answer ranking and backoff. Future public results can differ.

A single successful fixture can leave two fields indistinguishable. Supply
multiple independent examples with different values. Unknown questions
still require evidence that maps to a supported selector or known API.
Arbitrary natural language understanding, unknown device protocols and
automatic installation of dependencies remain outside this design.

## Follow-up on recursive definitions

The [December 25 review](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8077518609)
asked for nested references and algorithms driven by their definitions.
The first implementation stored complete function bodies and used separate
reader logic for English hardware questions. Changing a field access meant
editing the same spelling in several places. Moving those strings unchanged
to Links Notation would have retained that duplication.

Commit `371f170a0` decomposed the old catalogs into one graph. Shared names,
parameters, projections, calls, checks and returns reference each other.
The root concept of each definition resolves in the meta ontology.
Read and write operations traverse a graph of the same productions.
Rust expands it into terminal streams once. JavaScript visits the shared
nodes directly. Ordered choice and sequence define an independent finite
input grammar. Recursive references must terminate. Discovery signals and
interface selection also come from the graph.

The migration compared 106 emitted expressions against the two former
catalogs along with all titles and descriptions. All matched exactly.
The [new tests](../../../../../../js/tests/question-graph.test.js) inject
missing links, cycles, unknown ontology nodes, incorrect slots, unknown
bindings and a new synonym. They check all 304 device phrasings and
shared web response handling. All 18 focused tests passed on Node, Bun and
Deno using the previous offline options. See the [migration and runtime
logs](graph-verification.txt.gz). The generator also checks that automatic
indentation preserves the parsed links. Rust has corresponding unit tests
and passed formatting checks. The recorded local run excludes Rust builds.

Language-specific lexical terminals and API spellings remain necessary.
The graph covers lookup questions and their projections. It cannot infer
an unknown protocol from a name alone.
