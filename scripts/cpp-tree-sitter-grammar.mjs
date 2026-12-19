import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './tree-sitter-native.mjs';

const delimiterCharacters =
  '(class plain (range %21 %27) (range %2A %5B) (range %5D %7E))';
const prefix =
  '(choice unordered (literal R%22) (literal LR%22) (literal uR%22) (literal UR%22) (literal u8R%22))';
const close = '(ref _ut_raw_string_end)';
const terminator = `(seq (literal %29) ${close} (literal %22))`;
const opening = '(immediateToken (literal %28))';
const content =
  '(alias raw_string_content (immediateToken (ref raw_string_content)))';
const closing = '(immediateToken (literal %29))';
const original = `(seq ${prefix} (choice unordered (seq (capture labeled delimiter (ref raw_string_delimiter)) (literal %28) (ref raw_string_content) (literal %29) (ref raw_string_delimiter)) (seq (literal %28) (ref raw_string_content) (literal %29))) (literal %22))`;
const originalConcatenation =
  '(precedence 0 right (seq (choice unordered (ref identifier) (ref string_literal) (ref raw_string_literal)) (choice unordered (ref string_literal) (ref raw_string_literal)) (repeat0 (choice unordered (ref identifier) (ref string_literal) (ref raw_string_literal)))))';

export function importCppTreeSitterGrammar(source) {
  const native = importTreeSitterNative(source, {
    externals: {
      raw_string_delimiter: `(repeat 1 16 ${delimiterCharacters})`,
      raw_string_content: `(token (repeat0 (seq (not ${terminator}) any)))`,
    },
  });
  const literal = native.rules.find(
    ({ name }) => name === 'raw_string_literal'
  );
  const concatenation = native.rules.find(
    ({ name }) => name === 'concatenated_string'
  );
  const helpers = ['_ut_raw_string_start', '_ut_raw_string_end'];
  if (
    literal?.body !== original ||
    concatenation?.body !== originalConcatenation ||
    native.rules.some(({ name }) => helpers.includes(name)) ||
    !['raw_string_delimiter', 'raw_string_content'].every((name) =>
      native.rules.some((rule) => rule.name === name && rule.external)
    )
  ) {
    throw new Error('The pinned C++ raw string rules changed');
  }

  // The payload is valid only after the raw opener. A global token
  // would also scan to the end of the file at every ordinary literal
  // during longest-token conflict resolution. Its inner token still
  // commits to the first matching terminator.
  native.rules.find(({ name }) => name === 'raw_string_content').kind =
    'atomic';

  // The token action records the opening delimiter as source text. While
  // scanning the payload, the predicate checks each candidate suffix against
  // that value. Atomic content consumes all text up to the first match.
  // Whitespace and comments inside the literal are ordinary string contents.
  const field =
    '(capture labeled delimiter (alias raw_string_delimiter (immediateToken (ref raw_string_delimiter))))';
  const tagged = `(seq ${field} ${opening} ${content} ${closing} (alias raw_string_delimiter (immediateToken ${close})))`;
  const untagged = `(seq ${opening} ${content} ${closing})`;
  literal.body = `(seq (ref _ut_raw_string_start) (choice unordered ${tagged} ${untagged}) (immediateToken (literal %22)))`;
  // Reject the fallback that treats a malformed raw literal as a macro name
  // immediately followed by an ordinary string literal.
  concatenation.body = concatenation.body.replaceAll(
    '(ref identifier)',
    `(seq (not (token ${prefix})) (ref identifier))`
  );
  native.rules.push(
    {
      name: '_ut_raw_string_start',
      kind: 'silent',
      body: `(token ${prefix})`,
    },
    {
      name: '_ut_raw_string_end',
      kind: 'silent',
      body: `(predicate (repeat 0 16 ${delimiterCharacters}) (equal matched (variable cpp_raw_delimiter)))`,
    }
  );

  const actions = {
    _ut_raw_string_start: '(action (set cpp_raw_delimiter (text %)))',
    raw_string_delimiter: '(action (set cpp_raw_delimiter matched))',
    raw_string_literal: '(action (set cpp_raw_delimiter (integer 0)))',
  };
  return {
    links: renderTreeSitterNative(native, {
      annotate: ({ name }) =>
        Object.hasOwn(actions, name) ? [actions[name]] : [],
    }),
    report: native.report,
  };
}
