# Natural language definitions

Natural syntax is an executable Links Notation graph. The operations
`literal`, `capture`, `reference`, `sequence`, and `choice` are defined in
`data/ontology/concepts.lino`; `data/ontology/natural-syntax.lino` maps every
production to its semantic concept and lists the required capture sorts.
An undefined reference, unknown meaning, missing capture, or unproductive
cycle fails while the profile is compiled.

A colon defines a document-wide identity. In the example, `request:`
and `print-line:` are unique definitions. The repeated `sequence`,
`literal`, `capture` and `reference` heads are references in anonymous
links. A reference can appear anywhere the same operation is needed.
The same rule applies to field names and language IDs in lexicons.

Profiles still extend a shipped language. This complete profile accepts
unbounded compositions within the parser's resource limits:

```links
natural:
  id recursive-english
  extends english
  definitions
    terms
      request:
        choice
          sequence
            literal 'Write '
            capture value
            literal ' now'
          sequence
            literal 'please '
            reference request
          sequence
            reference request
            literal ' again'
    productions
      print-line:
        reference request
```

The reader accepts `please please Write 1 plus 2 now again again.` and
produces the same semantic print operation as `Write 1 plus 2 now.`. The
writer chooses the first finite derivation, `Write 1 plus 2 now.`. Left,
right, and mutual recursion are read by memoized seed growth; recursion is
not expanded into a finite list before reading.

`terms` name reusable definitions. `productions` bind definitions to known
semantic operations. A reference can rename captures explicitly.

```links
reference element
  array source
  index position
```

Inherited references retain the definition they originally named when a child shadows that name.
Captures are checked against the ontology and parsed as words, parameter
lists, expression lists, primary expressions, or expressions as declared there.
Lexical literals contain actual words and punctuation; capture and reference
syntax belongs in links rather than hidden inside a literal string.

JavaScript can register the example from
[`examples/natural-definitions/recursive-english.lino`](../examples/natural-definitions/recursive-english.lino)
with `registerNaturalLanguage(source)` and use the returned id with `translate`.
Rust can use `natural::compile_natural_language(source)`, then
`natural::read_natural_with(text, &language)` and
`natural::write_natural_with(&program, &language)`. No Rust global registration
is needed.

All shipped profiles, including note prefixes, use explicit definitions.
Shared technical operation, reflection, collection, and query phrases are
composed through ontology derivations. The repository regression checks
reject legacy `templates` / macro `grammar` sections or opaque capture and
reference syntax in shipped literals. The generated JavaScript sources are
checked against the same `.lino` data used by Rust.

`npm run lint` checks indentation in definitions, grammar mappings,
coverage reports and rule examples. Run `node scripts/indent-definitions.mjs --write`
to expand inline definitions. The formatter verifies that the parsed links or
decoded rule fields still match before saving each file.

Existing `templates`, macro `grammar`, JSON rules, and `withTemplates` /
`with_templates` callers remain supported as compatibility inputs. Saving
custom rules as Links Notation writes explicit links. Recursive reusable rules
belong in a profile's `definitions`; the custom rules API continues to accept
additional finite spellings and keeps canonical output stable.

Compilation bounds definitions to 256 local rules, 8,192 expression links,
128 reference/expression levels, 64 canonical alternatives, and 4,096 UTF-16
units per canonical phrase. Resolution and parsing have explicit step limits;
parsing additionally bounds recursion, memo entries, alternatives and stored
tokens. A limit returns a `Natural definition` error. Ordinary operation is
quiet; dependency downloads have opt-in `--trace` diagnostics.

This syntax is a controlled language with explicit semantics. A grammar for
another formal language can use the existing
[grammar workspace](grammar-workspace.md). Defining syntax alone does not
assign executable meanings to previously unknown operations; their semantic
terms and backend support must also be defined. The
[issue 50 case study](case-studies/issue-50/README.md) records the upstream
research, integration choices, regression evidence, and scope.
