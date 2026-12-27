use super::{Parsed, Parser, TokenType};

// SQLite permits contextual keywords such as KEY and ROW as names.
// Clause starters, join modifiers and operators must stay in the grammar.
const RESERVED: &str = "add all alter and as autoincrement between case check collate commit
   constraint create cross default deferrable delete distinct drop else
   escape except exists foreign from full group having in index indexed inner
   insert intersect into is isnull join left limit natural not nothing notnull
   null on or order outer primary references returning right select set table
   then to transaction union unique update using values when where";

pub(super) fn table_alias(p: &mut Parser) -> Parsed<Option<String>> {
    if p.accept("as") {
        return p.expect_name().map(Some);
    }
    let token = p.current();
    if token.kind == TokenType::Name
        && (token.quote.is_some()
            || !RESERVED
                .split_ascii_whitespace()
                .any(|word| word == token.value))
    {
        return p.expect_name().map(Some);
    }
    Ok(None)
}
