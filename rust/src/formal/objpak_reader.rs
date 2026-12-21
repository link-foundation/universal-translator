//! A verified embedded library acquires its contract independently of its caller.
use super::objpak_runtime;
use super::parser::{Parsed, Parser};
use super::{
    languages::{Blocks, Syntax},
    lexer::{Token, TokenType, tokenize, with_symbols},
};
use crate::meta::{GrammarError, Node, name};

fn library_tokens(source: &str, syntax: &Syntax) -> Result<Vec<Token>, GrammarError> {
    let lexical = with_symbols(syntax, &[">>>", "^", "~"]);
    let normalized;
    let source = if matches!(syntax.id, "javascript" | "typescript") {
        normalized = source.replace(['\u{2028}', '\u{2029}'], "\n");
        normalized.as_str()
    } else {
        source
    };
    Ok(tokenize(source, &lexical)?
        .into_iter()
        .filter(|token| {
            token.kind != TokenType::End
                && !(matches!(syntax.id, "javascript" | "typescript")
                    && token.kind == TokenType::Comment)
                && (syntax.blocks == Blocks::Indentation || token.kind != TokenType::Newline)
        })
        .collect())
}

fn significant_break(tokens: &[Token], index: usize, language: &str) -> bool {
    if !matches!(language, "javascript" | "typescript") || index == 0 {
        return false;
    }
    let previous = &tokens[index - 1];
    let token = &tokens[index];
    (matches!(
        previous.value.as_str(),
        "return" | "throw" | "break" | "continue" | "yield"
    ) || matches!(token.value.as_str(), "++" | "--"))
        && previous.line != token.line
}

pub(crate) fn library_end(
    source: &str,
    start: usize,
    definition: &str,
    syntax: &Syntax,
) -> Option<usize> {
    // A later adapter can contain character constants outside the portable
    // lexer. Verify the emitted library in isolation, including its line end.
    if matches!(syntax.id, "c" | "objc" | "zig") {
        let body = definition.trim_end();
        let tail = &source[start..];
        if let Some(after) = tail
            .strip_prefix(body)
            .or_else(|| tail.strip_prefix(&body.replace('\n', "\r\n")))
            && (after.is_empty() || after.starts_with('\n') || after.starts_with("\r\n"))
        {
            return Some(source.len() - after.len());
        }
    }
    let expected = library_tokens(definition, syntax).ok()?;
    let actual = library_tokens(&source[start..], syntax).ok()?;
    if actual.len() < expected.len()
        || !expected
            .iter()
            .zip(&actual)
            .enumerate()
            .all(|(index, (a, b))| {
                a.kind == b.kind
                    && (matches!(a.kind, TokenType::Indent | TokenType::Dedent)
                        || a.value == b.value)
                    && a.quote == b.quote
                    && a.style == b.style
                    && joined_words(&expected, index) == joined_words(&actual, index)
                    && significant_break(&expected, index, syntax.id)
                        == significant_break(&actual, index, syntax.id)
            })
    {
        return None;
    }
    let end = actual[..expected.len()]
        .iter()
        .filter_map(|t| t.raw_span.map(|(_, end)| end))
        .max()?;
    let byte_end = source[start..]
        .char_indices()
        .nth(end)
        .map_or(source.len() - start, |(offset, _)| offset);
    Some(start + byte_end)
}

fn joined_words(tokens: &[Token], index: usize) -> bool {
    if index == 0 {
        return false;
    }
    let previous = &tokens[index - 1];
    let token = &tokens[index];
    matches!(previous.kind, TokenType::Name | TokenType::Number)
        && matches!(token.kind, TokenType::Name | TokenType::Number)
        && previous
            .raw_span
            .zip(token.raw_span)
            .is_some_and(|((_, end), (start, _))| end == start)
}

pub(crate) fn top_level(source: &str, start: usize, syntax: &Syntax) -> bool {
    if start > 0 && !matches!(source.as_bytes()[start - 1], b'\r' | b'\n') {
        return false;
    }
    let lexical = with_symbols(syntax, &["^", "~"]);
    let Ok(tokens) = tokenize(&source[..start], &lexical) else {
        return false;
    };
    tokens
        .iter()
        .filter(|t| t.kind == TokenType::Symbol)
        .fold(0, |depth, t| {
            depth
                + match t.value.as_str() {
                    "{" => 1,
                    "}" => -1,
                    _ => 0,
                }
        })
        == 0
}

#[derive(Default)]
pub(crate) struct LibrarySource {
    pub bindings: Vec<String>,
    pub definitions: Vec<(usize, usize)>,
}

pub(crate) fn prepare(source: &str, syntax: &Syntax) -> LibrarySource {
    let language = syntax.id;
    let runtime = match language {
        "objc" => objpak_runtime::OBJC,
        "python" => objpak_runtime::PYTHON,
        "javascript" => objpak_runtime::JAVASCRIPT,
        "rust" => objpak_runtime::RUST,
        _ => {
            return LibrarySource {
                bindings: Vec::new(),
                definitions: Vec::new(),
            };
        }
    };
    let prefix = if language == "objc" {
        "id UtObjpakSet"
    } else if language == "rust" {
        "struct UtObjpakSet"
    } else {
        "class UtObjpakSet"
    };
    let mut bindings = Vec::new();
    let mut definitions = Vec::new();
    for (position, _) in source.match_indices(prefix) {
        let name_start = position
            + if language == "objc" {
                3
            } else if language == "rust" {
                7
            } else {
                6
            };
        let name_end = source[name_start..]
            .find(|c: char| !c.is_ascii_alphanumeric() && c != '_')
            .map_or(source.len(), |end| name_start + end);
        let binding = &source[name_start..name_end];
        if !binding
            .strip_prefix("UtObjpakSet")
            .is_some_and(|suffix| suffix.chars().all(|c| c == '_'))
        {
            continue;
        }
        let definition = runtime.replace("$SET$", binding);
        let Some(start) = position.checked_sub(if language == "rust" {
            "#[derive(Clone)]\n".len()
        } else {
            0
        }) else {
            continue;
        };
        if !top_level(source, start, syntax) {
            continue;
        }
        let Some(end) = library_end(source, start, &definition, syntax) else {
            continue;
        };
        bindings.push(binding.to_owned());
        definitions.push((start, end));
    }
    LibrarySource {
        bindings,
        definitions,
    }
}

// Lexer offsets count characters; definition ranges count original UTF-8 bytes.
// Mask once from the original source so multiple libraries cannot shift ranges.
pub(crate) fn mask_definitions(source: &str, definitions: &[(usize, usize)]) -> String {
    source
        .char_indices()
        .map(|(offset, c)| {
            if !matches!(c, '\n' | '\r')
                && definitions
                    .iter()
                    .any(|&(from, to)| offset >= from && offset < to)
            {
                ' '
            } else {
                c
            }
        })
        .collect()
}

pub(crate) fn concrete<const N: usize>(
    source: &str,
    language: &str,
    tokens: &[Token],
    productions: Vec<Node>,
    libraries: [(&LibrarySource, &str); N],
) -> Node {
    let ranges = libraries
        .iter()
        .flat_map(|(library, _)| &library.definitions)
        .map(|&(start, end)| {
            (
                source[..start].chars().count(),
                source[..end].chars().count(),
            )
        })
        .collect::<Vec<_>>();
    let tokens = tokens
        .iter()
        .filter(|token| {
            !token.raw_span.is_some_and(|(start, end)| {
                ranges.iter().any(|&(from, to)| start >= from && end <= to)
            })
        })
        .cloned()
        .collect::<Vec<_>>();
    let mut syntax =
        crate::concrete_syntax::concrete_syntax(source, language, &tokens, productions);
    let mut children = syntax.node_list("children");
    let mut productions = syntax.node_list("productions");
    for (library, rule) in libraries {
        for &(start, end) in &library.definitions {
            children = children
                .into_iter()
                .flat_map(|child| {
                    let from = child.number("start").unwrap_or_default() as usize;
                    let to = child.number("end").unwrap_or_default() as usize;
                    if !child.is("Trivia") || from > start || to < end {
                        return vec![child];
                    }
                    let mut split = Vec::new();
                    if from < start {
                        split.push(
                            child
                                .clone()
                                .with("end", start as f64)
                                .with("text", &source[from..start]),
                        );
                    }
                    split.push(
                        Node::new("Token")
                            .with("type", "library-definition")
                            .with("start", start as f64)
                            .with("end", end as f64)
                            .with("text", &source[start..end]),
                    );
                    if to > end {
                        split.push(
                            child
                                .with("start", end as f64)
                                .with("text", &source[end..to]),
                        );
                    }
                    split
                })
                .collect();
            productions.push(
                Node::new("Production")
                    .with("rule", rule)
                    .with("concept", "LibraryDefinition")
                    .with("start", start as f64)
                    .with("end", end as f64),
            );
        }
    }
    syntax.set("children", children);
    syntax.set("productions", productions);
    syntax
}

impl Parser {
    // is_at only accepts symbols and names. Match numeric offsets without
    // accepting a string literal containing the same digit.
    fn matches_arguments(&self, values: &[&str]) -> bool {
        values.iter().enumerate().all(|(i, value)| {
            if *value == "1" {
                self.kind(i) == TokenType::Number && self.value(i) == "1"
            } else {
                self.is_at(value, i)
            }
        })
    }

    fn sliced_arguments(&mut self, owner: &str, member: &str) -> Parsed<Option<Node>> {
        if !self.is(owner) || !self.is_at(".", 1) || !self.is_at(member, 2) {
            return Ok(None);
        }
        let slice = [owner, ".", member, "[", "1", ":", "]"];
        let sliced = self.matches_arguments(&slice);
        if !sliced && (owner == "sys" || self.is_at("[", 3)) {
            return Ok(None);
        }
        if self.tokens.windows(2).enumerate().any(|(i, pair)| {
            pair[0].kind == TokenType::Name
                && pair[0].value == owner
                && (i == 0 || self.tokens[i - 1].value != "import")
                && pair[1].value != "."
        }) {
            return Err(GrammarError::new(format!(
                "Expected unshadowed {owner}.{member}"
            )));
        }
        self.position += if sliced { slice.len() } else { 3 };
        Ok(Some(
            Node::new("ProcessArguments").with("includeProgram", !sliced),
        ))
    }

    pub(crate) fn objpak_primary(&mut self) -> Parsed<Option<Node>> {
        if self.syntax.id == "python" && self.is("(") && self.is_at(":=", 2) {
            self.position += 1;
            let variable = self.expect_name()?;
            self.expect(":=")?;
            let value = self.expression()?;
            self.expect(")")?;
            if !value.is("Binary")
                || !matches!(value.str("operator"), Some("add" | "subtract"))
                || !value.node("left").is_some_and(|v| v.is_name(&variable))
                || value.node("right").and_then(|n| n.number("value")) != Some(1.0)
            {
                return Err(GrammarError::new(
                    "Assignment expressions currently support unit updates of their own variable",
                ));
            }
            return Ok(Some(
                Node::new("Update")
                    .with("operand", name(variable))
                    .with(
                        "delta",
                        if value.str("operator") == Some("add") {
                            1.0
                        } else {
                            -1.0
                        },
                    )
                    .with("prefix", true),
            ));
        }
        if self.syntax.id == "python" {
            return self.sliced_arguments("sys", "argv");
        }
        if self.syntax.id == "go" {
            return self.sliced_arguments("os", "Args");
        }
        if self.syntax.id != "rust" {
            return Ok(None);
        }
        for include in [true, false] {
            let mut values = vec!["std", "::", "env", "::", "args", "(", ")"];
            if !include {
                values.extend([".", "skip", "(", "1", ")"]);
            }
            values.extend([
                ".", "collect", "::", "<", "Vec", "<", "String", ">>", "(", ")",
            ]);
            if self.matches_arguments(&values) {
                self.position += values.len();
                return Ok(Some(
                    Node::new("ProcessArguments").with("includeProgram", include),
                ));
            }
        }
        if !self.is("{") {
            return Ok(None);
        }
        let body = self.block()?;
        let statements = body.nodes("statements");
        if matches!(statements.len(), 2 | 3) {
            let prefix = statements.len() == 2;
            let assignment = &statements[if prefix { 0 } else { 1 }];
            let variable = assignment.str("name").unwrap_or_default();
            let result = statements.last().and_then(|n| n.node("value"));
            let valid_result = if prefix {
                result.is_some_and(|r| r.is_name(variable))
            } else {
                statements[0].is("Declaration")
                    && statements[0]
                        .node("value")
                        .is_some_and(|v| v.is_name(variable))
                    && result
                        .is_some_and(|r| r.is_name(statements[0].str("name").unwrap_or_default()))
            };
            if assignment.is("Assignment")
                && matches!(assignment.str("operator"), Some("+=" | "-="))
                && assignment.node("value").and_then(|v| v.number("value")) == Some(1.0)
                && valid_result
            {
                return Ok(Some(
                    Node::new("Update")
                        .with("operand", name(variable))
                        .with(
                            "delta",
                            if assignment.str("operator") == Some("+=") {
                                1.0
                            } else {
                                -1.0
                            },
                        )
                        .with("prefix", prefix),
                ));
            }
        }
        Err(GrammarError::new(
            "A value block currently supports only a numeric unit update",
        ))
    }
}
