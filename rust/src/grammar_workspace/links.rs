//! Fold indented grammar documents into the native Meta Language interchange.
use links_notation::{LiNo, ParserConfig, format_nested, parse_lino_to_links_with_config};
use meta_language::grammar::{Grammar, GrammarFormat, GrammarImportError, interchange};

const ROOT: &str = "grammar-document";

fn invalid(message: impl ToString) -> GrammarImportError {
    GrammarImportError::Parse {
        format: GrammarFormat::MetaLanguage,
        message: message.to_string(),
    }
}

fn read(source: &str) -> Result<Vec<LiNo<String>>, GrammarImportError> {
    parse_lino_to_links_with_config(source, &ParserConfig::without_comments()).map_err(invalid)
}

/// Read an indented document or the original flat Links interchange.
///
/// # Errors
/// Returns an error on malformed notation, multiple documents or invalid rules.
pub fn parse_grammar_links(source: &str) -> Result<Grammar, GrammarImportError> {
    if !source.trim_start().starts_with("grammar-document:") {
        return interchange::parse_grammar_links(source);
    }
    let links = read(source)?;
    let [
        LiNo::Link {
            id: Some(id),
            values,
        },
    ] = links.as_slice()
    else {
        return Err(invalid("Expected a single grammar-document"));
    };
    if id != ROOT {
        return Err(invalid("Expected a single grammar-document"));
    }
    let flat = values
        .iter()
        .map(ToString::to_string)
        .collect::<Vec<_>>()
        .join("\n");
    interchange::parse_grammar_links(&flat)
}

/// Write the shared two-space notation. A named root keeps children together
/// when an ordinary Links parser would expand the paths of an anonymous root.
///
/// # Errors
/// Returns an error when the native grammar exceeds notation parser limits.
pub fn render_grammar_links(grammar: &Grammar) -> Result<String, GrammarImportError> {
    let root = LiNo::Link {
        id: Some(ROOT.to_owned()),
        values: read(&interchange::render_flat_grammar_links(grammar))?,
    };
    Ok(format!("{}\n", format_nested(&[root])))
}
