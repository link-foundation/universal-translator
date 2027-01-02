//! The common library route. Every language has a small library in
//! `common-library/` with the same four output operations. The
//! [`use_common_library`] layer replaces print statements with calls to those
//! operations, so a translation that uses it is nearly line for line: each
//! language only has to spell a call. [`recognize_common_library`] does the
//! reverse, so a program that calls the library can be translated to any
//! language.
//!
mod rust_maps;
use std::collections::HashSet;

use super::languages::{Role, language_syntax};
use super::names::{name_words, spell_name};
use super::rules::parts_to_value;
use super::versions::split_version;
use crate::meta::GrammarError;
use crate::meta::Settings;
use crate::meta::collections::OPERATIONS;
use crate::meta::{Node, Value, rewrite, text, walk};
use crate::source_origins::combine_origins;

/// The output operations supported by all common library implementations.
pub const COMMON_LIBRARY_OPERATIONS: [&str; 4] =
    ["print-line", "write-text", "write-integer", "end-line"];

const R_COMMON_LIBRARY_PATH: &str = "UT_R_COMMON_LIBRARY";

/// The languages with a common library implementation, in listing order.
pub const COMMON_LIBRARY_LANGUAGES: [&str; 33] = [
    "javascript",
    "typescript",
    "python",
    "ruby",
    "lua",
    "php",
    "c",
    "cpp",
    "csharp",
    "java",
    "go",
    "rust",
    "kotlin",
    "swift",
    "perl",
    "dart",
    "scala",
    "julia",
    "r",
    "groovy",
    "objc",
    "nim",
    "d",
    "pascal",
    "fortran",
    "ada",
    "vb",
    "bash",
    "matlab",
    "zig",
    "lean",
    "rocq",
    "gml",
];

/// The lines that make the library available in a language, given the
/// spelled operations a program uses.
pub fn library_imports(language: &str, names: &[String]) -> Vec<String> {
    if matches!(language, "r" | "perl")
        && names
            .iter()
            .any(|name| super::io::is_io_function(language, name))
    {
        if language == "perl" {
            return vec![r#"require "common_library.pl";"#.into()];
        }
        return vec![format!(
            r#"source(Sys.getenv("{R_COMMON_LIBRARY_PATH}", "common_library.R"))"#
        )];
    }
    let names = if language == "rust" && names.iter().any(|name| name == "object_map_create") {
        format!("UtObject, {}", names.join(", "))
    } else {
        names.join(", ")
    };
    match language {
        "javascript" => vec![format!("import {{ {names} }} from './common-library.mjs';")],
        "typescript" => vec![format!("import {{ {names} }} from './common-library.ts';")],
        "python" => vec![format!("from common_library import {names}")],
        "ruby" => vec!["require_relative \"common_library\"".into()],
        "lua" => vec!["local common_library = require(\"common_library\")".into()],
        "php" => vec!["require_once __DIR__ . '/common_library.php';".into()],
        "c" => vec!["#include \"common_library.h\"".into()],
        "cpp" => vec!["#include \"common_library.hpp\"".into()],
        "perl" => vec!["require \"./common_library.pl\";".into()],
        "dart" => vec!["import 'common_library.dart';".into()],
        "julia" => vec!["include(\"common_library.jl\")".into()],
        "r" => vec!["source(\"common_library.R\")".into()],
        "objc" => vec!["#import \"CommonLibrary.h\"".into()],
        "nim" => vec!["import common_library".into()],
        "d" => vec!["import common_library;".into()],
        "pascal" => vec!["uses CommonLibrary;".into()],
        "fortran" => vec!["use common_library".into()],
        "ada" => vec!["Common_Library".into()],
        "bash" => vec![super::io::BASH_LIBRARY.into()],
        "matlab" => vec![super::io::MATLAB_LIBRARY.into()],
        "zig" => vec!["const common_library = @import(\"common_library.zig\");".into()],
        "lean" => vec!["import CommonLibrary".into()],
        "rocq" => vec!["Load common_library.".into()],
        "rust" | "rattle" => vec![
            "mod common_library;".into(),
            format!("use common_library::{{{names}}};"),
        ],
        _ => Vec::new(),
    }
}

/// The prefix of each library call in a language.
pub fn library_prefix(language: &str) -> &'static str {
    match language {
        "lua" | "zig" => "common_library.",
        "csharp" | "java" | "scala" | "groovy" | "vb" | "lean" | "rocq" => "CommonLibrary.",
        _ => "",
    }
}

fn call(operation: &str, argument: Option<Node>) -> Node {
    Node::new("Evaluate").with(
        "expression",
        Node::new("Call")
            .with("callee", operation)
            .with("arguments", argument.into_iter().collect::<Vec<_>>())
            .with("library", "common")
            .with("type", "nothing"),
    )
}

/// One print statement becomes one or more library calls.
fn library_calls(print: &Node) -> Result<Vec<Node>, GrammarError> {
    let value = print.node("value").cloned().unwrap_or_else(|| text(""));
    let newline = print.flag("newline").unwrap_or(false);
    let parts = if value.is("Interpolation") {
        value.node_list("parts")
    } else {
        vec![value]
    };
    if newline && parts.len() == 1 && parts[0].str("type") == Some("text") {
        return Ok(vec![call("print-line", Some(parts[0].clone()))]);
    }
    let mut calls = Vec::new();
    for part in parts {
        let operation = match part.str("type") {
            Some("text") => "write-text",
            Some("integer") => "write-integer",
            Some("real") => {
                let formatted =
                    super::text_building::constructed_text(vec![part]).with("type", "text");
                calls.push(call("write-text", Some(formatted)));
                continue;
            }
            other => {
                return Err(GrammarError::new(format!(
                    "The common library cannot write a {} value",
                    other.unwrap_or("untyped")
                )));
            }
        };
        calls.push(call(operation, Some(part)));
    }
    if newline {
        calls.push(call("end-line", None));
    }
    Ok(calls)
}

/// Meta layer: replace every print statement with common library calls.
pub fn use_common_library(program: Node) -> Result<Node, GrammarError> {
    let mut failure = None;
    let replaced = rewrite(program, |mut current| {
        if !current.is("Block") {
            return current;
        }
        let mut statements = Vec::new();
        for statement in current.node_list("statements") {
            if !statement.is("Print") {
                statements.push(statement);
                continue;
            }
            match library_calls(&statement) {
                Ok(calls) => statements.extend(calls),
                Err(error) => {
                    failure.get_or_insert(error);
                }
            }
        }
        current.set("statements", statements);
        current
    });
    match failure {
        Some(error) => Err(error),
        None => Ok(replaced.with("libraries", vec!["common".to_owned()])),
    }
}

/// The lines that make the library available are not part of the program.
fn is_library_import(line: &str) -> bool {
    let lower = line.to_lowercase();
    ["commonlibrary", "common-library", "common_library"]
        .iter()
        .any(|spelling| lower.contains(spelling))
}

/// Some languages load the library with a call: Lua's
/// `local common_library = require(...)`, Julia's `include(...)` and R's
/// `source(...)`.
fn is_library_load(statement: &Node) -> bool {
    let call = statement
        .node("value")
        .or_else(|| statement.node("expression"));
    call.is_some_and(|value| {
        value.is("Call")
            && matches!(value.str("callee"), Some("require" | "include" | "source"))
            && is_library_import(
                value
                    .nodes("arguments")
                    .first()
                    .and_then(|argument| argument.str("value"))
                    .unwrap_or_default(),
            )
    })
}

fn library_print(value: Node, newline: bool) -> Node {
    Node::new("Print")
        .with("value", value)
        .with("newline", newline)
        .with("fromLibrary", true)
}

/// Consecutive prints that came from library calls are one print statement:
/// the writes up to and including the one that ends the line are joined.
fn merge_library_prints(statements: Vec<Node>) -> Vec<Node> {
    let mut merged = Vec::new();
    let mut pending: Vec<Node> = Vec::new();
    let flush = |merged: &mut Vec<Node>, pending: &mut Vec<Node>, newline: bool| {
        if !pending.is_empty() || newline {
            let origins: Vec<_> = pending
                .iter()
                .filter_map(|print| print.origin.clone())
                .collect();
            let parts = pending
                .drain(..)
                .filter_map(|print| print.node("value").cloned())
                .flat_map(|value| {
                    if value.is("Interpolation") {
                        value.node_list("parts")
                    } else {
                        vec![value]
                    }
                })
                .collect();
            let mut print = Node::new("Print")
                .with("value", parts_to_value(parts))
                .with("newline", newline)
                .with("fromLibrary", true);
            print.origin = combine_origins(&origins);
            merged.push(print);
        }
    };
    for statement in statements {
        if !statement.is("Print") || statement.flag("fromLibrary") != Some(true) {
            flush(&mut merged, &mut pending, false);
            merged.push(statement);
        } else if statement.flag("newline") == Some(true) {
            pending.push(statement);
            flush(&mut merged, &mut pending, true);
        } else {
            pending.push(statement);
        }
    }
    flush(&mut merged, &mut pending, false);
    merged
}

fn loads_library(call: Option<&Node>, callee: &str, paths: &[&str]) -> bool {
    call.is_some_and(|call| {
        if !call.is("Call") || call.str("callee") != Some(callee) {
            return false;
        }
        let arguments = call.nodes("arguments");
        arguments.len() == paths.len()
            && arguments
                .iter()
                .zip(paths)
                .all(|(argument, path)| argument.is("Text") && argument.str("value") == Some(*path))
    })
}

fn loads_r_library(statement: &Node) -> bool {
    let Some(call) = statement.node("expression").filter(|call| {
        statement.is("Evaluate") && call.is("Call") && call.str("callee") == Some("source")
    }) else {
        return false;
    };
    matches!(call.nodes("arguments").as_slice(), [path] if
        (path.is("Text") && path.str("value") == Some("common_library.R"))
        || loads_library(Some(path), "Sys.getenv", &[R_COMMON_LIBRARY_PATH, "common_library.R"]))
}

// The require must initialize the receiver before the first executable
// statement. Refuse shadowed bindings and reassignment in any body.
fn loads_common_js(program: &Node, main: &Node) -> bool {
    if !main
        .nodes("statements")
        .into_iter()
        .find(|item| !matches!(item.kind.as_str(), "Comment" | "Blank"))
        .is_some_and(|item| {
            item.is("Declaration")
                && item.str("name") == Some("utCommon")
                && loads_library(item.node("value"), "require", &["./common-library.cjs"])
        })
    {
        return false;
    }
    let bound = |name: Option<&str>| matches!(name, Some("utCommon" | "require"));
    let mut occurrences = 0;
    walk(program, |item| {
        if bound(item.str("name"))
            || bound(item.str("variable"))
            || item
                .nodes("parameters")
                .into_iter()
                .any(|arg| bound(arg.str("name")))
        {
            occurrences += 1;
        }
    });
    occurrences == 1
}

fn loads_io_library(program: &Node, language: &str, own_functions: &HashSet<String>) -> bool {
    let Some(main) = program.node("main") else {
        return false;
    };
    match language {
        "javascript" => loads_common_js(program, main),
        "lua" => main.nodes("statements").into_iter().any(|statement| {
            statement.is("Declaration")
                && statement.str("name") == Some("common_library")
                && loads_library(statement.node("value"), "require", &["common_library"])
        }),
        "julia" if !own_functions.contains("include") => {
            main.nodes("statements").into_iter().any(|statement| {
                statement.is("Evaluate")
                    && loads_library(
                        statement.node("expression"),
                        "include",
                        &["common_library.jl"],
                    )
            })
        }
        _ => false,
    }
}

/// Read library calls as neutral collection operations and print statements.
pub fn recognize_common_library(program: Node, language: &str) -> Node {
    let id = split_version(language).0;
    let imports = program.texts("imports");
    let own_functions: HashSet<String> = program
        .nodes("functions")
        .iter()
        .filter_map(|item| item.str("name").map(str::to_owned))
        .collect();
    let r_loader =
        id == "r" && !own_functions.contains("source") && !own_functions.contains("Sys.getenv");
    let loads_r = |statement: &Node| r_loader && loads_r_library(statement);
    let call_loaded_library = loads_io_library(&program, id, &own_functions)
        || (r_loader
            && program
                .node("main")
                .is_some_and(|main| main.nodes("statements").into_iter().any(loads_r)));
    let imported = call_loaded_library
        || imports.iter().any(|line| is_library_import(line))
        || (id != "javascript"
            && program
                .node("main")
                .is_some_and(|main| main.nodes("statements").into_iter().any(is_library_load)));
    let native_map = (id == "rust").then(|| rust_maps::reader(&program));
    let js_maps =
        matches!(id, "javascript" | "typescript") && rust_maps::javascript_builtin(&program);
    let recognized = rewrite(program, |mut current| {
        if js_maps {
            rust_maps::javascript_map(&mut current);
        }
        if let Some(collection) = native_map.as_ref().and_then(|read| read(&current)) {
            return collection;
        }
        if id == "ada"
            && current.is("Name")
            && let Some(name) = current.str("name").filter(|name| {
                name.eq_ignore_ascii_case("common_library.read_line")
                    || name.eq_ignore_ascii_case("common_library.read_character")
            })
            && imports.iter().any(|line| line == "with common_library")
        {
            return Node::new(if name.eq_ignore_ascii_case("common_library.read_line") {
                "ReadLine"
            } else {
                "ReadCharacter"
            })
            .with("arguments", Vec::<Node>::new())
            .with("sourceMember", name);
        }
        let current = if id == "ada"
            && imported
            && current.is("Name")
            && let Some(name) = current.str("name")
            && matches!(
                name.to_ascii_lowercase().as_str(),
                "map_create" | "stack_create" | "queue_create"
            ) {
            Node::new("Call")
                .with("callee", name)
                .with("arguments", Vec::<Node>::new())
        } else {
            current
        };
        if current.is("Declaration")
            && let Some(value) = current
                .node("value")
                .filter(|value| value.is("CollectionCall"))
            && let Some(operation) = value
                .str("operation")
                .filter(|name| name.ends_with("-create"))
            && let Some(contract) = OPERATIONS.get(operation)
        {
            return current.with("type", contract.result.as_str());
        }
        if (imported
            || id == "csharp"
            || super::io::has_linked_io(id)
            || super::collection_writer::linked(id))
            && current.is("Call")
        {
            let callee = current.str("callee").unwrap_or_default();
            let leaf = callee.rsplit(['.', ':']).next().unwrap_or_default();
            let operation = name_words(leaf).join("-");
            if !own_functions.contains(callee)
                && let Some(io) = super::io::recognize(
                    &current,
                    &imports,
                    language,
                    &operation,
                    call_loaded_library,
                )
            {
                return io;
            }
            if !own_functions.contains(callee)
                && let Some(operation) =
                    super::collection_writer::read_name(id, callee, &operation, imported)
                && let Some(spec) = OPERATIONS.get(operation)
            {
                let arguments = current.node_list("arguments");
                if spec.arity == arguments.len()
                    && crate::meta::ontology::common_library_member(operation)
                {
                    return Node::new("CollectionCall")
                        .with("operation", operation)
                        .with("arguments", arguments)
                        .with("sourceMember", callee);
                }
            }
        }
        let Some(expression) = current.node("expression") else {
            return current;
        };
        let callee = expression.str("callee").unwrap_or_default();
        if !current.is("Evaluate") || !expression.is("Call") || own_functions.contains(callee) {
            return current;
        }
        let last = callee
            .split("::")
            .flat_map(|part| part.split('.'))
            .last()
            .unwrap_or_default();
        let argument = expression
            .nodes("arguments")
            .first()
            .map(|&node| node.clone());
        match name_words(last).join("-").as_str() {
            "print-line" => library_print(argument.unwrap_or_else(|| text("")), true),
            // Java uses "" + value to force string concatenation.
            "write-text"
                if id == "java"
                    && argument.as_ref().is_some_and(|value| {
                        value.is("Binary")
                            && matches!(value.str("operator"), Some("add" | "concatenate"))
                            && value.node("left").is_some_and(|left| {
                                left.is("Text") && left.str("value") == Some("")
                            })
                    }) =>
            {
                library_print(
                    argument
                        .and_then(|value| value.node("right").cloned())
                        .unwrap_or_else(|| text("")),
                    false,
                )
            }
            "write-text" | "write-integer" => {
                library_print(argument.unwrap_or_else(|| text("")), false)
            }
            "end-line" => library_print(text(""), true),
            _ => current,
        }
    });
    let mut merged = rewrite(recognized, |mut current| {
        if current.is("Block") {
            let statements = merge_library_prints(current.node_list("statements"));
            current.set("statements", statements);
        }
        current
    });
    if let Some(mut main) = merged.node("main").cloned() {
        let statements: Vec<Node> = main
            .node_list("statements")
            .into_iter()
            .enumerate()
            .filter(|(index, statement)| {
                let load = if id == "javascript" {
                    call_loaded_library && statement.str("name") == Some("utCommon")
                } else {
                    is_library_load(statement)
                };
                !load
                    && !loads_r(statement)
                    && !(language == "lean"
                        && *index == 0
                        && imports.iter().any(|line| line == "import CommonLibrary")
                        && statement
                            .node("expression")
                            .and_then(|expr| expr.str("callee"))
                            == Some("CommonLibrary.setProcessArguments"))
            })
            .map(|(_, statement)| statement)
            .collect();
        main.set("statements", statements);
        merged.set("main", main);
    }
    let imports: Vec<String> = merged
        .texts("imports")
        .into_iter()
        .filter(|line| !is_library_import(line))
        .collect();
    merged.with("imports", imports)
}

/// Visit every node, children first, in the order the program reads: the
/// "then" branch of an "if" before its "otherwise" branch.
fn in_source_order(node: &Node, visit: &mut impl FnMut(&Node)) {
    fn value(item: &Value, visit: &mut impl FnMut(&Node)) {
        match item {
            Value::Node(node) => in_source_order(node, visit),
            Value::List(items) => items.iter().for_each(|item| value(item, visit)),
            _ => {}
        }
    }
    let (later, first): (Vec<_>, Vec<_>) = node
        .fields
        .iter()
        .partition(|(key, _)| key.as_str() == "otherwise");
    for (_, item) in first.into_iter().chain(later) {
        value(item, visit);
    }
    visit(node);
}

/// Context rule: spell each library call for the target language and list
/// the lines that make the library available.
pub fn spell_common_library(program: Node, settings: &Settings) -> Node {
    let uses_library = program
        .texts("libraries")
        .iter()
        .any(|library| library == "common");
    if settings.to != "rattle" && !COMMON_LIBRARY_LANGUAGES.contains(&settings.to.as_str()) {
        return program;
    }
    let Ok(syntax) = language_syntax(&settings.to) else {
        return program;
    };
    let convention = syntax.naming_convention(Role::Function);
    let es5 = settings.target == "javascript@es5";
    let prefix = if es5 {
        "utCommon."
    } else {
        library_prefix(&settings.to)
    };
    let js = matches!(settings.to.as_str(), "javascript" | "typescript");
    let mut modules = if js && settings.from == "rust" {
        rust_maps::module_imports(&program)
    } else if settings.to == "rust" && matches!(settings.from.as_str(), "javascript" | "typescript")
    {
        rust_maps::rust_imports(&program)
    } else {
        Vec::new()
    };
    let exit_import = match settings.to.as_str() {
        "swift" => Some("import Foundation"),
        "dart" => Some("import 'dart:io';"),
        "d" => Some("import core.stdc.stdlib : exit;"),
        _ => None,
    };
    let operation = |node: &Node| -> Option<String> {
        if settings.to == "rattle"
            && !(node.kind.starts_with("Thread")
                || node.kind.starts_with("Tcp")
                || node.is("AppendFile")
                || crate::meta::io::OPERATIONS
                    .get(&node.kind)
                    .is_some_and(|io| io.filesystem))
        {
            return None;
        }
        if (js || settings.to == "rust")
            && node.flag("native") == Some(true)
            && node.is("CollectionCall")
        {
            return None;
        }
        if settings.to == "objc"
            && node.is("ProcessArguments")
            && node.str("callee") == Some("process_arguments")
        {
            return Some("process_arguments".to_owned());
        }
        let neutral = if let Some(io) = crate::meta::io::OPERATIONS.get(&node.kind) {
            if settings.to == "rocq" {
                return None;
            }
            io.name.as_str()
        } else if node.is("ProcessArguments")
            && super::io::library_arguments(
                &settings.to,
                node.flag("includeProgram").unwrap_or(false),
            )
        {
            "process-arguments"
        } else if node.is("CollectionCall") {
            return Some(spell_name(
                &super::collection_writer::name(&settings.to, node)?,
                convention,
            ));
        } else if uses_library && node.is("Call") && node.str("library") == Some("common") {
            node.str("callee")?
        } else {
            return None;
        };
        Some(spell_name(neutral, convention))
    };
    let mut used: Vec<String> = Vec::new();
    let mut native_maps = false;
    in_source_order(&program, &mut |node| {
        if settings.to == "rust" && node.is("CollectionCall") && node.flag("native") == Some(true) {
            native_maps = true;
        }
        if let Some(import) = exit_import
            && node.is("Call")
            && node.str("callee") == Some("exit")
            && node.str("library") == Some("standard")
            && !modules.iter().any(|module| module == import)
        {
            modules.push(import.to_owned());
        }
        if let Some(spelling) = operation(node)
            && !used.contains(&spelling)
        {
            used.push(spelling);
        }
    });
    if used.is_empty() && !uses_library && !native_maps {
        return if modules.is_empty() {
            program
        } else {
            program.with("libraryImports", modules)
        };
    }
    let mut initialized = HashSet::new();
    if settings.to == "rust" {
        walk(&program, |node| {
            if node.is("CollectionCall")
                && node
                    .str("operation")
                    .and_then(|op| OPERATIONS.get(op))
                    .is_some_and(|op| op.stores.is_some())
                && let Some(receiver) = node.nodes("arguments").first().filter(|arg| arg.is("Name"))
                && let Some(name) = receiver.str("name")
            {
                initialized.insert(name.to_owned());
            }
        });
    }
    let spelled = rewrite(program, |current| {
        if settings.to == "rust"
            && current.is("Declaration")
            && let Some(value) = current.node("value")
            && value.is("CollectionCall")
            && value.str("operation").is_some_and(|name| name.ends_with("-create"))
            // A same-named map in another procedure is a separate binding.
            && (if value.flag("native") == Some(true) {
                current.flag("elementsAssigned") != Some(true)
            } else {
                !initialized.contains(current.str("name").unwrap_or_default())
            })
        {
            return current.with("emptyCollection", true);
        }
        match operation(&current) {
            Some(spelling) => {
                let callee = super::io::linked_io_name(&current.kind, &settings.to)
                    .unwrap_or_else(|| format!("{prefix}{spelling}"));
                current.with("callee", callee)
            }
            None => current,
        }
    });
    let imports = if used.is_empty() && !uses_library {
        Vec::new()
    } else if es5 {
        vec!["var utCommon = require('./common-library.cjs');".to_owned()]
    } else {
        library_imports(&settings.to, &used)
    };
    modules.extend(imports);
    if matches!(settings.to.as_str(), "c" | "objc" | "cpp")
        && used
            .iter()
            .any(|name| name.starts_with("tcp") || name.starts_with("thread"))
    {
        modules.push(r#"#include "common_library_system.h""#.to_owned());
    }
    spelled.with("libraryImports", modules)
}
