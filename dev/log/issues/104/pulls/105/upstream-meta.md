# Meta Language and Meta Ontology, 2027-01-01

## UT-16.18.1

[Meta Language PR 251](https://github.com/link-foundation/meta-language/pull/251)
closed issue 230 on December 29. It transfers the tested Tree-sitter binaries
to the publisher after v3.3.0 failed during provisioning. The [v3.5.1
JavaScript run](https://github.com/link-foundation/meta-language/actions/runs/52839117483)
on December 30 passed its package job. The [publisher](https://github.com/link-foundation/meta-language/actions/runs/52839117483/job/163593723170)
then failed at 21:49:31 UTC when npm rejected the trusted publisher OIDC
exchange with HTTP 404. The [error excerpt](meta-language-exchange.txt)
does not establish which registry account setting caused the refusal.

On January 1 the [registry response](meta-language-registry.json) still listed
only 0.46.0. Its modification date was June 28. Both exact version queries
with `npm view --prefer-online` and direct tarball GET requests for 1.0.0 and
3.5.1 [returned 404](meta-language-npm.txt). No standalone 1.0.0 package
could be installed. Keep the digest-checked grammar until an installable
package passes grammar, program and browser compatibility checks. Upstream
maintainers can check the npm trusted publisher repository and workflow
configuration, retry the tagged publisher and inspect the installed artifact.
[Issue 285](https://github.com/link-foundation/meta-language/issues/285)
reports the new exchange failure with reproduction and recovery steps.
[Issue 252](https://github.com/link-foundation/meta-language/issues/252)
remains open for remerged lexer scopes. Retain scope qualification in Rust.

## H50.1

- [Meta Ontology PR 26](https://github.com/link-foundation/meta-ontology/pull/26)
  added release archives on December 4. The npm kernel lookup still
  [returned 404](meta-ontology-npm.txt). The [v0.22.0 release](https://github.com/link-foundation/meta-ontology/releases/tag/v0.22.0)
  supplies an alternative. Downloading its tarball and running
  `sha256sum -c SHA256SUMS` [verified the archive](meta-ontology-artifact.txt).
  It contains the WASM kernel and bootstrap networks. The translator still
  uses its local ontology implementation.
- [Meta Ontology PR 34](https://github.com/link-foundation/meta-ontology/pull/34)
  added structural definition traversal and missing-target diagnostics on
  December 25. [Meta Language PR 281](https://github.com/link-foundation/meta-language/pull/281)
  added reference composition for statehood syntax on December 27. Those
  examples provide comparison cases for local recursive bindings, repeated
  references and error handling. They do not demonstrate full translator coverage.
- The Rust manifest pins Meta Language 3.2.1. JavaScript retains the
  [download and patch procedure](../../../../../../vendor/meta-language-grammar/README.md).
  `node scripts/update-meta-grammar.mjs --check` verified all 201 files.
  [Focused Bun tests](meta-language-check.txt) passed for definition mapping,
  link definitions, definitions, natural definitions and wordings (71 tests)
  and dependency hydration (12 tests). The tests include mutual recursion,
  invalid references, download recovery and checksum rejection. This sample
  leaves a full audit of hardcoded spellings across all targets open.
