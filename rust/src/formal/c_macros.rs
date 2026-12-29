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
        LazyLock::new(|| Regex::new(r"(?s)^#\s*define\s+([A-Za-z_]\w*)(\([^)]*\))?(.*)$").unwrap());
    let captures = DEFINE.captures(line)?;
    let parameters = captures.get(2).map_or("", |m| m.as_str());
    if parameters.is_empty() && captures[3].starts_with('(') {
        return None;
    }
    let definition = Node::new("CDefine")
        .with("name", &captures[1])
        .with("parameters", parameters);
    let replacement = captures[3].trim();
    Some(
        if let Some((rows, tail)) = read_table(parameters, replacement) {
            definition.with("rows", rows).with("tail", tail)
        } else {
            definition.with("replacement", replacement)
        },
    )
}

// Phase 3 replaces a complete block comment with whitespace. Its
// internal line breaks are not preprocessor directive boundaries.
fn directive_lines(source: &str) -> Option<Vec<&str>> {
    static PARTS: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#""(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|/\*(?s:.*?)\*/|/\*|//.*|\n"#).unwrap()
    });
    let mut start = 0;
    let mut lines = Vec::new();
    for part in PARTS.find_iter(source) {
        match part.as_str() {
            "/*" => return None,
            "\n" => {
                lines.push(source[start..part.start()].trim());
                start = part.end();
            }
            _ => {}
        }
    }
    lines.push(source[start..].trim());
    Some(lines)
}

// Validate the nesting while leaving flag evaluation to the preprocessor.
// Each stack entry tracks whether the group has already reached #else.
fn read_conditional(directive: &str, argument: &str, branches: &mut Vec<bool>) -> Option<Node> {
    let tokens = tokens_of(argument.trim())?;
    let test: String = tokens.iter().map(|t| without_comment(t)).collect();
    let test = test.trim();
    match directive {
        "else" | "elif" => {
            let seen = branches.last_mut()?;
            if *seen || (directive == "elif") == test.is_empty() {
                return None;
            }
            *seen = directive == "else";
        }
        "endif" => {
            if !test.is_empty() {
                return None;
            }
            branches.pop()?;
        }
        _ => {
            static WORD: LazyLock<Regex> =
                LazyLock::new(|| Regex::new(r"^[A-Za-z_][A-Za-z_0-9]*$").unwrap());
            if test.is_empty() || (directive != "if" && !WORD.is_match(test)) {
                return None;
            }
            branches.push(false);
        }
    }
    let parts: Vec<String> = tokens.into_iter().map(str::to_owned).collect();
    Some(
        Node::new("CHeaderConditional")
            .with("directive", directive)
            .with("tokens", parts),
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
    static END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?s)^#\s*endif\b(.*)$").unwrap());
    let mut definitions = Vec::new();
    static CONDITIONAL: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?s)^#\s*(if|ifndef|ifdef|elif|else|endif)\b(.*)$").unwrap());
    let mut branches = Vec::new();
    let lines = source.replace("\r\n", "\n").replace("\\\n", "");
    let lines = if source.ends_with('\\') {
        lines.strip_suffix('\\')?
    } else {
        &lines
    };
    let mut lines = directive_lines(lines)?
        .into_iter()
        .filter(|s| !s.is_empty())
        .peekable();
    let mut guarded = false;
    let mut closed = false;
    let mut macros = false;
    while let Some(line) = lines.next() {
        if !guarded
            && !macros
            && branches.is_empty()
            && let Some(start) = START.captures(line)
            && let Some(name) = lines.peek().and_then(|line| GUARD.captures(line))
            && name[1] == start[1]
        {
            lines.next();
            guarded = true;
            definitions.push(Node::new("CGuardStart").with("name", &name[1]));
            continue;
        }
        if guarded
            && !closed
            && branches.is_empty()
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
        let node = if let Some(parts) = CONDITIONAL.captures(line) {
            read_conditional(&parts[1], &parts[2], &mut branches)?
        } else {
            read_directive(line)?
        };
        if closed && !node.is("CHeaderComment") {
            return None;
        }
        macros |= node.is("CDefine");
        definitions.push(node);
    }
    (macros && branches.is_empty() && (!guarded || closed))
        .then(|| Node::new("CDefinitions").with("definitions", definitions))
}

fn tokens_of(text: &str) -> Option<Vec<&str>> {
    static TOKENS: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#""(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|/\*(?s:.*?)\*/|//.*|[A-Za-z_]\w*|\s+|."#)
            .unwrap()
    });
    let tokens: Vec<_> = TOKENS.find_iter(text).map(|m| m.as_str()).collect();
    for (index, &token) in tokens.iter().enumerate() {
        if matches!(token, "\"" | "'" | "#")
            || (token == "/" && tokens.get(index + 1) == Some(&"*"))
        {
            return None;
        }
    }
    Some(tokens)
}

fn without_comment(token: &str) -> &str {
    if token.starts_with('/') && token.len() > 1 {
        " "
    } else {
        token
    }
}

fn read_table(parameters: &str, replacement: &str) -> Option<(Vec<Node>, String)> {
    static PARAM: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^\(\s*([A-Za-z_]\w*)\s*\)$").unwrap());
    let callback = PARAM.captures(parameters)?.get(1)?.as_str();
    let tokens = tokens_of(replacement)?;
    let mut pos = 0;
    let mut rows: Vec<Node> = Vec::new();
    let skip = |pos: &mut usize| {
        let start = *pos;
        while tokens
            .get(*pos)
            .is_some_and(|s| without_comment(s).trim().is_empty())
        {
            *pos += 1;
        }
        tokens[start..*pos].concat()
    };
    let mut before = skip(&mut pos);
    while pos < tokens.len() {
        if tokens[pos] != callback {
            return None;
        }
        pos += 1;
        let gap = skip(&mut pos);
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
                let field = &tokens[start..pos];
                if field.iter().all(|s| without_comment(s).trim().is_empty()) {
                    return None;
                }
                let parts: Vec<String> = field.iter().map(|s| (*s).to_owned()).collect();
                row.push(Node::new("CMacroField").with("tokens", parts));
                start = pos + 1;
            }
            pos += 1;
        }
        if rows
            .first()
            .is_some_and(|first| first.nodes("fields").len() != row.len())
        {
            return None;
        }
        rows.push(
            Node::new("CMacroRow")
                .with("before", before)
                .with("gap", gap)
                .with("fields", row),
        );
        before = skip(&mut pos);
    }
    (!rows.is_empty()).then_some((rows, before))
}

fn replacement_of(definition: &Node, parameters: &str) -> Result<String, GrammarError> {
    if definition.get("rows").is_none() {
        return definition
            .str("replacement")
            .map(str::to_owned)
            .ok_or_else(|| GrammarError::new("Incomplete C macro definition"));
    }
    let callback = parameters
        .strip_prefix('(')
        .and_then(|p| p.strip_suffix(')'))
        .ok_or_else(|| GrammarError::new("Missing macro callback"))?
        .trim();
    let mut result = String::new();
    for row in definition.nodes("rows") {
        result.push_str(row.str("before").unwrap_or_default());
        result.push_str(callback);
        result.push_str(row.str("gap").unwrap_or_default());
        result.push('(');
        let args: Vec<_> = row
            .nodes("fields")
            .iter()
            .map(|f| f.texts("tokens").concat())
            .collect();
        result.push_str(&args.join(","));
        result.push(')');
    }
    result.push_str(definition.str("tail").unwrap_or_default());
    Ok(result)
}

fn with_comments(
    definition: &Node,
    parameters: &str,
    text: String,
) -> Result<String, GrammarError> {
    let replacement = replacement_of(definition, parameters)?;
    if !replacement.contains('/') {
        return Ok(text);
    }
    let mut comments: Vec<_> = tokens_of(&replacement)
        .unwrap_or_default()
        .into_iter()
        .filter(|&s| without_comment(s) != s)
        .collect();
    comments.push(&text);
    Ok(comments.join("\n"))
}

fn table_values(definition: &Node) -> Option<Vec<Vec<String>>> {
    let mut rows: Vec<Vec<String>> = Vec::new();
    for row in definition.nodes("rows") {
        let mut values = Vec::new();
        for field in row.nodes("fields") {
            let text: String = field
                .texts("tokens")
                .iter()
                .map(|token| without_comment(token))
                .collect();
            if text.trim().is_empty() {
                return None;
            }
            values.push(text.trim().to_owned());
        }
        if values.is_empty() || rows.first().is_some_and(|r| r.len() != values.len()) {
            return None;
        }
        rows.push(values);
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
    if tokens.iter().any(|&token| matches!(token, ";" | "{" | "}")) {
        return None;
    }
    let text: String = tokens.into_iter().map(without_comment).collect();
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
        if definition.is("CHeaderConditional") {
            first.get_or_insert(definitions.len());
        }
        if !definition.is("CDefine") {
            definitions.push(match definition.kind.as_str() {
                "CHeaderConditional" => format!(
                    "#{} {}",
                    field("directive")?,
                    definition.texts("tokens").concat()
                )
                .trim_end()
                .to_owned(),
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
        if strategy == CppMacros::Inline {
            if definition.nodes("rows").len() <= 1
                && let Some(text) =
                    inline_definition(name, parameters, &replacement_of(definition, parameters)?)
            {
                definitions.push(with_comments(definition, parameters, text)?);
                continue;
            }
        } else if strategy != CppMacros::Preserve
            && let Some(rows) = table_values(definition)
        {
            headers = match strategy {
                CppMacros::Visitor => "",
                CppMacros::Values => "#include <array>\n#include <tuple>\n",
                _ => "#include <array>\n#include <string_view>\n",
            };
            definitions.push(with_comments(
                definition,
                parameters,
                table(name, &rows, strategy),
            )?);
            continue;
        }
        if !matches!(strategy, CppMacros::Preserve | CppMacros::Auto) {
            return Err(GrammarError::new(format!(
                "Cannot convert macro {name} using {}",
                format!("{strategy:?}").to_ascii_lowercase()
            )));
        }
        let replacement = replacement_of(definition, parameters)?;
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
