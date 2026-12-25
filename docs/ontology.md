# Recursive ontology definitions

[concepts.lino](../data/ontology/concepts.lino) defines the terms shared by
both translators. Each term has one `is` parent. Following parents must reach
`concept`, whose parent is itself. Node kinds inherit the fields of their
parents. For example, `SourceItem` carries a value and inherits `field` and
`index` from `LayoutReference`, then byte offsets from `source-span`.
A field's declared sort must resolve to a permitted concept.

## Give each declaration one identity

A colon declares a global link ID in the document. Reserve it for the
document root, a concept, a set, a derivation or a production. Write
relations as anonymous links with a reference in the first position.
For example, the following two concepts both refer to the same `is`
relation and the same parent.

```lino
ontology:
  expression:
    is node
  statement:
    is node
```

The indented line `is node` reads as `(is node)`. An empty capture list
is the one-member link `(captures)`. In [support.lino](../data/ontology/support.lino)
even capability names are references because the terms already exist in
the ontology. Only the root declares an ID there.

Both readers project these links into fields after parsing. The raw tree
retains the distinction between a declaration and a relation. Tests check
that distinction before projecting fields.

## Compute sets from references

[definitions.lino](../data/ontology/definitions.lino) describes sets of
concepts. A named set can refer to itself or another set declared later.
For example, these two definitions select the language hierarchy and then
the terms usable in a source binding.

```lino
definitions:
  all-languages:
    union
      terms language
      children
        include all-languages
  binding-languages:
    children
      include all-languages
```

- `terms` selects the named concepts.
- `include` reads the members of each named set.
- `children` takes one expression and follows its members' direct child links.
- `union` combines the results of its expressions.

Both evaluators first register all set names. They start with empty sets,
add members from each expression and repeat until no set grows. Only
declared concepts can enter a set, so this procedure terminates even with
mutual recursion. An empty result indicates a definition with no grounded
members and fails validation. The 64-level expression nesting limit applies
to the written expression. Repeated traversal of named references does
not consume that nesting budget.

A relation's `range` names a set of valid targets. For example, `yields`
uses `all-types`. The evaluators also use the resulting sets to validate
field sorts and decide which scalar programs the small-language writers
can express.

## Keep spellings at the leaves

A library term links to its meaning and declares each source spelling
separately. For example, the following entry selects a native call in
two languages.

```lino
byte-length:
  is c-string-operation
  means CStringOperation
  binding
    form bind-native-call
    literal strlen
    languages c
  binding
    form bind-native-call
    literal 'std::strlen'
    languages cpp
```

The form and language IDs are references. The literal is source text and
may contain punctuation. A `gloss` is optional prose for readers. Neither
of these text fields introduces a new concept. The separate `binding`
field on a `ReferenceFragment` holds one typed `AddressBinding`.

For related upstream work see [structured definitions in Meta Ontology](https://github.com/link-foundation/meta-ontology/issues/33)
and [compound syntax in Meta Language](https://github.com/link-foundation/meta-language/issues/279).

## Check a change

Run these commands from the repository root.

```sh
node scripts/build-ontology-sources.mjs
node --test js/tests/definitions.test.js
cargo test --lib meta::definitions
cargo test --lib meta::ontology::validation_tests
```

Commit the generated JavaScript source with the changed data. Rust embeds
the same files directly. The tests exercise recursive expansion, broken
links, invalid source bindings and inherited field sorts. A source scan
also checks literal node constructors in both engines. Computed kind names
need execution coverage, such as the [pointer examples](../js/tests/pointer-examples.test.js)
and the [program corpus audit](../js/tests/ontology.test.js).
