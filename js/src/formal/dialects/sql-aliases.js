// SQLite permits contextual keywords such as KEY and ROW as names.
// Clause starters, join modifiers and operators must stay in the grammar.
const reserved = new Set(
  `add all alter and as autoincrement between case check collate commit
   constraint create cross default deferrable delete distinct drop else
   escape except exists foreign from full group having in index indexed inner
   insert intersect into is isnull join left limit natural not nothing notnull
   null on or order outer primary references returning right select set table
   then to transaction union unique update using values when where`.split(
    /\s+/u
  )
);

export function tableAlias(parser) {
  if (parser.accept('as')) {
    return parser.expectName();
  }
  const token = parser.peek();
  if (token.type === 'name' && (token.quote || !reserved.has(token.value))) {
    return parser.expectName();
  }
  return undefined;
}
