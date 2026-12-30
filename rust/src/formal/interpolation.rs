//! Interpolated text literals: splitting their text into literal pieces
//! and embedded code, by interpolation style.

use super::languages::Syntax;
use super::lexer::{InterpolationStyle, Token, TokenType, tokenize};
use crate::meta::GrammarError;

type Parsed<T> = Result<T, GrammarError>;

/// A piece of interpolated text: literal text or embedded code.
pub enum Piece {
    Literal(String),
    Code(String),
}

/// Where an embedded expression starts, which bracket closes it, and what
/// the opener keeps of itself in the code.
fn interpolation_openers(
    style: InterpolationStyle,
) -> &'static [(&'static str, char, &'static str)] {
    match style {
        InterpolationStyle::Braces
        | InterpolationStyle::CSharp
        | InterpolationStyle::VisualBasic => &[("{", '}', "")],
        InterpolationStyle::DollarBraces
        | InterpolationStyle::QuotedDollarBraces
        | InterpolationStyle::Kotlin
        | InterpolationStyle::Groovy
        | InterpolationStyle::Dart => &[("${", '}', "")],
        InterpolationStyle::HashBraces => &[("#{", '}', "")],
        InterpolationStyle::Dollar => &[("${", '}', ""), ("{$", '}', "$")],
        InterpolationStyle::BackslashParentheses => &[("\\(", ')', "")],
        InterpolationStyle::DollarDoubled => &[("${", '}', "")],
        InterpolationStyle::DollarParentheses => &[("$(", ')', "")],
        InterpolationStyle::Plain => &[],
    }
}

fn starts_with_at(value: &[char], index: usize, prefix: &str) -> bool {
    prefix
        .chars()
        .enumerate()
        .all(|(offset, character)| value.get(index + offset) == Some(&character))
}

/// Split interpolated text into literal strings and code pieces. Nested
/// brackets inside the embedded expression are balanced, so `"\(f(x))"`
/// works.
pub fn split_interpolation(
    value: &str,
    style: InterpolationStyle,
    nim: bool,
) -> Parsed<Vec<Piece>> {
    Ok(positioned_pieces(value, style, nim)?
        .into_iter()
        .map(|(piece, _)| piece)
        .collect())
}

// Character offsets in the original literal, before decoding its escapes.
pub(super) fn positioned_pieces(
    value: &str,
    style: InterpolationStyle,
    nim: bool,
) -> Parsed<Vec<(Piece, usize)>> {
    let characters: Vec<char> = value.chars().collect();
    let mut pieces = Vec::new();
    let mut literal = String::new();
    let mut index = 0;
    let mut literal_start = 0;
    while index < characters.len() {
        if nim && characters[index] == '\\' {
            literal.push('\\');
            index += 1;
            continue;
        }
        if let Some((code, start, end)) = embedded_code(&characters, index, style)? {
            if !literal.is_empty() {
                pieces.push((Piece::Literal(std::mem::take(&mut literal)), literal_start));
            }
            pieces.push((Piece::Code(code), start));
            literal_start = end;
            index = end;
            continue;
        }
        let length = literal_length(&characters, index, style);
        // A doubled brace stands for one brace.
        if length == 2 && characters[index] != '\\' {
            literal.push(characters[index]);
        } else {
            literal.extend(&characters[index..(index + length).min(characters.len())]);
        }
        index += length;
    }
    if !literal.is_empty() {
        pieces.push((Piece::Literal(literal), literal_start));
    }
    Ok(pieces)
}

/// How many characters of literal text start at `index`: an escape sequence
/// or a doubled brace counts as two.
fn literal_length(value: &[char], index: usize, style: InterpolationStyle) -> usize {
    if style == InterpolationStyle::VisualBasic {
        return if matches!(value[index], '"' | '{' | '}')
            && value.get(index + 1) == Some(&value[index])
        {
            2
        } else {
            1
        };
    }
    let backslash = value[index] == '\\';
    if backslash && style != InterpolationStyle::BackslashParentheses {
        return 2;
    }
    if matches!(
        style,
        InterpolationStyle::Braces | InterpolationStyle::CSharp
    ) && (starts_with_at(value, index, "{{") || starts_with_at(value, index, "}}"))
    {
        return 2;
    }
    if style == InterpolationStyle::DollarDoubled && starts_with_at(value, index, "$$") {
        return 2;
    }
    if backslash && !starts_with_at(value, index, "\\(") {
        2
    } else {
        1
    }
}

/// Code embedded in text at `index`, with the index just after it.
fn embedded_code(
    value: &[char],
    index: usize,
    style: InterpolationStyle,
) -> Parsed<Option<(String, usize, usize)>> {
    if literal_length(value, index, style) == 2 {
        return Ok(None);
    }
    let opener = interpolation_openers(style)
        .iter()
        .find(|(open, _, _)| starts_with_at(value, index, open));
    let Some((open, close, keep)) = opener else {
        let dollar = matches!(
            style,
            InterpolationStyle::Dollar
                | InterpolationStyle::Kotlin
                | InterpolationStyle::Dart
                | InterpolationStyle::Groovy
                | InterpolationStyle::DollarDoubled
                | InterpolationStyle::DollarParentheses
        );
        if dollar
            && value[index] == '$'
            && value
                .get(index + 1)
                .is_some_and(|c| c.is_ascii_alphabetic() || *c == '_')
        {
            let length = value[index + 1..]
                .iter()
                .take_while(|c| c.is_ascii_alphanumeric() || **c == '_')
                .count();
            let code = value[index + 1..index + 1 + length].iter().collect();
            return Ok(Some((code, index + 1, index + 1 + length)));
        }
        return Ok(None);
    };
    let start = index + open.chars().count();
    let end = if has_nested_quotes(style) {
        braced_delimiter_end(value, start, *close, style).ok_or_else(|| {
            GrammarError::syntax(
                if *close == ')' {
                    "Unclosed \"(\" in text"
                } else {
                    "Unclosed \"{\" in text"
                },
                0,
            )
        })?
    } else {
        closing_index(value, start, *close)?
    };
    let code: String = value[start..end - 1].iter().collect();
    Ok(Some((
        format!("{keep}{code}"),
        start - keep.chars().count(),
        end,
    )))
}

/// The index just after the bracket that closes one already opened.
fn closing_index(value: &[char], start: usize, close: char) -> Parsed<usize> {
    let inner = if close == '}' { '{' } else { '(' };
    let mut depth = 1;
    let mut end = start;
    let mut quote = None;
    while end < value.len() && depth > 0 {
        let ch = value[end];
        if let Some(delimiter) = quote {
            if ch == '\\' {
                end += 1;
            } else if ch == delimiter {
                quote = None;
            }
        } else if matches!(ch, '"' | '\'') {
            quote = Some(ch);
        } else if ch == inner {
            depth += 1;
        } else if ch == close {
            depth -= 1;
        }
        end += 1;
    }
    if depth != 0 {
        return Err(GrammarError::syntax(
            format!("Unclosed \"{inner}\" in text"),
            0,
        ));
    }
    Ok(end)
}

// These quoting conventions consume one or two source characters for
// each decoded character. Retain the boundary after each character.
pub(super) fn collapse_pairs(
    raw: &str,
    pair: impl Fn(char, Option<char>) -> Option<(char, usize)>,
) -> (String, Vec<usize>) {
    let mut chars = raw.chars().peekable();
    let mut output = String::new();
    let mut offsets = vec![0];
    let mut consumed = 0;
    while let Some(c) = chars.next() {
        let (value, width) = pair(c, chars.peek().copied()).unwrap_or((c, 1));
        if width == 2 {
            chars.next();
        }
        consumed += width;
        offsets.push(consumed);
        output.push(value);
    }
    (output, offsets)
}

// An inline comment separates tokens in a field without introducing
// a statement. Its delimiters were skipped by the scanner.
pub(super) fn field_tokens(
    code: &str,
    syntax: &Syntax,
    style: InterpolationStyle,
) -> Parsed<Vec<Token>> {
    let mut tokens = if syntax.id == "nim" && code.contains('\\') {
        let (value, offsets) = collapse_pairs(code, |ch, next| match (ch, next) {
            ('\\', Some(c @ ('}' | '{' | ':'))) => Some((c, 2)),
            _ => None,
        });
        let mut items = tokenize(&value, syntax)?;
        for token in &mut items {
            token.raw_span = token
                .raw_span
                .and_then(|(a, b)| Some((*offsets.get(a)?, *offsets.get(b)?)));
        }
        items
    } else {
        tokenize(code, syntax)?
    };
    if has_nested_quotes(style) && style != InterpolationStyle::HashBraces {
        tokens.retain(|t| t.kind != TokenType::Comment);
    }
    Ok(tokens)
}

pub(super) fn has_nested_quotes(style: InterpolationStyle) -> bool {
    matches!(
        style,
        InterpolationStyle::HashBraces
            | InterpolationStyle::DollarBraces
            | InterpolationStyle::QuotedDollarBraces
            | InterpolationStyle::CSharp
            | InterpolationStyle::VisualBasic
            | InterpolationStyle::BackslashParentheses
            | InterpolationStyle::DollarParentheses
            | InterpolationStyle::Kotlin
            | InterpolationStyle::DollarDoubled
            | InterpolationStyle::Dart
            | InterpolationStyle::Groovy
    )
}

// A quoted argument inside a field opens its own context. In C#, VB, Lean and Scala only
// a prefixed string interpolates. Plain strings can contain unmatched braces.
pub(super) fn braced_delimiter_end(
    source: &[char],
    start: usize,
    delimiter: char,
    style: InterpolationStyle,
) -> Option<usize> {
    let vb = style == InterpolationStyle::VisualBasic;
    let swift = style == InterpolationStyle::BackslashParentheses;
    let dollar_prefix = style == InterpolationStyle::CSharp || vb;
    let ruby = style == InterpolationStyle::HashBraces;
    let template = style == InterpolationStyle::DollarBraces;
    let interpolated = if template { '`' } else { '"' };
    let scala = style == InterpolationStyle::DollarDoubled;
    let dart = style == InterpolationStyle::Dart;
    let julia = style == InterpolationStyle::DollarParentheses;
    let lean = style == InterpolationStyle::Braces;
    let slash_comments = !ruby && !vb && !julia && !lean;
    let nested_comments = matches!(
        style,
        InterpolationStyle::Kotlin
            | InterpolationStyle::DollarDoubled
            | InterpolationStyle::Dart
            | InterpolationStyle::BackslashParentheses
    );
    let &(open, close, _) = interpolation_openers(style).first()?;
    let mut pending = vec![(delimiter, true)];
    let mut index = start;
    while let Some(&ch) = source.get(index) {
        let (context, interpolates) = *pending.last()?;
        let escape = if vb {
            context == '"' && starts_with_at(source, index, "\"\"")
        } else {
            ch == '\\' && !(swift && context == '"' && source.get(index + 1) == Some(&'('))
        };
        if escape {
            index += 2;
        } else if ch == context {
            index += 1;
            pending.pop();
            if pending.is_empty() {
                return Some(index);
            }
        } else if matches!(context, '}' | ')') {
            if julia && starts_with_at(source, index, "#=") {
                index = super::comment_syntax::block_comment_end(
                    source,
                    index,
                    &['#', '='],
                    &['=', '#'],
                    true,
                    false,
                )
                .0;
                continue;
            }
            if slash_comments && starts_with_at(source, index, "/*") {
                index = super::comment_syntax::block_comment_end(
                    source,
                    index,
                    &['/', '*'],
                    &['*', '/'],
                    nested_comments,
                    false,
                )
                .0;
                continue;
            }
            if (julia && ch == '#') || (slash_comments && starts_with_at(source, index, "//")) {
                index += source[index..].iter().position(|&c| c == '\n')?;
                continue;
            }
            if (swift || julia) && ch == '(' {
                pending.push((')', false));
            } else if ch == '{' {
                pending.push(('}', false));
            } else if template && ch == '`' {
                pending.push((ch, true));
            } else if matches!(ch, '"' | '\'') {
                let prefix = source.get(index.wrapping_sub(1));
                let interpolates = if dollar_prefix {
                    prefix == Some(&'$')
                } else if lean {
                    source[..index].ends_with(&['s', '!'])
                } else if scala {
                    prefix == Some(&'s')
                } else {
                    true
                };
                pending.push((ch, interpolates));
            }
            index += 1;
        } else if ch == '\n' && !ruby && !vb && context != '`' {
            return None;
        } else if context == '"'
            && interpolates
            && ((dollar_prefix && starts_with_at(source, index, "{{"))
                || (scala && starts_with_at(source, index, "$$")))
        {
            index += 2;
        } else if (context == interpolated || (dart && context == '\''))
            && interpolates
            && starts_with_at(source, index, open)
        {
            pending.push((close, false));
            index += open.len();
        } else {
            index += 1;
        }
    }
    None
}
