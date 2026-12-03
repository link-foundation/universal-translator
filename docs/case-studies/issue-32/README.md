# Translating the JavaScript engine to Rust

The first byte-identical result is the shared introspection aspect list. The Rust engine now takes that module from its JavaScript source through a regeneration check. [Issue #32](https://github.com/link-foundation/universal-translator/issues/32) · [Per-file results](FILES.md)

The original parity work found a precedent in meta-language, which links modules and retains a refusal for each untranslated item. Universal Translator already had function values and closures, records, and library member mappings by the time of this audit. Its general program writer still expects executable program bodies and cannot preserve ECMAScript module linkage or exception behavior. [Original research](../issue-18/RESEARCH.md) · [Meta-language self-translation](https://github.com/link-foundation/meta-language/blob/main/docs/self-translation.md) · [Function values](https://github.com/link-foundation/universal-translator/issues/20) · [Records](https://github.com/link-foundation/universal-translator/issues/21) · [Library members](https://github.com/link-foundation/universal-translator/issues/28)

## Reproduce the comparison

Run from the repository root with Node.js, the development dependencies and `diff` installed.

```sh
npm ci
node --max-old-space-size=512 experiments/issue-32/self-translate.mjs > /tmp/self-translation.md
diff -u docs/case-studies/issue-32/FILES.md /tmp/self-translation.md
node --max-old-space-size=512 experiments/issue-32/self-translate.mjs --output /tmp/self-translation-artifacts
node experiments/issue-32/self-translate.mjs --check-derived
```

The output directory must be new. It holds a `report.json` with one entry per source, the generated Rust under `generated/`, and unified diffs under `diffs/` for every candidate with emitted text. Each source entry records the first whole-file refusal, per-item refusal ranges and reasons, source capability ranges and API spellings, and the compared Rust paths and their line deltas. A missing output is recorded as such in the case study. Empty patches record byte-identical output. Positions are one-based source lines.

## How each file was compared

The audit walks all JavaScript and TypeScript declaration files under `js/src/`, including entry points, generated source modules, and files without a direct port. It calls Universal Translator's normal source-to-Rust translation first. The source inventory uses a development-only ECMAScript and TypeScript parser to continue classifying obligations after that reader stops. Output comes through Universal Translator's reader and Rust writer.

If a module fails whole-file translation, the audit tries its top-level items with `translateFragment`. It keeps the original source ranges, records dropped import and export semantics, and excludes declaration-only content from the generated Rust. Fragments can contain unresolved names or need a different type, storage model, or API on the Rust side. Their diffs quantify the distance to the port and carry no claim of compilability. The bounded [partial-reader probe](../../../experiments/issue-32/probe-partial.mjs) measures an alternative on one file. That reader searches line segments, so this audit uses syntax-delimited items to preserve module scope and avoid repeated line-based recovery on the corpus.

For files with a direct counterpart, the audit matches paths by name or uses a reviewed pairing for split, merged, and moved modules. For example, `formal/function-forms.js` compares with both `formal/parser/arrows.rs` and `formal/parser/forms.rs`. Each diff compares the generated output of one complete JavaScript source or its available fragments with one complete Rust candidate. The report lists TypeScript contracts and unmatched Rust files explicitly. [Comparison map](../../../experiments/issue-32/module-paths.mjs) · [Per-file results](FILES.md)

## Why parts are untranslated

- `formal/exception-parser.js` requires module linkage and uses JavaScript exceptions, regular expressions, coercions, and dynamic properties. The raw reader can stop at an unsupported token before reaching these constructs. The audit still records each observed form. On inputs the formal reader can handle, such as `throw new Error("failed");`, both engines now use the same Rust exception refusal from the shared ontology. [Concepts](../../../data/ontology/concepts.lino) · [Support reasons](../../../data/ontology/support.lino)
- `translation/corpus-frequencies.js` imports data with an import attribute. It requires a Rust asset embedding policy alongside the import binding. `js/src/index.js` forwards bindings across modules and needs a Rust visibility and dependency mapping. [Per-file results](FILES.md)
- `translator.d.ts` requires TypeScript generic, structural, composed, and projected types. Its Rust counterpart needs an API contract mapping. The audit records those type obligations with source ranges. [Per-file results](FILES.md)

The syntax inventory distinguishes module linkage, module storage, dynamic object and property access, JavaScript coercion, exception handling, runtime APIs, and other source semantics. Each reported capability has an ontology term and a Rust reason. For runtime library calls without a known library-member mapping, the detailed output retains the original intrinsic name, such as `JSON.parse` or `Object.freeze`. The audit is a source inventory and records some forms that a typed subset already supports. It makes no claim to resolve arbitrary JavaScript receiver types, binding identity across imports, or runtime behavior.

## The first derived Rust module

[`js/src/meta/question-aspects.js`](../../../js/src/meta/question-aspects.js) owns the shared list. Its closed module profile allows one exported, frozen array of text literals and leading line documentation. It assumes the standard `Object.freeze` intrinsic. Universal Translator reads the text literals into its shared meta representation and emits the Rust values with the existing Rust expression writer. The module wrapper emits a crate-visible constant and preserves the documentation. The result is byte-identical to the existing [`rust/src/meta/questions.rs`](../../../rust/src/meta/questions.rs), which is already consumed by the Rust engine.

Change the JavaScript source, then run `node experiments/issue-32/self-translate.mjs --write-derived` to update the Rust file. The Rust CI job regenerates every registered module and fails on a byte mismatch. A matching module discovered by the audit needs an entry in the same registry. Provisional fragments keep their independent Rust counterparts. [CI workflow](../../../.github/workflows/release.yml) · [Regression tests](../../../js/tests/self-translation.test.js)
