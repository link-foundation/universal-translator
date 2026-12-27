//! Preserve native C and C++ library imports and C++ file scope.

use std::collections::HashMap;
use std::sync::LazyLock;

use regex::Regex;

use crate::meta::{Node, Settings, rewrite};

use super::emitter::{Emitter, Result, field};

// The one-argument character-pointer constructor truncates at NUL.
fn string_literal(value: &Node) -> Option<&Node> {
    if !value.is("Call") || value.str("callee") != Some("std::string") {
        return None;
    }
    match value.nodes("arguments").as_slice() {
        [part] if part.is("Text") && part.str("value").is_some_and(|s| !s.contains('\0')) => {
            Some(*part)
        }
        _ => None,
    }
}

// Name-based inference cannot distinguish overloads. Only use the
// arity of an unambiguous integer function for decimal conversions.
pub(crate) fn integer_calls(program: &Node) -> HashMap<String, Option<usize>> {
    let mut calls = HashMap::new();
    for function in program.nodes("functions") {
        if let Some(name) = function.str("name") {
            calls
                .entry(name.to_owned())
                .and_modify(|arity| *arity = None)
                .or_insert_with(|| {
                    (function.str("returnType") == Some("integer"))
                        .then(|| function.nodes("parameters").len())
                });
        }
    }
    calls
}

// Check the operands too. Integer results can include promoted char or bool.
fn decimal_integer(part: &Node, calls: &HashMap<String, Option<usize>>) -> bool {
    if part.str("type") != Some("integer") {
        return false;
    }
    if part.is("Binary") {
        return matches!(
            part.str("operator"),
            Some("add" | "subtract" | "multiply" | "divide" | "remainder")
        ) && part
            .node("left")
            .is_some_and(|operand| decimal_integer(operand, calls))
            && part
                .node("right")
                .is_some_and(|operand| decimal_integer(operand, calls));
    }
    if part.is("Call") {
        return part
            .str("callee")
            .and_then(|name| calls.get(name))
            .copied()
            .flatten()
            == Some(part.nodes("arguments").len());
    }
    part.is("Name")
        || part.is("Number")
        || (part.is("Index") && part.node("array").and_then(|a| a.str("type")) == Some("array"))
}

pub(crate) fn decimal_text(call: Node, calls: &HashMap<String, Option<usize>>) -> Node {
    if call.str("callee") == Some("std::to_string")
        && let [part] = call.nodes("arguments").as_slice()
        && decimal_integer(part, calls)
    {
        return Node::new("Interpolation")
            .with("parts", vec![(**part).clone()])
            .with("type", "text");
    }
    call
}

// A text literal plus an integer can be pointer arithmetic.
pub(crate) fn string_part(value: &Node) -> Option<&Node> {
    if let Some(literal) = string_literal(value) {
        return Some(literal);
    }
    (value.is("Text") || string_value(value)).then_some(value)
}

fn string_value(value: &Node) -> bool {
    string_literal(value).is_some()
        || (value.str("type") == Some("text") && !value.is("Text"))
        || matches!(
            value.str("type"),
            Some("source:std :: string &" | "source:const std :: string &")
        )
}

fn character_value(value: &Node) -> bool {
    value.is("CppCharacter")
        || (value.is("CppIntegralCast") && value.str("castType") == Some("char"))
        || value.str("type") == Some("source:char")
        || (value.is("Index") && value.node("array").is_some_and(string_value))
}

pub(crate) fn is_character_concat(left: &Node, right: &Node) -> bool {
    (character_value(left) && string_value(right)) || (string_value(left) && character_value(right))
}

pub(crate) fn write_character_expression(
    emitter: &mut Emitter,
    expression: &Node,
) -> Result<String> {
    if expression.is("CppCharacter") {
        let raw = expression.str("raw").unwrap_or_default();
        return Ok(format!("'{raw}'"));
    }
    let cast_type = expression.str("castType").unwrap_or_default();
    let operand = emitter.expression(field(expression, "operand")?)?;
    Ok(format!("({cast_type})({operand})"))
}

static INCLUDE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r#"^#[ \t]*include[ \t]*(<[^>\r\n]+>|"[^"\r\n]+")([ \t]*(?://[^\r\n]*|/\*[^\r\n]*\*/))?$"#,
    )
    .expect("include directive")
});
static USING: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"^using (?:namespace [\p{L}\p{N}_]+|[\p{L}\p{N}_]+::[\p{L}\p{N}_]+)(?:::[\p{L}\p{N}_]+)*$",
    )
    .expect("using directive or declaration")
});

pub(crate) fn cpp_using_statement(text: &str) -> Option<String> {
    USING.is_match(text).then(|| format!("{text};"))
}

pub(crate) fn native_import_key(line: &str) -> &str {
    INCLUDE
        .captures(line)
        .and_then(|include| include.get(1))
        .map_or(line, |header| header.as_str())
}

fn keep_native_imports(mut program: Node, settings: &Settings) -> Node {
    if settings.from != settings.to || !matches!(settings.to.as_str(), "c" | "cpp") {
        return program;
    }
    let mut imports = Vec::new();
    for line in program.texts("imports") {
        if let Some(header) = INCLUDE.captures(&line) {
            let comment = header.get(2).map_or("", |comment| comment.as_str());
            imports.push(format!("#include {}{comment}", &header[1]));
        } else if settings.to == "cpp" {
            imports.extend(cpp_using_statement(&line));
        }
    }
    if !imports.is_empty() {
        for line in program.texts("libraryImports") {
            if !imports
                .iter()
                .any(|import| native_import_key(import) == native_import_key(&line))
            {
                imports.push(line);
            }
        }
        program.set("libraryImports", imports);
    }
    program
}

pub(crate) fn mark_cpp_file_items(items: &mut [Node]) {
    if !items.iter().any(|item| item.is("Declaration")) {
        return;
    }
    let mut order = 0.0;
    for item in items {
        if item.is("Declaration") || (item.is("Function") && item.str("name") != Some("main")) {
            item.set("cppFileOrder", order);
            order += 1.0;
        }
    }
}

fn keep_cpp_file_scope(mut program: Node, settings: &Settings) -> Node {
    if settings.from != "cpp" || settings.to != "cpp" {
        return program;
    }
    if let Some(main) = program.node("main") {
        let (declarations, statements): (Vec<_>, Vec<_>) = main
            .nodes("statements")
            .into_iter()
            .partition(|item| item.number("cppFileOrder").is_some());
        if !declarations.is_empty() {
            let declarations: Vec<_> = declarations.into_iter().cloned().collect();
            let statements: Vec<_> = statements.into_iter().cloned().collect();
            let mut main = main.clone();
            main.set("statements", statements);
            program.set("globalDeclarations", declarations);
            program.set("main", main);
        }
    }
    program
}

pub(crate) fn adapt_native_c_program(program: Node, settings: &Settings) -> Node {
    let family = ["c", "cpp", "objc"];
    if !family.contains(&settings.from.as_str()) || !family.contains(&settings.to.as_str()) {
        return program;
    }
    // Preserve absent initializers only between native C-family profiles.
    let mut stream = false;
    let native = rewrite(program, |mut item| {
        if item.is("Declaration")
            && item.node("value").is_none()
            && matches!(item.str("type"), Some("integer" | "real" | "boolean"))
        {
            item.set("uninitializedScalar", true);
        }
        stream |= item.is("Call")
            && matches!(
                item.str("callee"),
                Some("getchar" | "putchar" | "getc" | "putc" | "fgetc" | "fputc" | "ungetc")
            )
            || item.is("Name")
                && matches!(
                    item.str("name"),
                    Some("EOF" | "stdin" | "stdout" | "stderr")
                );
        item
    });
    let mut adapted = keep_native_imports(native, settings);
    if stream
        && adapted
            .texts("imports")
            .iter()
            .any(|line| native_import_key(&line.replacen("#import", "#include", 1)) == "<stdio.h>")
    {
        let mut imports = adapted.texts("libraryImports");
        if !imports
            .iter()
            .any(|line| native_import_key(line) == "<stdio.h>")
        {
            imports.insert(0, "#include <stdio.h>".into());
            adapted.set("libraryImports", imports);
        }
    }
    keep_cpp_file_scope(adapted, settings)
}

pub(crate) fn cpp_file_items(program: &Node) -> Vec<&Node> {
    let mut items = program.nodes("globalDeclarations");
    if items.is_empty() {
        return program.nodes("functions");
    }
    items.extend(program.nodes("functions"));
    let order = |item: &Node| item.number("cppFileOrder").unwrap_or(f64::MAX);
    items.sort_by(|left, right| order(left).total_cmp(&order(right)));
    items
}

pub(crate) fn lower_cpp_program(program: Node, to: &str) -> Node {
    if to == "sql"
        && !program.texts("imports").is_empty()
        && crate::meta::sqlite_recursions::plan(&program).is_some()
    {
        return program;
    }
    let program = super::c_stdio::lower(program, to);
    let program = super::cpp_characters::lower(program, to);
    let program = super::cpp_strings::lower(program, to);
    let program = super::cpp_string_views::lower(program, to);
    let program = super::cpp_sizes::lower(program, to);
    let program = super::cpp_constants::lower(program, to);
    let program = super::cpp_fixed_arrays::lower(program, to);
    let program = super::cpp_optionals::lower(program, to);
    let program =
        super::cpp_globals::lower_globals(super::cpp_scoped::lower_scoped(program, to), to);
    super::cpp_extraction::lower(super::cpp_streams::lower(program, to), to)
}
