# Definitions and references in Links Notation

Every name in a document refers to a link. A named link with children
defines that ID for the entire document. Indentation groups links without
introducing a new namespace. Quoting an ID changes its spelling on disk
while preserving its identity. For example, `'rust'` and `rust` refer to
the same link.

In this example, `inventory`, `reader` and `writer` each have one definition.
The two anonymous links beginning with `implementations` point to the same
relation. Each connects a different pair of references.

```lino
inventory:
  reader:
    implementations
      javascript reader.js
      rust reader.rs
  writer:
    implementations
      javascript writer.js
      rust writer.rs
```

Adding a colon after each occurrence of `implementations` would try to
define that ID twice. This is a common error when importing data from
formats with local field names. A forest can parse and round-trip while
failing graph resolution. Keep the colon for a genuine declaration. Use
a bare reference as the head of an anonymous link for each use of a
relation. To define the relation itself, give it one declaration and let
the other occurrences refer to it.

## Check a file

```sh
node scripts/check-link-definitions.mjs parity.lino
node scripts/check-link-definitions.mjs
```

The second command checks every tracked `.lino` document independently
and runs during `npm run lint`. Add a new file to Git or pass its path.
The upstream lossless checker reports the file, one-based line and column,
the decoded ID and the first definition location. Each anonymous link has
its own identity. A leaf is a reference. Forward references, repeated references,
self-edges and cycles are allowed. The checker enforces uniqueness of
definitions. Specific readers check which terms must be defined and
which external references are permitted. See [ontology validation](ontology.md)
and [question expressions](questions.md).

## Implement a reader or writer

In JavaScript, use `relation(name, children)` to construct a link beginning
with a reference. Use `parseLinks` and `checkDefinitions` on raw input.
Use `readRelations` or Rust's `read_relations` only where the schema expects
reference-headed relations. This gives readers a common field view for
new and legacy records. Ordinary tuples, including grammar captures,
need their original ordering and grouping. Never serialize the projected
view as a forest of definitions.

## Document policy

The [upstream checker](https://github.com/link-foundation/links-notation/blob/main/docs/checking-documents.md)
runs once per entire document. The [project policy](../scripts/link-policy.mjs)
treats duplicate definitions and all six readability diagnostics as errors.
The following exceptions preserve encoded data.

- Grammar documents use percent-encoded UTF-8. The space in
  [the greeting fixture](../data/grammar-links.lino) must be written as
  `%20`. The grammar codec rejects an unescaped space, even in quotes.
- The NASM grammar and node types contain the literal string `%00`.
- Archived case studies keep grouped exports and Base64 identifiers.

The duplicate rule applies in all three cases. To inspect the graph in
JavaScript, call `resolveReferences(parseLinks(source))` using
`resolveReferences` from `links-notation`. A shared ID always resolves to the
same handle. See [the inventory regression](../js/tests/link-definitions.test.js)
and the [reference graph rules](https://github.com/link-foundation/links-notation/blob/main/docs/reference-graphs.md).
