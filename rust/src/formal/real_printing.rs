//! A printed real is the shortest text that reads back as the same real, in
//! every target. Where the target's own output prints seventeen digits, an
//! exponent or six fixed decimals, the writer emits a routine that prints it,
//! and the reader drops that routine again.
use super::emitter::{Emitter, Result};
use super::languages::{Syntax, language_syntax};
use super::numbers::is_real;
use super::objpak_reader::{LibrarySource, library_end, top_level};
use crate::meta::{GrammarError, Node, Settings, rewrite, walk};
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

static ROUTINES: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/real-printing.json"))
        .expect("real printing runtime data")
});

const BINARY64_NAME: &str = "ut_binary64";
const BINARY64_ROUTINE: &str = "d-binary64";

/// The name the routine has unless the program has a name like it.
fn base_name(id: &str) -> Option<&'static str> {
    match id {
        "fortran" => Some("real_text"),
        "pascal" => Some("RealText"),
        "ada" => Some("Real_Text"),
        "lean" => Some("realText"),
        "c" | "cpp" | "d" | "r" | "matlab" | "gml" => Some("ut_real_text"),
        _ => None,
    }
}

/// The name of the routine declared at `comment`, with the start of its
/// line: its comment line and its heading, at any indentation.
fn declaration<'a>(
    source: &'a str,
    comment: usize,
    length: usize,
    heading: &str,
    base: &str,
) -> Option<(usize, &'a str)> {
    let start = source[..comment].rfind(['\n', '\r']).map_or(0, |at| at + 1);
    if !source[start..comment]
        .chars()
        .all(|c| c == ' ' || c == '\t')
    {
        return None;
    }
    let rest = &source[comment + length..];
    let rest = rest
        .strip_prefix("\r\n")
        .or_else(|| rest.strip_prefix('\n'))?;
    let named = rest.trim_start_matches([' ', '\t']).strip_prefix(heading)?;
    let digits = named
        .strip_prefix(base)?
        .bytes()
        .take_while(u8::is_ascii_digit)
        .count();
    Some((start, &named[..base.len() + digits]))
}

// A dialect may have its own routine even when it shares statement syntax.
fn printer_id(syntax: &Syntax) -> &'static str {
    if base_name(syntax.id).is_some() {
        syntax.id
    } else {
        syntax.family.unwrap_or(syntax.id)
    }
}

/// Find each routine the writer emitted, so that the parser reads the
/// program alone, and tell which names call it.
pub(crate) fn prepare_source(source: &str, syntax: &Syntax) -> LibrarySource {
    let id = printer_id(syntax);
    find_runtime(source, syntax, ROUTINES.get(id), base_name(id))
}

pub(crate) fn prepare_binary64_source(source: &str, syntax: &Syntax) -> LibrarySource {
    let routine = (syntax.id == "d")
        .then(|| ROUTINES.get(BINARY64_ROUTINE))
        .flatten();
    find_runtime(source, syntax, routine, Some(BINARY64_NAME))
}

pub(super) fn find_runtime(
    source: &str,
    syntax: &Syntax,
    routine: Option<&String>,
    base: Option<&str>,
) -> LibrarySource {
    let mut library = LibrarySource {
        bindings: vec![],
        definitions: vec![],
    };
    let (Some(routine), Some(base)) = (routine, base) else {
        return library;
    };
    let mut lines = routine.lines();
    let comment = lines.next().unwrap_or_default();
    let heading = lines
        .next()
        .and_then(|line| line.split("$TEXT$").next())
        .unwrap_or_default();
    for (at, _) in source.match_indices(comment) {
        let Some((start, name)) = declaration(source, at, comment.len(), heading, base) else {
            continue;
        };
        if !top_level(source, start, syntax) {
            continue;
        }
        let body = routine.replace("$TEXT$", name);
        let mut end = library_end(source, start, &body, syntax);
        if end.is_none() && syntax.id == "ada" {
            // Earlier translations wrote the zero padding with a () aggregate.
            let previous = body.replace("[others => '0']", "(others => '0')");
            end = library_end(source, start, &previous, syntax);
        }
        let Some(end) = end else {
            continue;
        };
        library.bindings.push(name.to_owned());
        library.definitions.push((start, end));
    }
    library
}

/// The names of a program as one spelling.
pub(super) fn names_of(program: &Node, spelled: impl Fn(&str) -> String) -> HashSet<String> {
    let mut used = HashSet::new();
    let mut add = |name: &str| {
        used.insert(spelled(name.split('.').next().unwrap_or_default()));
    };
    walk(program, |current| {
        if let Some(name) = current.str("name") {
            add(name);
        }
        if let Some(variable) = current.str("variable") {
            add(variable);
        }
        if current.is("Call") {
            add(current.str("callee").unwrap_or_default());
        }
        if current.is("Lambda") {
            for parameter in current.texts("parameters") {
                add(&parameter);
            }
        }
        if current.is("Function") {
            for parameter in current.nodes("parameters") {
                add(parameter.str("name").unwrap_or_default());
            }
        }
    });
    used
}

/// Fortran, Pascal and Ada do not tell a capital from a small letter.
fn spelling(syntax: &Syntax, name: &str) -> String {
    if syntax.case_insensitive {
        name.to_lowercase()
    } else {
        name.to_owned()
    }
}

fn runtime_argument<'a>(
    value: &'a Node,
    bindings: &HashSet<String>,
    syntax: &Syntax,
) -> Option<&'a Node> {
    let call = if syntax.family.unwrap_or(syntax.id) == "c" {
        if !value.is("Method") || value.str("name") != Some("text") {
            return None;
        }
        value.node("receiver")?
    } else {
        value
    };
    if call.is("Call")
        && bindings.contains(&spelling(syntax, call.str("callee")?))
        && let [argument] = call.nodes("arguments").as_slice()
    {
        return Some(*argument);
    }
    None
}

/// `print *, real_text(ratio)` prints the real `ratio`: the routine is how the
/// target spells the print, so the meta program holds the value alone.
fn unwrapped(program: Node, bindings: &[String], syntax: &Syntax) -> Node {
    // Recognize native output before unwrapping its real arguments.
    let program = if matches!(syntax.id, "c" | "cpp" | "objc") {
        super::rules::recognize_output(program, Some(syntax))
    } else {
        program
    };
    let bindings: HashSet<String> = bindings.iter().map(|name| spelling(syntax, name)).collect();
    let unwrap = |values: Vec<&Node>| -> Vec<Node> {
        values
            .into_iter()
            .map(|value| {
                runtime_argument(value, &bindings, syntax)
                    .unwrap_or(value)
                    .clone()
            })
            .collect()
    };
    // Pascal's WriteLn is still a call here; its arguments are what it prints.
    let mut print_calls: HashSet<String> = syntax
        .print_calls
        .iter()
        .flat_map(|calls| calls.line.iter().chain(calls.text))
        .map(|name| spelling(syntax, name))
        .collect();
    if syntax.id == "gml" {
        print_calls.insert(spelling(syntax, "string"));
    } else if syntax.id == "cpp" {
        print_calls.insert(spelling(syntax, "write_text"));
    }
    rewrite(program, |mut current| {
        let list = match current.kind.as_str() {
            "Print" | "BuiltTextPart" => {
                if let Some(value) = current
                    .node("value")
                    .and_then(|value| runtime_argument(value, &bindings, syntax))
                {
                    current.set("value", value.clone());
                }
                return current;
            }
            "Interpolation" | "BuiltTextJoin" => "parts",
            "Binary" if current.str("operator") == Some("concatenate") => {
                for key in ["left", "right"] {
                    if let Some(value) = current
                        .node(key)
                        .and_then(|value| runtime_argument(value, &bindings, syntax))
                    {
                        current.set(key, value.clone());
                    }
                }
                return current;
            }
            "Call"
                if print_calls
                    .contains(&spelling(syntax, current.str("callee").unwrap_or_default())) =>
            {
                "arguments"
            }
            _ => return current,
        };
        let values = current.nodes(list);
        if values
            .iter()
            .any(|value| runtime_argument(value, &bindings, syntax).is_some())
        {
            let values = unwrap(values);
            current.set(list, values);
        }
        current
    })
}

/// A rule cannot refuse a program, so the parser asks before the rules run:
/// the routine is only the spelling of a printed real.
pub(crate) fn validate(tree: &Node, syntax: &Syntax) -> Result<()> {
    let bindings = tree.texts("realPrintingBindings");
    if bindings.is_empty() {
        return Ok(());
    }
    let built = super::text_building::recognize_runtime_calls(tree.clone(), syntax.id);
    let native = super::text_building::recognize_native(built, syntax.id);
    let read = unwrapped(native, &bindings, syntax);
    let used = names_of(&read, |name| spelling(syntax, name));
    if bindings
        .iter()
        .any(|binding| used.contains(&spelling(syntax, binding)))
    {
        return Err(GrammarError::new(
            "Real printing routine is redefined or used outside a printed text",
        ));
    }
    Ok(())
}

pub(crate) fn recognize(mut program: Node, settings: &Settings) -> Node {
    let binary64 = program.texts("binary64Bindings");
    if !binary64.is_empty() {
        program.remove("binary64Bindings");
        program = unwrap_binary64(program, &binary64);
    }
    let bindings = program.texts("realPrintingBindings");
    if bindings.is_empty() {
        return program;
    }
    program.remove("realPrintingBindings");
    match language_syntax(&settings.from) {
        Ok(syntax) => unwrapped(program, &bindings, &syntax),
        Err(_) => program,
    }
}

fn unwrap_binary64(program: Node, bindings: &[String]) -> Node {
    rewrite(program, |current| {
        if current.is("Call")
            && current
                .str("callee")
                .is_some_and(|callee| bindings.iter().any(|name| name == callee))
            && current.nodes("arguments").len() == 1
        {
            return current.nodes("arguments")[0].clone();
        }
        current
    })
}

pub(crate) fn validate_binary64(tree: &Node) -> Result<()> {
    let bindings = tree.texts("binary64Bindings");
    if bindings.is_empty() {
        return Ok(());
    }
    let used = names_of(&unwrap_binary64(tree.clone(), &bindings), str::to_owned);
    if bindings.iter().any(|binding| used.contains(binding)) {
        return Err(GrammarError::new(
            "D binary64 routine is redefined or used as a value",
        ));
    }
    Ok(())
}

fn plain(name: &str) -> String {
    name.to_lowercase().replace('_', "")
}

fn unused_name(base: &str, used: &HashSet<String>) -> String {
    let mut name = base.to_owned();
    let mut count = 2;
    while used.contains(&plain(&name)) {
        name = format!("{base}{count}");
        count += 1;
    }
    name
}

/// The routine gets a name no name of the program is written as: a target
/// spells `realText` in its own convention (real_text, Real_Text), so the
/// names are compared without their capitals and underscores.
pub(crate) fn prepare_emitter(e: &mut Emitter, program: &Node) {
    let Some(base) = base_name(printer_id(&e.syntax)) else {
        return;
    };
    let used = names_of(program, plain);
    e.real_printer = unused_name(base, &used);
    if e.id() == "d" {
        e.binary64_name = unused_name(BINARY64_NAME, &used);
    }
}

fn routine_name(e: &Emitter) -> Option<String> {
    let base = base_name(printer_id(&e.syntax))?;
    Some(if e.real_printer.is_empty() {
        base.to_owned()
    } else {
        e.real_printer.clone()
    })
}

/// A printed value as the target writes it: a real goes through the routine.
pub(crate) fn printed(e: &mut Emitter, part: &Node, parent: f64) -> Result<String> {
    let Some(name) = routine_name(e).filter(|_| is_real(part)) else {
        return e.expression_in(part, parent);
    };
    e.uses.insert("real-printing");
    if e.id() == "cpp" {
        e.uses.extend(["charconv", "cmath", "string"]);
    } else if e.id() == "c" {
        e.uses.extend(["math.h", "stdlib.h", "string.h"]);
    }
    if e.id() == "lean" {
        let written = format!("{name} {}", e.expression_in(part, 8.0)?);
        return Ok(if parent > 6.0 {
            format!("({written})")
        } else {
            written
        });
    }
    let written = e.expression(part)?;
    Ok(match e.id() {
        "ada" => format!("{name} ({written})"),
        "c" => format!("{name}({written}).text"),
        _ => format!("{name}({written})"),
    })
}

/// The lines of the routine, when a real is printed.
pub(crate) fn routine_lines(e: &Emitter) -> Vec<String> {
    if !e.uses.contains("real-printing") {
        return vec![];
    }
    let (Some(routine), Some(name)) = (ROUTINES.get(printer_id(&e.syntax)), routine_name(e)) else {
        return vec![];
    };
    routine
        .replace("$TEXT$", &name)
        .trim_end()
        .lines()
        .map(str::to_owned)
        .collect()
}

pub(crate) fn materialize_binary64(e: &mut Emitter, operand: &Node) -> Result<String> {
    e.uses.insert(BINARY64_ROUTINE);
    let written = e.expression(operand)?;
    Ok(format!("{}({written})", e.binary64_name))
}

/// These targets define a routine before the functions that call it.
pub(crate) fn prelude(e: &Emitter, lines: &mut Vec<String>) {
    if e.uses.contains(BINARY64_ROUTINE) {
        let routine = ROUTINES[BINARY64_ROUTINE].replace("$TEXT$", &e.binary64_name);
        lines.extend(routine.lines().map(str::to_owned));
        lines.push(String::new());
    }
    if !matches!(
        printer_id(&e.syntax),
        "pascal" | "lean" | "c" | "cpp" | "d" | "r" | "gml"
    ) {
        return;
    }
    let routine = routine_lines(e);
    if !routine.is_empty() {
        lines.extend(routine);
        lines.push(String::new());
    }
}
