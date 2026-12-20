import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const derivedModules = new Map([
  ['js/src/meta/language-id.js', 'rust/src/meta/language_id.rs'],
  ['js/src/meta/question-aspects.js', 'rust/src/meta/questions.rs'],
  ['js/src/meta/questions.js', 'rust/src/meta/question_keys.rs'],
]);

// Explicit pairings for ports that reorganized or combined source modules.
const portPaths = new Map([
  ['formal/annotations.js', ['formal/parser/annotations.rs']],
  ['formal/array-parser.js', ['formal/parser/arrays.rs']],
  ['formal/callbacks.js', ['formal/parser/callbacks.rs']],
  [
    'formal/dialects/bash.js',
    ['formal/dialects/bash.rs', 'formal/dialects/bash/words.rs'],
  ],
  ['formal/dialects/rocq-actions.js', ['formal/dialects/rocq.rs']],
  ['formal/evaluation-parser.js', ['formal/parser/evaluation.rs']],
  ['formal/exception-handlers.js', ['formal/exceptions.rs']],
  ['formal/exception-parser.js', ['formal/parser/exceptions.rs']],
  [
    'formal/function-forms.js',
    ['formal/parser/arrows.rs', 'formal/parser/forms.rs'],
  ],
  ['formal/python-defaults.js', ['formal/parser/python_defaults.rs']],
  ['formal/library-members.js', ['meta/library_members.rs']],
  ['formal/loop-parser.js', ['formal/parser/loops.rs']],
  [
    'formal/machine-reader-wasm-binary.js',
    [
      'formal/machine_reader_wasm_binary.rs',
      'formal/machine_reader_wasm_numeric.rs',
    ],
  ],
  ['formal/machine-source.js', ['formal/machine_shared.rs']],
  ['formal/machine-targets.js', ['formal/machine_languages.rs']],
  ['formal/objpak-expressions.js', ['formal/objpak_objc.rs']],
  ['formal/parse-text-literal.js', ['formal/parser/text_literals.rs']],
  ['formal/parser.js', ['formal/parser/mod.rs']],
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
  ['formal/vocabulary.js', ['formal/rules.rs']],
  ['formal/writer-support.js', ['formal/mod.rs', 'translator.rs']],
  ['grammar/concrete.js', ['grammar_workspace.rs']],
  ['grammar/index.js', ['grammar_workspace.rs']],
  ['grammar/links.js', ['grammar_workspace/links.rs']],
  ['grammar/substitutions.js', ['grammar_workspace/substitutions.rs']],
  ['grammar/roundtrip.js', ['grammar_workspace/roundtrip.rs']],
  [
    'grammar/workspace.js',
    ['grammar_workspace.rs', 'grammar_workspace/lexer_scopes.rs'],
  ],
  ['index.js', ['lib.rs']],
  ['meta/collection-phrases.js', ['natural/collection_templates.rs']],
  ['server.js', ['server/api.rs', 'server/config.rs', 'server/mod.rs']],
  ['translation/comment-syntax.js', ['formal/comment_syntax.rs']],
  ['translation/decorators.js', ['stages.rs']],
  ['translation/rules-notation.js', ['custom_rules.rs']],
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

export function rustPortPaths(path, rustFiles) {
  const derived = derivedModules.get(path);
  if (derived) {
    return [derived];
  }
  const relative = path.slice('js/src/'.length);
  const conventional = relative
    .replace(/^translation\//u, '')
    .replaceAll('-', '_')
    .replace(/\/index\.js$/u, '/mod.js')
    .replace(/\.m?js$/u, '.rs');
  const explicit = portPaths.get(relative);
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
