//! C definition lists and optional C++17 representations of X-macro tables.
use crate::meta::{GrammarError, Node};
use regex::Regex;
use std::sync::LazyLock;

/// Select the representation of standalone C macro definitions.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum CppMacros {
    /// Retain preprocessor expansion and the calling convention.
    #[default]
    Preserve,
    /// Convert regular tables to token arrays and preserve other definitions.
    Auto,
    /// An array of rows of string views containing the original tokens.
    Constexpr,
    /// An array of tuples of evaluated constant expressions.
    Values,
    /// A template that invokes a visitor with each row.
    Visitor,
    /// A constexpr variable or generic lambda for expression macros.
    Inline,
}

impl std::str::FromStr for CppMacros {
    type Err = String;
    fn from_str(text: &str) -> Result<Self, Self::Err> {
        Ok(match text {
            "preserve" => Self::Preserve,
            "auto" => Self::Auto,
            "constexpr" => Self::Constexpr,
            "values" => Self::Values,
            "visitor" => Self::Visitor,
            "inline" => Self::Inline,
            _ => return Err(format!("Unknown C++ macro strategy: {text}")),
        })
    }
}

fn read_directive(line: &str) -> Option<Node> {
    static ONCE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^#\s*pragma\s+once$").unwrap());
    static INCLUDE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#"^#\s*include\s*(<[^>]+>|"[^"]+")$"#).unwrap());
    if line.starts_with("//")
        || (line.starts_with("/*")
            && line[2..]
                .split_once("*/")
                .is_some_and(|(_, tail)| tail.is_empty()))
    {
        return Some(Node::new("CHeaderComment").with("spelling", line));
    }
    if ONCE.is_match(line) {
        return Some(Node::new("CPragmaOnce"));
    }
    if let Some(include) = INCLUDE.captures(line) {
        return Some(Node::new("CHeaderInclude").with("path", &include[1]));
    }
    static DEFINE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^#\s*define\s+([A-Za-z_]\w*)(\([^)]*\))?(.*)$").unwrap());
    let captures = DEFINE.captures(line)?;
    let parameters = captures.get(2).map_or("", |m| m.as_str());
    if parameters.is_empty() && captures[3].starts_with('(') {
        return None;
    }
    Some(
        Node::new("CDefine")
            .with("name", &captures[1])
            .with("parameters", parameters)
            .with("replacement", captures[3].trim()),
    )
}

pub(crate) fn read(source: &str, language: &str) -> Option<Node> {
    if !matches!(language, "c" | "cpp") || !source.contains("define") {
        return None;
    }
    static START: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^#\s*ifndef\s+([a-zA-Z_]\w*)$").unwrap());
    static GUARD: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^#\s*define\s+([a-zA-Z_]\w*)$").unwrap());
    static END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^#\s*endif\b(.*)$").unwrap());
    let mut definitions = Vec::new();
    let lines = source.replace("\r\n", "\n").replace("\\\n", "");
    let lines = if source.ends_with('\\') {
        lines.strip_suffix('\\')?
    } else {
        &lines
    };
    let mut lines = lines.lines().map(str::trim).filter(|s| !s.is_empty());
    let mut guarded = false;
    let mut closed = false;
    let mut macros = false;
    while let Some(line) = lines.next() {
        if let Some(start) = START.captures(line) {
            let name = GUARD.captures(lines.next()?)?;
            if guarded || macros || name[1] != start[1] {
                return None;
            }
            guarded = true;
            definitions.push(Node::new("CGuardStart").with("name", &name[1]));
            continue;
        }
        if guarded
            && !closed
            && let Some(end) = END.captures(line)
        {
            let comment = end[1].trim();
            if !comment.is_empty() && !read_directive(comment)?.is("CHeaderComment") {
                return None;
            }
            definitions.push(Node::new("CGuardEnd").with("comment", comment));
            closed = true;
            continue;
        }
        let node = read_directive(line)?;
        if closed && !node.is("CHeaderComment") {
            return None;
        }
        macros |= node.is("CDefine");
        definitions.push(node);
    }
    (macros && (!guarded || closed))
        .then(|| Node::new("CDefinitions").with("definitions", definitions))
}

fn tokens_of(text: &str) -> Option<Vec<&str>> {
    static TOKENS: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#""(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|/\*.*?\*/|//.*|[A-Za-z_]\w*|\s+|."#)
            .unwrap()
    });
    let tokens: Vec<_> = TOKENS.find_iter(text).map(|m| m.as_str()).collect();
    let mut clean = Vec::new();
    for (index, &token) in tokens.iter().enumerate() {
        if matches!(token, "\"" | "'" | "#")
            || (token == "/" && tokens.get(index + 1) == Some(&"*"))
        {
            return None;
        }
        clean.push(if token.starts_with('/') && token.len() > 1 {
            " "
        } else {
            token
        });
    }
    Some(clean)
}

fn rows_of(parameters: &str, replacement: &str) -> Option<Vec<Vec<String>>> {
    static PARAM: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^\(\s*([A-Za-z_]\w*)\s*\)$").unwrap());
    let callback = PARAM.captures(parameters)?.get(1)?.as_str();
    let tokens = tokens_of(replacement)?;
    let mut pos = 0;
    let mut rows: Vec<Vec<String>> = Vec::new();
    let skip = |pos: &mut usize| {
        while tokens.get(*pos).is_some_and(|s| s.trim().is_empty()) {
            *pos += 1;
        }
    };
    skip(&mut pos);
    while pos < tokens.len() {
        if tokens[pos] != callback {
            return None;
        }
        pos += 1;
        skip(&mut pos);
        if tokens.get(pos) != Some(&"(") {
            return None;
        }
        pos += 1;
        let mut row = Vec::new();
        let mut depth = 1;
        let mut start = pos;
        while depth > 0 {
            let token = *tokens.get(pos)?;
            if token == callback {
                return None;
            }
            if token == "(" {
                depth += 1;
            }
            if token == ")" {
                depth -= 1;
            }
            if depth == 0 || (depth == 1 && token == ",") {
                let field = tokens[start..pos].concat();
                if field.trim().is_empty() {
                    return None;
                }
                row.push(field.trim().to_owned());
                start = pos + 1;
            }
            pos += 1;
        }
        if rows.first().is_some_and(|first| first.len() != row.len()) {
            return None;
        }
        rows.push(row);
        skip(&mut pos);
    }
    (!rows.is_empty()).then_some(rows)
}

fn table(name: &str, rows: &[Vec<String>], strategy: CppMacros) -> String {
    if strategy == CppMacros::Visitor {
        let calls = rows
            .iter()
            .map(|row| format!("  visit({});", row.join(", ")))
            .collect::<Vec<_>>()
            .join("\n");
        return format!(
            "template<class Visitor>\nconstexpr void {name}(Visitor&& visit) {{\n{calls}\n}}"
        );
    }
    let values = strategy == CppMacros::Values;
    let row_type = format!("std::array<std::string_view, {}>", rows[0].len());
    let elements = rows
        .iter()
        .map(|row| {
            if values {
                format!("std::make_tuple({})", row.join(", "))
            } else {
                let fields = row
                    .iter()
                    .map(|field| serde_json::to_string(field).unwrap())
                    .collect::<Vec<_>>()
                    .join(", ");
                format!("{row_type}{{{fields}}}")
            }
        })
        .collect::<Vec<_>>()
        .join(",\n  ");
    let array = if values {
        "std::array".to_owned()
    } else {
        format!("std::array<{row_type}, {}>", rows.len())
    };
    format!("inline constexpr auto {name} = {array}{{\n  {elements}\n}};")
}

fn inline_definition(name: &str, parameters: &str, replacement: &str) -> Option<String> {
    static WORD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[_A-Za-z]\w*$").unwrap());
    let tokens = tokens_of(replacement)?;
    if tokens.iter().any(|&token| matches!(token, ";" | "{" | "}"))
        || rows_of(parameters, replacement).is_some_and(|rows| rows.len() > 1)
    {
        return None;
    }
    let text = tokens.concat();
    let expression = text.trim();
    if expression.is_empty() {
        return None;
    }
    if parameters.is_empty() {
        return Some(format!("inline constexpr auto {name} = ({expression});"));
    }
    let params = parameters.strip_prefix('(')?.strip_suffix(')')?.trim();
    let mut args = Vec::new();
    let mut names = std::collections::HashSet::new();
    if !params.is_empty() {
        for word in params.split(',').map(str::trim) {
            if !WORD.is_match(word) || !names.insert(word) {
                return None;
            }
            args.push(format!("auto {word}"));
        }
    }
    let args = args.join(", ");
    Some(format!(
        "inline constexpr auto {name} = []({args}) {{ return ({expression}); }};"
    ))
}

pub(crate) fn write(
    meta: &Node,
    target: &str,
    strategy: CppMacros,
) -> Result<String, GrammarError> {
    if !matches!(target, "c" | "cpp") || (target == "c" && strategy != CppMacros::Preserve) {
        return Err(GrammarError::new(
            "C macro definitions require C or C++ and conversion requires C++",
        ));
    }
    let mut definitions = Vec::new();
    let mut headers = "";
    let mut first = None;
    for definition in meta.nodes("definitions") {
        let field = |key: &str| {
            definition
                .str(key)
                .ok_or_else(|| GrammarError::new("Incomplete C macro definition"))
        };
        if !definition.is("CDefine") {
            definitions.push(match definition.kind.as_str() {
                "CGuardStart" => format!("#ifndef {0}\n#define {0}", field("name")?),
                "CGuardEnd" => format!("#endif {}", field("comment")?)
                    .trim_end()
                    .to_owned(),
                "CHeaderInclude" => format!("#include {}", field("path")?),
                "CPragmaOnce" => "#pragma once".to_owned(),
                "CHeaderComment" => field("spelling")?.to_owned(),
                _ => return Err(GrammarError::new("Unexpected C header directive")),
            });
            continue;
        }
        first.get_or_insert(definitions.len());
        let name = field("name")?;
        let parameters = field("parameters")?;
        let replacement = field("replacement")?;
        if strategy == CppMacros::Inline {
            if let Some(text) = inline_definition(name, parameters, replacement) {
                definitions.push(text);
                continue;
            }
        } else if strategy != CppMacros::Preserve
            && let Some(rows) = rows_of(parameters, replacement)
        {
            headers = match strategy {
                CppMacros::Visitor => "",
                CppMacros::Values => "#include <array>\n#include <tuple>\n",
                _ => "#include <array>\n#include <string_view>\n",
            };
            definitions.push(table(name, &rows, strategy));
            continue;
        }
        if !matches!(strategy, CppMacros::Preserve | CppMacros::Auto) {
            return Err(GrammarError::new(format!(
                "Cannot convert macro {name} using {}",
                format!("{strategy:?}").to_ascii_lowercase()
            )));
        }
        let space = if replacement.is_empty() { "" } else { " " };
        definitions.push(format!("#define {name}{parameters}{space}{replacement}"));
    }
    if let Some(index) = first
        && !headers.is_empty()
    {
        definitions.insert(index, headers.trim_end().to_owned());
    }
    Ok(format!("{}\n", definitions.join("\n")))
}
