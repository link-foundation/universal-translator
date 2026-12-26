//! Shared C/C++ pointer grammar. Delimiters, field selection, character
//! literals, size casts and library operations are distinct Meta nodes.
use super::{
    languages::Syntax,
    lexer::{Token, TokenType, tokenize},
    pointer_aliases,
};
use crate::{
    meta::{
        GrammarError, Node,
        ontology::{library_spellings, ontology},
    },
    source_origins::SourceLocator,
};
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::LazyLock,
};

static CALLS: LazyLock<BTreeMap<&str, &str>> = LazyLock::new(|| {
    ontology()
        .terms_under("c-string-operation")
        .into_iter()
        .flat_map(|op| {
            library_spellings(op, "native-call", Some("c"))
                .into_iter()
                .map(move |name| (name, op))
        })
        .collect()
});

fn atom(token: &Token, previous: Option<&str>, next: Option<&str>, spelling: &str) -> Node {
    let kind = match token.kind {
        TokenType::Text if token.quote == Some('\'') => "CCharacter",
        TokenType::Text => "CString",
        TokenType::Number => "CNumber",
        TokenType::Name if matches!(previous, Some("->" | ".")) => "CField",
        TokenType::Name => {
            if next == Some("(")
                && let Some(operation) = CALLS.get(spelling)
            {
                return Node::new("CStringOperation").with("operation", *operation);
            }
            match spelling {
                "struct" => "CRecordTag",
                "NULL" => "CNullPointer",
                "size_t" => "CSizeType",
                "_Bool" => "CBooleanType",
                "if" => "CBranch",
                "for" => "CIteration",
                "return" => "CResult",
                "continue" => "CContinue",
                _ if next == Some("(") => "CCallee",
                _ => "CIdentifier",
            }
        }
        _ => match spelling {
            "->" => "CIndirectMember",
            "?" => "CConditional",
            "++" => "CIncrement",
            "--" => "CDecrement",
            "*" | "**" => "CIndirection",
            "&" => "CAddress",
            _ => "CPunctuation",
        },
    };
    Node::new(kind).with("spelling", spelling)
}

fn header_name(spelling: &str, cpp: bool) -> Option<&'static str> {
    let name = spelling
        .strip_prefix('#')?
        .trim_start()
        .strip_prefix("include")?
        .trim_start()
        .strip_prefix('<')?
        .trim_end()
        .strip_suffix('>')?;
    match name {
        "string.h" | "cstring" => Some(if cpp { "cstring" } else { "string.h" }),
        "stddef.h" | "cstddef" => Some(if cpp { "cstddef" } else { "stddef.h" }),
        "stdbool.h" => Some("stdbool.h"),
        _ => None,
    }
}

struct Reader<'a> {
    cpp: bool,
    chars: Vec<char>,
    tokens: Vec<&'a Token>,
    index: usize,
    position: usize,
    locate: SourceLocator,
}
impl Reader<'_> {
    // Keep the span of the full C++ spelling while lowering the parsing
    // view to the same library, type and pointer nodes as the C reader.
    fn cpp_node(&mut self, spelling: &str) -> Option<Node> {
        let next = &self.tokens[self.index..];
        let at = |values: &[&str]| {
            values
                .iter()
                .enumerate()
                .all(|(i, v)| next.get(i).is_some_and(|t| t.value == *v))
        };
        let (entry, count) = match spelling {
            "std" if at(&["::"]) => {
                let member = next.get(1)?;
                let after = next.get(2).map(|t| t.value.as_str());
                if member.value != "size_t"
                    && !(CALLS.contains_key(member.value.as_str()) && after == Some("("))
                {
                    return None;
                }
                (atom(member, None, after, &member.value), 2)
            }
            "static_cast" if at(&["<", "std", "::", "size_t", ">", "("]) => (
                Node::new("CGroup")
                    .with(
                        "parts",
                        vec![
                            Node::new("CSizeType")
                                .with("before", "")
                                .with("spelling", "size_t"),
                        ],
                    )
                    .with("tail", ""),
                5,
            ),
            "nullptr" => (Node::new("CNullPointer").with("spelling", "NULL"), 0),
            _ => return None,
        };
        self.index += count;
        self.position = self.tokens[self.index - 1].raw_span?.1;
        Some(entry)
    }

    fn group(&mut self, kind: &str, close: &str, depth: usize) -> Option<Node> {
        if depth > 128 {
            return None;
        }
        let mut parts = Vec::new();
        let mut tail = None;
        while let Some(&token) = self.tokens.get(self.index) {
            let (start, end) = token.raw_span?;
            let spelling = self.chars[start..end].iter().collect::<String>();
            let before = self.chars[self.position..start].iter().collect::<String>();
            self.position = end;
            self.index += 1;
            if spelling == close {
                tail = Some(before);
                break;
            }
            if self.cpp
                && token.kind == TokenType::Name
                && let Some(entry) = self.cpp_node(&spelling)
            {
                let mut part = entry.with("before", before);
                part.origin = Some(self.locate.range(start, self.position));
                parts.push(part);
                continue;
            }
            if self.cpp
                && matches!(
                    spelling.as_str(),
                    "::" | "static_cast" | "class" | "namespace" | "template" | "new" | "delete"
                )
            {
                return None;
            }
            let entry = match spelling.as_str() {
                ")" | "]" | "}" => return None,
                "(" => self.group("CGroup", ")", depth + 1)?,
                "[" => self.group("CIndex", "]", depth + 1)?,
                "{" => self.group("CBlock", "}", depth + 1)?,
                _ => atom(
                    token,
                    self.index
                        .checked_sub(2)
                        .map(|i| self.tokens[i].value.as_str()),
                    self.tokens.get(self.index).map(|t| t.value.as_str()),
                    &spelling,
                ),
            };
            let mut part = entry.with("before", before);
            part.origin = Some(self.locate.range(start, self.position));
            parts.push(part);
        }
        let tail = if close.is_empty() {
            self.chars[self.position..].iter().collect()
        } else {
            tail?
        };
        Some(Node::new(kind).with("parts", parts).with("tail", tail))
    }
}

pub(super) fn read(source: &str, syntax: &Syntax) -> Option<Node> {
    if !matches!(syntax.id, "cpp" | "c") {
        return None;
    }
    let mut language = syntax.clone();
    let cpp = syntax.id == "cpp";
    language.quotes = &['"', '\''];
    let tokens = tokenize(source, &language).ok()?;
    let unit = if cpp && let Some(fragment) = pointer_aliases::fragment(&tokens) {
        fragment
    } else {
        if cpp
            && !tokens
                .iter()
                .any(|t| t.kind == TokenType::Symbol && t.value == "->")
        {
            return None;
        }
        if tokens
            .iter()
            .any(|t| t.kind == TokenType::Directive && header_name(&t.value, cpp).is_none())
        {
            return None;
        }
        if !source.trim_start().starts_with('*')
            && source.trim() != "continue;"
            && !tokens.iter().any(|t| {
                t.quote == Some('\'')
                    || (t.kind == TokenType::Symbol
                        && matches!(t.value.as_str(), "->" | "**" | "?"))
                    || (t.kind == TokenType::Name
                        && (t.value == "struct" || CALLS.contains_key(t.value.as_str())))
            })
        {
            return None;
        }
        let mut reader = Reader {
            cpp,
            chars: source.chars().collect(),
            tokens: tokens.iter().filter(|t| t.raw_span.is_some()).collect(),
            position: 0,
            index: 0,
            locate: SourceLocator::new(source),
        };
        let mut unit = reader.group("CTranslationUnit", "", 0)?;
        unit.origin = Some(reader.locate.range(0, reader.chars.len()));
        unit
    };
    Some(
        Node::new("SourceProgram")
            .with("language", syntax.id)
            .with("items", vec![unit])
            .with(
                "syntax",
                crate::concrete_syntax::concrete_syntax(source, syntax.id, &tokens, Vec::new()),
            ),
    )
}

fn compose(entry: &Node, cpp: bool, headers: &mut BTreeSet<&str>) -> Result<String, GrammarError> {
    let (open, close) = match entry.kind.as_str() {
        "CTranslationUnit" => ("", ""),
        "CGroup" => ("(", ")"),
        "CIndex" => ("[", "]"),
        "CBlock" => ("{", "}"),
        "CPunctuation" if entry.str("spelling").is_some_and(|s| s.starts_with('#')) => {
            let spelling = entry.str("spelling").unwrap_or_default();
            return Ok(header_name(spelling, cpp)
                .map_or_else(|| spelling.to_owned(), |name| format!("#include <{name}>")));
        }
        "CStringOperation" => {
            headers.insert("cstring");
            let operation = entry.str("operation").unwrap_or_default();
            let language = if cpp { "cpp" } else { "c" };
            return library_spellings(operation, "native-call", Some(language))
                .first()
                .map(|name| (*name).to_owned())
                .ok_or_else(|| {
                    GrammarError::new(format!("Unknown C library operation {operation}"))
                });
        }
        "CSizeType" if cpp => {
            headers.insert("cstddef");
            return Ok("std::size_t".to_owned());
        }
        "CNullPointer" if cpp => return Ok("nullptr".to_owned()),
        "CBooleanType" if cpp => return Ok("bool".to_owned()),
        _ => return Ok(entry.str("spelling").unwrap_or_default().to_owned()),
    };
    let mut result = open.to_owned();
    let parts = entry.nodes("parts");
    for (i, p) in parts.iter().enumerate() {
        result.push_str(p.str("before").unwrap_or_default());
        if cpp
            && p.is("CGroup")
            && let [ty] = p.nodes("parts").as_slice()
            && ty.is("CSizeType")
            && parts.get(i + 1).is_some_and(|next| next.is("CGroup"))
        {
            result.push_str(&format!("static_cast<{}>", compose(ty, cpp, headers)?));
        } else {
            result.push_str(&compose(p, cpp, headers)?);
        }
    }
    result.push_str(entry.str("tail").unwrap_or_default());
    result.push_str(close);
    Ok(result)
}

pub(super) fn write(program: &Node, target: &str) -> Option<Result<String, GrammarError>> {
    let unit = program.node("main")?.nodes("statements").first().copied()?;
    if unit.is("ReferenceFragment") {
        return Some(pointer_aliases::write(unit, target));
    }
    if !unit.is("CTranslationUnit") {
        return None;
    }
    if !matches!(target, "cpp" | "c") {
        return Some(Err(GrammarError::new(format!(
            "{target} cannot spell native pointer expressions"
        ))));
    }
    let mut headers = BTreeSet::new();
    let mut body = match compose(unit, target == "cpp", &mut headers) {
        Ok(text) => text,
        Err(error) => return Some(Err(error)),
    };
    if !body.ends_with('\n') {
        body.push('\n');
    }
    if target == "cpp" && unit.nodes("parts").iter().any(|item| item.is("CBlock")) {
        for part in unit.nodes("parts") {
            if part.is("CPunctuation")
                && let Some(name) = part.str("spelling").and_then(|s| header_name(s, true))
            {
                headers.remove(name);
            }
        }
        for name in headers.iter().rev() {
            body.insert_str(0, &format!("#include <{name}>\n"));
        }
    }
    Some(Ok(body))
}
