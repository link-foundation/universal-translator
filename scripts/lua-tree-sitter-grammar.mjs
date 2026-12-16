import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const opening = '(seq (literal %5B) (repeat0 (literal %3D)) (literal %5B))';
const closing = '(seq (literal %5D) (repeat0 (literal %3D)) (literal %5D))';
const end = `(predicate ${closing} (equal (length matched) (variable lua_bracket_width)))`;
const content = `(immediateToken (repeat0 (seq (not ${end}) any)))`;
const opener = '_ut_lua_long_open';
const line = '(capture labeled start (literal --))';

export function importLuaTreeSitterGrammar(source) {
  // Unlike the pinned scanner's uint8_t level counter, the length of the
  // opening bracket distinguishes [256 equals signs] from a plain [[.
  const native = importTreeSitterNative(source, {
    externals: {
      _block_string_start: `(token (ref ${opener}))`,
      _block_string_content: content,
      _block_string_end: `(immediateToken ${end})`,
      _block_comment_start: `(token (seq (literal --) (ref ${opener})))`,
      _block_comment_content: content,
      _block_comment_end: `(immediateToken ${end})`,
    },
  });
  const comment = native.rules.find(({ name }) => name === 'comment');
  if (
    !comment?.body.includes(line) ||
    native.rules.some(({ name }) => name === opener) ||
    native.rules.filter(
      (rule) => rule.external && rule.name.startsWith('_block_')
    ).length !== 6
  ) {
    throw new Error('The pinned Lua block tokens changed');
  }
  // An unterminated long comment cannot fall back to a line comment.
  comment.body = comment.body.replace(
    line,
    `(capture labeled start (token (seq (literal --) (not ${opening}))))`
  );
  native.rules.push({ name: opener, kind: 'silent', body: opening });
  const actions = {
    [opener]: '(action (set lua_bracket_width (length matched)))',
    _block_string_end: '(action (set lua_bracket_width (integer 0)))',
    _block_comment_end: '(action (set lua_bracket_width (integer 0)))',
  };
  return {
    links: renderTreeSitterNative(native, {
      annotate: ({ name }) =>
        Object.hasOwn(actions, name) ? [actions[name]] : [],
    }),
    report: native.report,
  };
}
