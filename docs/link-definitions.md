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
The checker walks the raw parser output and reports the file and both
paths, including zero-based child indices. An anonymous link has its own
identity. A leaf is a reference. Forward references, repeated references,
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

The local checker follows the [Links Notation reference graph rules](https://github.com/link-foundation/links-notation/blob/main/docs/reference-graphs.md).
It works with this project's pinned parser. Newer Links Notation versions
also provide `resolveReferences` for obtaining the graph itself.
