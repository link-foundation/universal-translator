use super::languages::Syntax;
use super::lexer::{Token, TokenType, tokenize};
use super::objpak_reader::{LibrarySource, mask_definitions};
use super::real_printing::{find_runtime, names_of};
use crate::meta::{MAX_SAFE_INTEGER, Node, Settings, rewrite, walk};
use std::collections::HashMap;
use std::sync::LazyLock;

fn base_name(language: &str) -> &'static str {
    if language == "rust" {
        "ut_integer_range"
    } else {
        "utIntegerRange"
    }
}

pub(super) const LUA_RANGE_ERROR: &str = "Lua stepped ranges require literal integer bounds, a nonzero literal integer stride, and safe loop arithmetic";
pub(super) const JULIA_RANGE_ERROR: &str = "Julia stepped ranges require literal safe integer bounds and a nonzero literal safe integer stride";
pub(super) const KOTLIN_RANGE_ERROR: &str = "Kotlin stepped ranges require literal Int bounds and a step magnitude between 1 and 2147483647";
pub(super) const SCALA_RANGE_ERROR: &str = "Scala stepped ranges require literal safe integer controls, a nonzero stride, and at most 2147483647 terms";
pub(super) const SWIFT_RANGE_ERROR: &str = "Swift stepped ranges require literal safe integer bounds and a nonzero literal safe integer stride";
pub(super) const RUBY_RANGE_ERROR: &str = "Ruby numeric steps require literal safe integer controls and a nonzero stride; range steps must be positive";
pub(super) const RUST_RANGE_ERROR: &str = "Rust stepped ranges require literal safe integer bounds and a positive usize stride of at most 4294967295";
// Swift traps for reversed half-open ranges. Bind each expression
// once before clamping the upper bound.
pub(super) const SWIFT_DYNAMIC_RANGE: &str = "({ (lo: Int, hi: Int) in lo..<Swift.max(lo, hi) })";
// Groovy reverses a range whose end precedes its start. The implicit
// list parameter avoids colliding with the enclosing scope's names.
pub(super) const GROOVY_DYNAMIC_RANGE: &str = "({ it[0]..<it.max() })";
// R's colon operator counts down on reversed bounds. Evaluate each
// argument once and preserve the empty case of an exclusive range.
pub(super) const R_DYNAMIC_RANGE: &str =
    "(function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())";
pub(super) const R_RANGE_ERROR: &str = "R stepped sequences require integer controls between -2147483647 and 2147483647, a nonzero stride and a compatible direction";
pub(super) const DESCENDING_RANGE_ERROR: &str =
    "Descending ranges require literal integer bounds and a safe exclusive end";

fn is_safe_integer(value: i64) -> bool {
    value.abs() <= MAX_SAFE_INTEGER as i64
}

pub(super) fn integer_literal(node: &Node) -> Option<i64> {
    if !node.is("Number") || node.str("type") == Some("real") {
        return None;
    }
    node.number("value")
        .filter(|value| value.abs() <= MAX_SAFE_INTEGER && value.fract() == 0.0)
        .map(|value| value as i64)
}

pub(super) fn rust_stride(step: &Node) -> Option<i64> {
    integer_literal(step).filter(|stride| (1..=i64::from(u32::MAX)).contains(stride))
}

// Shift a literal boundary in the direction of iteration.
pub(super) fn literal_range_bound(
    start: &Node,
    bound: &Node,
    step: &Node,
    adjustment: i64,
) -> Option<f64> {
    integer_literal(start)?;
    let bound = integer_literal(bound)?;
    let stride = integer_literal(step).filter(|stride| *stride != 0)?;
    let shifted = bound + stride.signum() * adjustment;
    is_safe_integer(shifted).then_some(shifted as f64)
}

pub(super) fn r_range_bound(
    start: &Node,
    bound: &Node,
    step: &Node,
    inclusive: bool,
) -> Option<f64> {
    let shifted = literal_range_bound(start, bound, step, if inclusive { 1 } else { -1 })?;
    let last = if inclusive {
        bound.number("value")?
    } else {
        shifted
    };
    // R reserves the lowest signed 32-bit value for NA_INTEGER.
    [start.number("value")?, last, step.number("value")?]
        .into_iter()
        .all(|control| control.abs() <= f64::from(i32::MAX))
        .then_some(shifted)
}

pub(super) fn empty_r_range(start: f64, last: f64, step: f64) -> bool {
    if step > 0.0 {
        start > last
    } else {
        start < last
    }
}

pub(super) fn r_stepped_sequence(start: &Node, end: &Node, step: &Node) -> Option<String> {
    let last = r_range_bound(start, end, step, false)?;
    let start = start.number("value")?;
    let stride = step.number("value")?;
    let sequence = format!("base::seq.int({start}L, {last}L, by = {stride}L)");
    // seq.int raises an error when the stride points away from the limit.
    Some(if empty_r_range(start, last, stride) {
        format!("if (FALSE) {sequence} else base::integer()")
    } else {
        sequence
    })
}

pub(super) fn kotlin_range_bound(
    start: &Node,
    bound: &Node,
    step: &Node,
    adjustment: i64,
) -> Option<i64> {
    i32::try_from(integer_literal(start)?).ok()?;
    let stride = integer_literal(step)?;
    if stride == 0 || stride.abs() > i64::from(i32::MAX) {
        return None;
    }
    let limit = integer_literal(bound)? + adjustment;
    i32::try_from(limit).ok().map(i64::from)
}

pub(super) fn scala_range_end(
    start: &Node,
    bound: &Node,
    step: &Node,
    inclusive: bool,
) -> Option<i64> {
    let start = integer_literal(start)?;
    let bound = integer_literal(bound)?;
    let stride = integer_literal(step).filter(|stride| *stride != 0)?;
    let direction = stride.signum();
    let end = bound + if inclusive { direction } else { 0 };
    // Both Range and NumericRange store the number of terms in an Int.
    let distance = i128::from((end - start) * direction);
    let maximum = i128::from(stride.abs()) * i128::from(i32::MAX);
    (is_safe_integer(end) && distance <= maximum).then_some(end)
}

pub(super) fn lua_range_bound(
    start: &Node,
    bound: &Node,
    step: &Node,
    exclusive: bool,
) -> Option<f64> {
    let start = integer_literal(start)?;
    let bound = integer_literal(bound)?;
    let stride = integer_literal(step).filter(|stride| *stride != 0)?;
    let direction = stride.signum();
    let (last, end) = if exclusive {
        (bound - direction, bound)
    } else {
        (bound, bound + direction)
    };
    let empty = if stride > 0 {
        start > last
    } else {
        start < last
    };
    // Lua 5.1 subtracts the stride before its first test and advances once
    // past the final iteration using double-precision arithmetic.
    if ![last, end, start - stride].into_iter().all(is_safe_integer) {
        return None;
    }
    if !empty && !is_safe_integer(last - (last - start) % stride + stride) {
        return None;
    }
    Some((if exclusive { last } else { end }) as f64)
}

static TEMPLATES: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/stepped-range.json"))
        .expect("stepped range runtime data")
});

fn supports(syntax: &Syntax) -> bool {
    matches!(syntax.id, "javascript" | "typescript" | "go" | "rust") && syntax.for_each.is_some()
}

fn template(language: &str) -> String {
    TEMPLATES
        .get(language)
        .unwrap_or(&TEMPLATES["source"])
        .replace(
            "$TYPE$",
            if language == "typescript" {
                ": number | boolean"
            } else {
                ""
            },
        )
}

pub(super) fn runtime(name: &str, language: &str) -> String {
    template(language).replace("$RANGE$", name)
}

pub(super) fn emit_name(program: &Node, syntax: &Syntax) -> Option<String> {
    if !supports(syntax) {
        return None;
    }
    let mut stepped = false;
    walk(program, |node| {
        if node.is("CountingLoop") && node.node("step").is_some() {
            stepped |= syntax.id != "rust"
                || ["start", "end", "step"]
                    .iter()
                    .any(|key| node.node(key).and_then(integer_literal).is_none());
        }
    });
    if !stepped {
        return None;
    }
    let used = names_of(program, str::to_owned);
    let base = base_name(syntax.id);
    if !used.contains(base) {
        return Some(base.to_owned());
    }
    (2..)
        .map(|suffix| format!("{base}{suffix}"))
        .find(|candidate| !used.contains(candidate))
}

pub(super) fn prepare_source(source: &str, syntax: &Syntax) -> LibrarySource {
    if !supports(syntax) {
        return LibrarySource::default();
    }
    // The verified routine reader uses this placeholder for the binding name.
    let definition = template(syntax.id).replace("$RANGE$", "$TEXT$");
    let library = find_runtime(
        source,
        syntax,
        Some(&definition),
        Some(base_name(syntax.id)),
    );
    if library.definitions.len() != 1 {
        return LibrarySource::default();
    }
    let masked = mask_definitions(source, &library.definitions);
    if used_only_in_loop_headers(&masked, syntax, &library.bindings[0]) {
        library
    } else {
        LibrarySource::default()
    }
}

fn used_only_in_loop_headers(source: &str, syntax: &Syntax, binding: &str) -> bool {
    let Ok(tokens) = tokenize(source, syntax) else {
        return false;
    };
    let tokens: Vec<_> = tokens
        .iter()
        .filter(|token| !matches!(token.kind, TokenType::Comment | TokenType::Newline))
        .collect();
    tokens.iter().enumerate().all(|(index, token)| {
        token.kind != TokenType::Name
            || token.value != binding
            || loop_header_call(&tokens, index, syntax.id)
    })
}

pub(super) fn range_header(
    language: &str,
    statement: &Node,
    identifier: &str,
    call: &str,
) -> Result<(String, bool), crate::meta::GrammarError> {
    if !matches!(language, "go" | "rust") {
        return Ok((format!("for (let {identifier} of {call})"), false));
    }
    if ["start", "end", "step"].iter().any(|key| {
        statement
            .node(key)
            .and_then(|value| value.str("type"))
            .is_some_and(|kind| kind != "integer")
    }) {
        return Err(crate::meta::GrammarError::new(
            "Stepped ranges require integer controls",
        ));
    }
    let mut read = false;
    let mut assigned = false;
    if let Some(body) = statement.node("body") {
        walk(body, |node| {
            read |= node.is_name(identifier);
            assigned |= node.is("Assignment") && node.str("name") == Some(identifier);
        });
    }
    let mutable = if assigned { "mut " } else { "" };
    Ok(if language == "go" {
        (format!("for _, {identifier} := range {call}"), !read)
    } else {
        (format!("for {mutable}{identifier} in {call}"), false)
    })
}

// A generated call must be the entire iterable of a loop header.
fn loop_header_call(tokens: &[&Token], index: usize, language: &str) -> bool {
    let (pattern, closing): (&[&str], &str) = match language {
        "go" => (&["for", "_", ",", "", ":=", "range"], "{"),
        "rust" if index >= 3 && tokens[index - 3].value == "mut" => {
            (&["for", "mut", "", "in"], "{")
        }
        "rust" => (&["for", "", "in"], "{"),
        _ => (&["for", "(", "let", "", "of"], ")"),
    };
    if index < pattern.len() || !tokens.get(index + 1).is_some_and(|next| next.value == "(") {
        return false;
    }
    for (token, word) in tokens[index - pattern.len()..index].iter().zip(pattern) {
        if word.is_empty() {
            if token.kind != TokenType::Name {
                return false;
            }
        } else if token.value != *word {
            return false;
        }
    }
    let mut depth = 1;
    let mut separators = 0;
    for (at, token) in tokens.iter().enumerate().skip(index + 2) {
        if token.kind != TokenType::Symbol {
            continue;
        }
        match token.value.as_str() {
            "," if depth == 1 => separators += 1,
            "(" | "[" | "{" => depth += 1,
            ")" | "]" | "}" => depth -= 1,
            _ => {}
        }
        if depth == 0 {
            return separators == 2 && tokens.get(at + 1).is_some_and(|next| next.value == closing);
        }
    }
    false
}

pub(super) fn recognize(mut program: Node, _: &Settings) -> Node {
    let bindings = program.texts("steppedRangeBindings");
    if bindings.is_empty() {
        return program;
    }
    let go = program.str("language") == Some("go");
    program.remove("steppedRangeBindings");
    rewrite(program, |current| {
        if current.is("ForEach")
            && let Some(array) = current.node("array")
            && array.is("Call")
            && bindings
                .iter()
                .any(|binding| array.str("callee") == Some(binding))
            && let [start, end, step] = array.nodes("arguments").as_slice()
            && let Some(body) = current.node("body")
        {
            let variable = current.str("variable").unwrap_or_default();
            let mut body = body.clone();
            // The writer reads an otherwise unused Go iteration variable.
            if go
                && let Some(first) = body.nodes("statements").first()
                && first.is("Assignment")
                && first.str("name") == Some("_")
                && first.str("operator") == Some("=")
                && first
                    .node("value")
                    .is_some_and(|value| value.is_name(variable))
            {
                let mut statements = body.node_list("statements");
                statements.remove(0);
                body.set("statements", statements);
            }
            return Node::new("CountingLoop")
                .with("variable", variable)
                .with("start", (*start).clone())
                .with("end", (*end).clone())
                .with("step", (*step).clone())
                .with("body", body);
        }
        current
    })
}
