import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const derivedModules = new Map([
  ['js/src/translation/comment-syntax.js', 'rust/src/formal/comment_syntax.rs'],
  [
    'js/src/translation/corpus-frequencies.js',
    'rust/src/corpus_frequencies.rs',
  ],
  ['js/src/meta/imprecision.js', 'rust/src/meta/imprecision.rs'],
  ['js/src/questions/source.js', 'rust/src/questions/source.rs'],
  ['js/src/meta/language-id.js', 'rust/src/meta/language_id.rs'],
  ['js/src/meta/question-aspects.js', 'rust/src/meta/questions.rs'],
  ['js/src/meta/questions.js', 'rust/src/meta/question_keys.rs'],
]);

// Explicit pairings for ports that reorganized or combined source modules.
const portPaths = new Map([
  // Rust delegates sandbox execution, including both host modules, to Node.
  ['formal/wasm-collections.js', ['live.rs']],
  ['formal/wasm-host.js', ['live.rs']],
  ['formal/wasm-loopback.js', ['live.rs']],
  ['questions/lookup.js', ['questions.rs']],
  ['questions/discovery.js', ['live.rs']],
  ['questions/search.js', ['live.rs']],
  [
    'formal/rattle-contracts.js',
    ['formal/rattle_contracts.rs', 'formal/rattle_contracts/associated.rs'],
  ],
  ['formal/rattle-patterns.js', ['formal/rattle_contracts/patterns.rs']],
  ['formal/rattle-types.js', ['formal/rattle_contracts/types.rs']],
  ['formal/rattle-blocks.js', ['formal/rattle_contracts/associated.rs']],
  [
    'formal/rattle-values.js',
    [
      'formal/rattle_contracts/associated.rs',
      'formal/rattle_contracts/places.rs',
    ],
  ],
  ['formal/rattle-macros.js', ['formal/rattle_contracts/macros.rs']],
  ['formal/argument-passing.js', ['formal/rules/argument_passing.rs']],
  [
    'formal/conditional-growth.js',
    ['formal/rules/argument_passing/conditional_growth.rs'],
  ],
  [
    'formal/array-aliases.js',
    ['formal/rules/argument_passing/array_aliases.rs'],
  ],
  [
    'formal/dialects/elixir-state.js',
    ['formal/scalar/elixir.rs', 'formal/dialects/scalar/elixir_state.rs'],
  ],
  [
    'formal/dialects/elixir-callbacks.js',
    ['formal/dialects/scalar/elixir_callbacks.rs'],
  ],
  ['formal/dialects/scalar-borrows.js', ['formal/dialects/scalar/borrows.rs']],
  ['formal/dialects/scalar-handles.js', ['formal/dialects/scalar/handles.rs']],
  ['formal/dialects/kova-counters.js', ['formal/dialects/scalar/counters.rs']],
  ['formal/dialects/kova-workers.js', ['formal/dialects/scalar/workers.rs']],
  [
    'formal/dialects/scalar-io.js',
    ['formal/dialects/scalar/io.rs', 'formal/scalar/capabilities.rs'],
  ],
  ['formal/dialects/scalar-reader.js', ['formal/scalar/reader.rs']],
  ['formal/dialects/scalar-writer.js', ['formal/dialects/scalar.rs']],
  ['formal/python-recovery.js', ['formal/parser/concrete/python_recovery.rs']],
  ['formal/rust-maps.js', ['formal/common_library/rust_maps.rs']],
  ['questions/identities.js', ['questions/catalog.rs']],
  ['meta/sqlite-word-order.js', ['meta/sqlite_array_inputs/word_order.rs']],
  ['meta/sqlite-cursors.js', ['meta/sqlite_flow.rs']],
  ['meta/sqlite-scanner.js', ['meta/sqlite_stream/scanner.rs']],
  ['meta/sqlite-turns.js', ['meta/sqlite_stream/turns.rs']],
  ['meta/sql-integers.js', ['meta/sqlite_recurrence.rs']],
  [
    'meta/sqlite-array-inputs.js',
    ['meta/sqlite_array_inputs.rs', 'meta/sqlite_array_inputs/storage.rs'],
  ],
  [
    'meta/sqlite-text-inputs.js',
    [
      'meta/sqlite_text_inputs.rs',
      'meta/sqlite_text_inputs/slices.rs',
      'meta/sqlite_text_inputs/columns.rs',
    ],
  ],
  [
    'formal/machine-reader-jvm-array-ops.js',
    ['formal/machine_reader_jvm_class.rs'],
  ],
  ['formal/print-rules.js', ['formal/rules.rs']],
  ['formal/spelling-rules.js', ['formal/rules.rs']],
  ['formal/function-parser.js', ['formal/parser/mod.rs']],
  ['formal/emitter-syntax.js', ['formal/emitter.rs']],
  ['formal/dialects/rocq-control.js', ['formal/dialects/rocq.rs']],
  ['formal/annotations.js', ['formal/parser/annotations.rs']],
  ['formal/array-parser.js', ['formal/parser/arrays.rs']],
  ['formal/callbacks.js', ['formal/parser/callbacks.rs']],
  [
    'formal/cpp-library.js',
    ['formal/cpp_library.rs', 'formal/parser/cpp_template.rs'],
  ],
  ['formal/dialects/ada-declarations.js', ['formal/dialects/ada.rs']],
  [
    'formal/dialects/bash-arguments.js',
    ['formal/dialects/bash.rs', 'formal/dialects/bash/words.rs'],
  ],
  ['formal/dialects/fortran/output-imports.js', ['formal/dialects/fortran.rs']],
  [
    'formal/dialects/bash-conditions.js',
    ['formal/dialects/bash/conditions.rs'],
  ],
  ['formal/dialects/bash-output.js', ['formal/dialects/bash.rs']],
  [
    'formal/dialects/bash.js',
    ['formal/dialects/bash.rs', 'formal/dialects/bash/words.rs'],
  ],
  ['formal/dialects/rocq-actions.js', ['formal/dialects/rocq.rs']],
  [
    'formal/emitter.js',
    [
      'formal/emitter.rs',
      'formal/prelude.rs',
      'formal/quotes.rs',
      'formal/text_writing.rs',
    ],
  ],
  ['formal/evaluation-parser.js', ['formal/parser/evaluation.rs']],
  ['formal/exception-handlers.js', ['formal/exceptions.rs']],
  ['formal/exception-parser.js', ['formal/parser/exceptions.rs']],
  [
    'formal/function-forms.js',
    ['formal/parser/arrows.rs', 'formal/parser/forms.rs'],
  ],
  ['formal/variadic.js', ['formal/parser/variadic.rs']],
  ['formal/function-results.js', ['formal/parser/function_results.rs']],
  ['formal/python-defaults.js', ['formal/parser/python_defaults.rs']],
  [
    'formal/languages.js',
    [
      'formal/languages.rs',
      'formal/more_languages.rs',
      'formal/scalar.rs',
      'formal/query_languages.rs',
    ],
  ],
  ['formal/lexer/interpolation.js', ['formal/interpolation.rs']],
  ['formal/library-members.js', ['meta/library_members.rs']],
  ['formal/loop-parser.js', ['formal/parser/loops.rs']],
  [
    'formal/machine-reader-jvm-class.js',
    [
      'formal/machine_reader_jvm_class.rs',
      'formal/machine_reader_jvm_methods.rs',
    ],
  ],
  ['formal/machine-reader-jvm-pool.js', ['formal/machine_reader_jvm_class.rs']],
  [
    'formal/machine-reader-wasm-imports.js',
    ['formal/machine_reader_wasm_binary.rs'],
  ],
  [
    'formal/machine-reader-wasm-binary.js',
    [
      'formal/machine_reader_wasm_binary.rs',
      'formal/machine_reader_wasm_numeric.rs',
      'formal/machine_reader_wasm_signature.rs',
    ],
  ],
  ['formal/machine-source.js', ['formal/machine_shared.rs']],
  ['formal/machine-targets.js', ['formal/machine_languages.rs']],
  [
    'formal/machine-wasm-abi.js',
    ['formal/machine_wasm.rs', 'formal/machine_reader_wasm.rs'],
  ],
  ['formal/objpak-expressions.js', ['formal/objpak_objc.rs']],
  [
    'formal/parse-text-literal.js',
    ['formal/parser/text_literals.rs', 'formal/interpolation.rs'],
  ],
  ['formal/parser.js', ['formal/parser/mod.rs']],
  ['formal/rust-power-parser.js', ['formal/parser/rust_power.rs']],
  ['formal/constant-writes.js', ['formal/parser/concrete/constant_writes.rs']],
  ['formal/query-parser.js', ['formal/parser/queries.rs']],
  ['formal/question-parser.js', ['formal/parser/questions.rs']],
  ['formal/record-model.js', ['formal/records.rs']],
  ['formal/record-parser.js', ['formal/parser/records.rs']],
  ['formal/record-writer.js', ['formal/records.rs']],
  [
    'formal/source-parser.js',
    ['formal/parser/concrete.rs', 'formal/parser/mod.rs'],
  ],
  ['formal/rust-texts.js', ['formal/rust_texts.rs', 'formal/dialects/rust.rs']],
  [
    'formal/statement-spellings.js',
    ['formal/emitter.rs', 'formal/text_writing.rs'],
  ],
  [
    'formal/type-metadata.js',
    ['formal/type_metadata.rs', 'formal/parser/types.rs'],
  ],
  ['formal/vocabulary.js', ['formal/rules.rs']],
  ['formal/writer-support.js', ['formal/mod.rs', 'translator.rs']],
  ['grammar/tree-sitter-data.js', ['grammar_workspace/tree_sitter.rs']],
  ['grammar/tree-sitter-coverage.js', ['grammar_workspace/tree_sitter.rs']],
  ['grammar/tree-sitter-syntax.js', ['grammar_workspace/tree_sitter.rs']],
  ['grammar/tree-sitter-bridge.js', ['grammar_workspace/tree_sitter.rs']],
  ['grammar/concrete.js', ['grammar_workspace.rs']],
  ['grammar/engine.js', ['grammar_workspace.rs']],
  ['grammar/index.js', ['grammar_workspace.rs']],
  ['grammar/links.js', ['grammar_workspace/links.rs']],
  ['grammar/substitutions.js', ['grammar_workspace/substitutions.rs']],
  ['grammar/rewrite.js', ['grammar_workspace/rewrite.rs']],
  ['grammar/roundtrip.js', ['grammar_workspace/roundtrip.rs']],
  [
    'grammar/workspace.js',
    [
      'grammar_workspace.rs',
      'grammar_workspace/lexer_scopes.rs',
      'grammar_workspace/production_mapping.rs',
    ],
  ],
  ['index.js', ['lib.rs', 'natural/mod.rs']],
  ['meta/collection-phrases.js', ['natural/collection_templates.rs']],
  ['meta/natural-syntax.js', ['natural/schema.rs']],
  [
    'meta/ontology-sources.js',
    ['meta/ontology.rs', 'meta/definitions.rs', 'natural/schema.rs'],
  ],
  ['natural/sources.js', ['natural/catalog.rs']],
  ['natural/sources-vocabulary.js', ['natural/catalog.rs']],
  ['meta/queries.js', ['meta/queries.rs', 'natural/query_templates.rs']],
  ['formal/dialects/sql-aliases.js', ['formal/dialects/sql/aliases.rs']],
  ['formal/dialects/sql-frame.js', ['formal/dialects/sql/frame.rs']],
  ['formal/dialects/sql-steps.js', ['formal/dialects/sql/steps.rs']],
  ['meta/sql-recurrence.js', ['meta/sqlite_recurrence.rs']],
  ['server.js', ['server/api.rs', 'server/config.rs', 'server/mod.rs']],
  ['translation/decorators.js', ['stages.rs']],
  ['translation/rules-notation.js', ['custom_rules.rs']],
  ['translator.js', ['translator.rs', 'meta/mod.rs']],
]);

export function sourcePaths(root, extension, directory) {
  const base = fileURLToPath(root);
  function walk(path) {
    return readdirSync(join(base, path), { withFileTypes: true }).flatMap(
      (entry) => {
        const child = `${path}/${entry.name}`;
        if (entry.isDirectory()) {
          return walk(child);
        }
        return entry.isFile() && extension.test(entry.name) ? [child] : [];
      }
    );
  }
  return walk(directory).sort();
}

export function rustPortPaths(source, rustFiles) {
  // Compare declarations against the same ports as their implementations.
  const path = source.replace(/\.d\.(m?)ts$/u, '.$1js');
  const derived = derivedModules.get(path);
  if (derived) {
    return [derived];
  }
  // Rust's sync command uses the same inspector and notation codec.
  if (path === 'bin/sync.js' || path === 'bin/parity.js') {
    return ['rust/src/live.rs'];
  }
  if (path === 'bin/universal-translator.js') {
    return ['rust/src/main.rs'];
  }
  if (
    path === 'js/src/common-library.mjs' ||
    path === 'common-library/system.cjs' ||
    path === 'common-library/system-legacy.cjs' ||
    /^common-library\/common-library\.(?:[cm]js|ts)$/u.test(path)
  ) {
    return ['common-library/common_library.rs'];
  }
  if (!path.startsWith('js/src/')) {
    return [];
  }
  const relative = path.slice('js/src/'.length);
  const conventional = relative
    .replace(/^translation\//u, '')
    .replaceAll('-', '_')
    .replace(/\/index\.js$/u, '/mod.js')
    .replace(/\.m?js$/u, '.rs');
  // The Rust HTTP server, CLI and library all use the shared live runtime
  // through the companion in live.rs.
  const explicit = relative.startsWith('live/')
    ? ['live.rs']
    : portPaths.get(relative);
  const candidates = (explicit ?? [conventional]).map(
    (file) => `rust/src/${file}`
  );
  if (explicit && candidates.some((file) => !rustFiles.has(file))) {
    throw new Error(
      `The comparison map for ${path} contains a missing Rust file`
    );
  }
  return candidates.filter((file) => rustFiles.has(file));
}
