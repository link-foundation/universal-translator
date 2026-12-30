use super::{GrammarError, Node, Parsed, Parser, TokenType, text, walk};
use std::collections::HashSet;

// SQLite permits contextual keywords such as KEY and ROW as names.
// Clause starters, join modifiers and operators must stay in the grammar.
const RESERVED: &str = "add all alter and as autoincrement between case check collate commit
   constraint create default deferrable delete distinct drop else escape
   except exists foreign from group having in index insert intersect into is
   isnull join limit not nothing notnull null on or order primary references
   returning select set table then to transaction union unique update using
   values when where";
const REQUIRES_AS: &str = "cross full indexed inner left natural outer right";

fn starts_alias(p: &mut Parser, output: bool) -> Parsed<bool> {
    let explicit = p.accept("as");
    let token = p.current();
    let name = token.value.as_str();
    if token.kind != TokenType::Name
        || (token.quote.is_none() && RESERVED.split_ascii_whitespace().any(|word| word == name))
    {
        if explicit {
            return Err(GrammarError::syntax("Expected a SQL alias", token.line));
        }
        return Ok(false);
    }
    if explicit || token.quote.is_some() {
        return Ok(true);
    }
    let operator = output && matches!(name, "glob" | "like" | "match" | "regexp");
    Ok(!operator
        && !REQUIRES_AS
            .split_ascii_whitespace()
            .any(|word| word == name))
}

pub(super) fn table_alias(p: &mut Parser) -> Parsed<Option<String>> {
    if starts_alias(p, false)? {
        return p.expect_name().map(Some);
    }
    Ok(None)
}

pub(super) fn select_item(p: &mut Parser) -> Parsed {
    if p.is("distinct") || p.is("all") {
        return Err(GrammarError::syntax(
            "Unsupported SQL selection modifier",
            p.current().line,
        ));
    }
    let value = p.expression()?;
    if !starts_alias(p, true)? {
        return Ok(value);
    }
    // SQLite exposes the original label spelling even for folded names.
    let alias = if p.current().quote.is_some() {
        p.expect_name()?
    } else {
        let label = p.concrete_rule("sql-output-alias", |p| Ok(text(p.expect_name()?)))?;
        label
            .origin
            .as_ref()
            .and_then(|origin| {
                let &(start, end) = origin.spans.first()?;
                origin.source.get(start..end)
            })
            .unwrap_or_else(|| label.str("value").unwrap_or_default())
            .to_owned()
    };
    Ok(Node::new("SqlAlias")
        .with("value", value)
        .with("alias", alias))
}

// Without the input schema an unqualified WHERE reference can mean an
// input column or a result label.
pub(super) fn check_references(projection: &Node, condition: &Node, line: usize) -> Parsed<()> {
    let mut labels = HashSet::new();
    walk(projection, |part| {
        if part.is("SqlAlias") {
            labels.insert(part.str("alias").unwrap_or_default().to_ascii_lowercase());
        }
    });
    if labels.is_empty() {
        return Ok(());
    }
    let mut ambiguous = None;
    walk(condition, |part| {
        if part.is("Name")
            && part.texts("parts").len() <= 1
            && let Some(name) = part.str("name")
            && labels.contains(&name.to_ascii_lowercase())
        {
            ambiguous.get_or_insert_with(|| name.to_string());
        }
    });
    if let Some(name) = ambiguous {
        return Err(GrammarError::syntax(
            format!("Ambiguous SQL output alias {name} in WHERE"),
            line,
        ));
    }
    Ok(())
}
