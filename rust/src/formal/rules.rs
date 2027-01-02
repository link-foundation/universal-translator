//! Rule layers. Each rule is a small, named function from tree to tree, so
//! callers can reorder, remove, replace or decorate any of them.
//!
//! "understanding" rules turn a parsed source program into the language
//! independent meta program; "meaning" rules run after type inference;
//! "context" rules adapt the program to its target (for example comments).

mod argument_passing;
use crate::meta::ontology::library_spellings;
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, LazyLock};

use super::arrays::{expand_array_fills, raise_array_fills, recognize_arrays};
use super::common_library::{recognize_common_library, spell_common_library};
use super::documentation::recognize_documentation;
use super::for_each::{expand_for_each, raise_formal_for_each};
use super::function_scope::declare_bindings;
pub use super::function_scope::declare_on_first_assignment;
use super::languages::{
    Blocks, ImmutableParameters, IntegerDivision, Role, Syntax, language_syntax,
};
use super::names::{
    ascii_name, avoid_reserved, is_reserved, name_words, neutral_name, rename_declared,
    restore_reserved, spell_name,
};
use super::numbers::{arithmetic_operator, slash_operator};
use super::questions::recognize_questions;
use super::versions::{PYTHON_UTF8_DECLARATION, split_version};
pub use crate::meta::counting_loops::raise_counting_loops;
use crate::meta::truth::raise_truth_functions;
use crate::meta::{Mode, Rule, Settings};
use crate::meta::{Node, binary, block, layout, rewrite, rewrite_opt, text, walk};

fn rule(name: &str, apply: impl Fn(Node, &Settings) -> Node + Send + Sync + 'static) -> Rule {
    Rule {
        name: name.to_owned(),
        apply: Arc::new(apply),
    }
}

/// The rules that turn a parsed source program into a meta program.
pub fn understanding_rules() -> Vec<Rule> {
    vec![
        rule("recognizeDocumentation", recognize_documentation),
        rule("recognizeSqlValues", super::sql_values::recognize),
        rule(
            "recognizeBuiltTextCalls",
            super::text_building::recognize_calls,
        ),
        rule("recognizeNativeText", |program, settings| {
            super::text_building::recognize_native(program, split_version(&settings.from).0)
        }),
        rule("recognizeRealPrinting", super::real_printing::recognize),
        rule("finishNativeText", super::text_building::finish_native),
        rule("recognizeTextHelpers", |program, _| {
            super::runtime_operations::recognize(program)
        }),
        rule("recognizeSteppedRanges", super::stepped_range::recognize),
        rule("recognizeRandomIntegers", super::random_integers::recognize),
        rule("recognizeObjpak", super::objpak::recognize_objpak),
        rule("lowerJavaStringBuilders", |program, settings| {
            super::java_string_builders::lower(program, &settings.from)
        }),
        rule("lowerJavaNio", |program, settings| {
            super::java_nio::lower(program, &settings.from)
        }),
        rule("findEntryPoint", |program, settings| {
            entry_point(program, Some(&settings.from))
        }),
        rule("recognizeQuestions", recognize_questions),
        rule("concatenationOperator", concatenation_operator),
        rule(
            "recognizeOwnedTexts",
            super::rust_texts::recognize_owned_texts,
        ),
        rule("integerDivisionCalls", integer_division_calls),
        rule("recognizeCommonLibrary", |program, settings| {
            recognize_common_library(program, &settings.from)
        }),
        rule("recognizeArrays", recognize_arrays),
        rule("recognizeStandardError", super::standard_error::recognize),
        rule("recognizePrint", recognize_print),
        rule("dropTextConversions", drop_text_conversions),
        rule("dropEmptyStatements", drop_empty_statements),
        rule("expandCompoundAssignment", |program, settings| {
            let syntax = language_syntax(&settings.from).ok();
            expand_compound_assignment(program, syntax.as_ref())
        }),
        rule("dropParameterCopies", |program, settings| {
            drop_parameter_copies_for(program, settings.from == "elixir")
        }),
        rule("declareOnFirstAssignment", |program, settings| {
            declare_bindings(program, &settings.from)
        }),
        rule("raiseCountingLoops", |program, _| {
            raise_counting_loops(program)
        }),
        rule("raiseArrayFills", raise_array_fills),
        rule("raiseForEach", raise_formal_for_each),
        rule("raiseTruthValues", raise_truth_values),
        rule("recognizeObjects", super::objects::recognize),
        rule(
            "recognizeRecordInstances",
            super::record_instances::recognize,
        ),
        rule("recognizeArrayGrowth", super::array_growth::recognize),
        rule("captureRangeBounds", |program, settings| {
            crate::meta::counting_loops::capture_range_bounds(
                program,
                split_version(&settings.from).0,
            )
        }),
        rule("inferMutability", |program, _| infer_mutability(program)),
        rule("dropSourceDetails", |program, _| {
            drop_source_details(program)
        }),
        rule("neutralNames", |program, settings| {
            neutral_names(program, &settings.from)
        }),
        rule("raiseCArrayResults", super::c_array_results::raise_results),
    ]
}

/// The rules that run after type inference.
pub fn meaning_rules() -> Vec<Rule> {
    vec![
        rule("lowerVectorClones", super::rust_texts::lower_vector_clones),
        rule("recognizeTextReceivers", |program, settings| {
            super::runtime_operations::recognize_receivers(program, split_version(&settings.from).0)
        }),
        // A repeated v.size() can look like a mutating method call until
        // type inference resolves it to a Length.
        rule("raiseTypedCountingLoops", |program, settings| {
            if split_version(&settings.from).0 == "cpp" {
                raise_counting_loops(program)
            } else {
                program
            }
        }),
        rule("lowerTextRepetition", super::text_repetition::lower),
        rule("raiseForEach", raise_formal_for_each),
        rule(
            "raiseIntegerArithmetic",
            crate::meta::integer_arithmetic::raise,
        ),
        rule("concatenationToInterpolation", |program, settings| {
            normalize_concatenation(program, split_version(&settings.from).0)
        }),
        rule("raiseBufferedGmlLines", super::gml_output::raise),
        rule(
            "normalizeObjectiveCConditions",
            super::objpak::normalize_objc_conditions,
        ),
        rule("normalizeIntegerConditions", |program, settings| {
            let language = split_version(&settings.from).0;
            if matches!(language, "python" | "javascript" | "typescript") {
                crate::meta::truth::normalize_numeric_tests(program, language)
            } else {
                program
            }
        }),
        rule(
            "separateTypedLocals",
            super::function_scope::separate_typed_locals,
        ),
        rule("argumentPassing", argument_passing::infer),
    ]
}

/// The rules that adapt a meta program to its target.
pub fn context_rules() -> Vec<Rule> {
    vec![
        rule("adaptComments", adapt_comments),
        rule("copyReassignedParameters", copy_reassigned_parameters),
        rule("lowerCArrayResults", super::c_array_results::lower_results),
        rule("expandArrayFills", expand_array_fills),
        rule("expandForEach", expand_for_each),
        rule("lowerTextEquality", |program, settings| {
            super::runtime_operations::lower_equality(program, &settings.to)
        }),
        rule("spellTruthBindings", |program, settings| {
            if settings.to == "perl"
                && let Ok(syntax) = language_syntax(&settings.target)
                && let Some(words) = syntax.words
            {
                return crate::meta::truth::spell_truth_bindings(program, words);
            }
            program
        }),
        rule("spellNames", spell_names),
        rule("spellCommonLibrary", spell_common_library),
        rule("lowerSocketParameters", super::io::lower_socket_parameters),
    ]
}

// ---------------------------------------------------------------------------
// Understanding layer
// ---------------------------------------------------------------------------

/// Perl writes true and false as 1 and 0.
pub fn raise_truth_values(program: Node, settings: &Settings) -> Node {
    let words = language_syntax(&settings.from)
        .ok()
        .and_then(|syntax| syntax.words);
    if words.is_some_and(|(yes, no)| yes == "1" || no == "0") {
        rewrite(raise_truth_functions(program), |mut current| {
            if matches!(current.kind.as_str(), "If" | "While")
                && let Some(condition) = current.node("condition")
                && (condition.is_number(0.0) || condition.is_number(1.0))
            {
                let mut value = Node::new("Boolean").with("value", condition.is_number(1.0));
                value.origin = condition.origin.clone();
                current.set("condition", value);
            }
            crate::meta::truth::read_truth_binding(current)
        })
    } else {
        program
    }
}

fn flatten_classes(items: Vec<Node>) -> Vec<Node> {
    items
        .into_iter()
        .flat_map(|item| {
            if item.is("Class") {
                flatten_classes(item.node_list("items"))
            } else {
                vec![item]
            }
        })
        .collect()
}

/// "Program.square" for every function of a class of the program.
fn class_function_names(items: &[Node], owner: Option<&str>, names: &mut HashSet<String>) {
    for item in items {
        if item.is("Class") {
            class_function_names(&item.node_list("items"), item.str("name"), names);
        } else if let (Some(owner), true) = (owner, item.is("Function")) {
            names.insert(format!("{owner}.{}", item.str("name").unwrap_or_default()));
        }
    }
}

/// `Program.square(3)` calls a function of the program. The classes are
/// flattened, so the call names the plain function.
fn unqualify_class_calls(program: Node, items: &[Node]) -> Node {
    let mut qualified = HashSet::new();
    class_function_names(items, None, &mut qualified);
    if qualified.is_empty() {
        return program;
    }
    rewrite(program, |mut current| {
        let callee = current.str("callee").map(str::to_string);
        if let Some(callee) =
            callee.filter(|callee| current.is("Call") && qualified.contains(callee))
        {
            let last = callee.rsplit('.').next().unwrap_or_default().to_string();
            current.set("callee", last);
        }
        current
    })
}

fn is_call_to(statement: &Node, function_name: &str) -> bool {
    statement.is("Evaluate")
        && statement.node("expression").is_some_and(|expression| {
            expression.is("Call")
                && expression.str("callee") == Some(function_name)
                && expression.nodes("arguments").is_empty()
        })
}

fn is_python_main_guard(statement: &Node) -> bool {
    statement.is("If")
        && statement.node("condition").is_some_and(|condition| {
            condition.is("Binary")
                && condition
                    .node("left")
                    .is_some_and(|left| left.is_name("__name__"))
        })
}

/// Sort top-level items into file comments, imports, functions and
/// statements. Comments directly above a function belong to that function.
fn collect_items(items: Vec<Node>) -> Node {
    let mut comments = Vec::new();
    let mut imports = Vec::new();
    let mut functions = Vec::new();
    let mut definitions = Vec::new();
    let mut statements = Vec::new();
    let mut pending: Vec<Node> = Vec::new();
    for item in crate::meta::callables::lexical_arrows(items) {
        if item.is("Comment") || item.is("Blank") {
            pending.push(item);
            continue;
        }
        if imports.len() + functions.len() + definitions.len() + statements.len() == 0 {
            // Comments before the last empty line describe the file; the
            // ones after it (all of them without an empty line) describe
            // the first item.
            if let Some(split) = pending.iter().rposition(|trivia| trivia.is("Blank")) {
                let rest = pending.split_off(split + 1);
                comments.extend(pending.iter().filter(|node| node.is("Comment")).cloned());
                pending = rest;
            }
        }
        // An empty line after a function is kept only where the source has one.
        if let Some(previous) = functions.last_mut() {
            let previous: &mut Node = previous;
            if previous.get("blankAfter").is_none() {
                let blank = pending.iter().any(|trivia| trivia.is("Blank"));
                previous.set("blankAfter", blank);
            }
        }
        if item.is("Import") {
            // An import keeps no comments: the ones above it describe the file.
            comments.extend(pending.iter().filter(|node| node.is("Comment")).cloned());
            imports.push(item.str("text").unwrap_or_default().to_owned());
        } else if item.is("Function") {
            functions.push(crate::source_origins::attach_comments(
                item, "comments", &pending,
            ));
        } else if item.is("RecordDefinition") || item.is("ClassDefinition") {
            definitions.push(crate::source_origins::attach_comments(
                item, "comments", &pending,
            ));
        } else {
            if let Some(order) = item.number("cppFileOrder") {
                for trivia in &mut pending {
                    trivia.set("cppFileOrder", order);
                }
            }
            statements.append(&mut pending);
            statements.push(item);
        }
        pending.clear();
    }
    statements.append(&mut pending);
    crate::source_origins::attach_comments(
        Node::new("Program")
            .with("imports", imports)
            .with("functions", functions)
            .with_opt(
                "definitions",
                (!definitions.is_empty()).then_some(definitions),
            )
            .with("main", block(layout(statements))),
        "comments",
        &comments,
    )
}

fn is_exit_success(statement: Option<&Node>) -> bool {
    statement.is_some_and(|statement| {
        statement.is("Return")
            && statement
                .node("value")
                .is_some_and(|value| value.is_number(0.0))
    })
}

fn c_entry_parameters(entry: &Node) -> Option<Vec<Node>> {
    let parameters = entry.nodes("parameters");
    let [count, vector] = parameters.as_slice() else {
        return None;
    };
    if entry.str("name") != Some("main")
        || count.str("type") != Some("integer")
        || vector.str("type")?.replace(' ', "") != "source:char**"
    {
        return None;
    }
    let names = [count.str("name")?, vector.str("name")?];
    let mut used = false;
    walk(entry.node("body")?, |item| {
        if matches!(
            item.kind.as_str(),
            "Name" | "Assignment" | "AssignmentExpression" | "IndexAssignment"
        ) && item.str("name").is_some_and(|name| names.contains(&name))
        {
            used = true;
        }
    });
    used.then(|| {
        vec![
            (**count).clone(),
            (**vector).clone().with("type", "array<text>"),
        ]
    })
}

/// Collect functions, the entry point and file comments into a Program. The
/// body of `main` becomes the program's main block.
pub fn find_entry_point(source: Node) -> Node {
    entry_point(source, None)
}

// A local function declaration is bound on JS block entry. Move the
// remaining group before its first forward use, retaining the order of
// earlier initializers and leaving arrow initializers in place.
fn hoist_local_functions(mut current: Node) -> Node {
    fn local(item: &Node) -> bool {
        item.is("Function") && item.str("arrow").is_none()
    }
    if !current.is("Block") {
        return current;
    }
    let statements = current.nodes("statements");
    let Some(last) = statements.iter().rposition(|item| local(item)) else {
        return current;
    };
    let names: HashSet<_> = statements
        .iter()
        .filter(|item| local(item))
        .filter_map(|item| item.str("name"))
        .collect();
    for (index, statement) in statements[..last].iter().enumerate() {
        if local(statement) {
            continue;
        }
        let mut used = false;
        walk(statement, |item| {
            let name = item.str(if item.is("Name") { "name" } else { "callee" });
            used |= name.is_some_and(|name| names.contains(name));
        });
        if used {
            let mut reordered = current.node_list("statements");
            reordered[index..].sort_by_key(|item| !local(item));
            current.set("statements", reordered);
            break;
        }
    }
    current
}

// Keep the Python 2 encoding directive in the CST, outside documentation.
fn python_body(items: &mut Vec<Node>) {
    let Some(origin) = items.first().and_then(|item| item.origin.as_ref()) else {
        return;
    };
    let source = &origin.source;
    let index = usize::from(source.starts_with("#!"));
    if !source.is_ascii()
        && source.lines().nth(index) == Some(PYTHON_UTF8_DECLARATION)
        && items.get(index).is_some_and(|item| {
            item.is("Comment") && item.str("text") == PYTHON_UTF8_DECLARATION.strip_prefix("# ")
        })
    {
        items.remove(index);
    }
}

fn entry_point(source: Node, from: Option<&str>) -> Node {
    let language = from
        .map(|id| split_version(id).0)
        .or_else(|| source.str("language"))
        .map(str::to_owned);
    let language = language.as_deref();
    let source = match language {
        Some("javascript" | "typescript") => rewrite(source, hoist_local_functions),
        Some(id @ ("c" | "cpp" | "kotlin" | "scala" | "groovy" | "dart" | "zig")) => {
            super::io::raise_argument_calls(source, id)
        }
        _ => source,
    };
    let mut items = source.node_list("items");
    if from == Some("python@2") {
        python_body(&mut items);
    }
    if language == Some("cpp") {
        super::cpp_library::mark_cpp_file_items(&mut items);
    }
    let program = unqualify_class_calls(collect_items(flatten_classes(items.clone())), &items);
    let mut program = super::parser::callbacks::read_callbacks(program, language);
    if source.flag("nativeRattle") == Some(true) {
        program.set("nativeRattle", true);
    }
    if let Some(bindings) = source.get("pointerBindings") {
        program.set("pointerBindings", bindings.clone());
    }
    let mut functions = program.node_list("functions");
    let Some(index) = functions
        .iter()
        .position(|item| matches!(item.str("name"), Some("main" | "Main")))
    else {
        if language == Some("rattle")
            && program
                .node("main")
                .is_some_and(|main| main.nodes("statements").is_empty())
        {
            program.set("rattleLibrary", true);
        }
        return program;
    };
    if language
        .and_then(|id| language_syntax(id).ok())
        .is_some_and(|s| s.id != "vb" && s.entry_point == super::languages::EntryPoint::TopLevel)
        && !program.node("main").is_some_and(|main| {
            main.nodes("statements")
                .into_iter()
                .any(is_python_main_guard)
        })
    {
        return program;
    }
    let entry = functions.remove(index);
    let entry_name = entry.str("name").unwrap_or_default();
    let main = program
        .node("main")
        .cloned()
        .unwrap_or_else(|| block(vec![]));
    let mut statements: Vec<Node> = main
        .node_list("statements")
        .into_iter()
        .filter(|statement| !is_call_to(statement, entry_name) && !is_python_main_guard(statement))
        .collect();
    if language == Some("rust")
        && let Some(body) = entry.node("body")
        && statements.iter().any(|s| {
            s.is("Declaration")
                && body
                    .nodes("statements")
                    .iter()
                    .any(|local| local.is("Declaration") && local.str("name") == s.str("name"))
        })
    {
        statements.push(
            Node::new("Evaluate").with(
                "expression",
                Node::new("Call")
                    .with("callee", entry_name)
                    .with("arguments", Vec::<Node>::new()),
            ),
        );
        return program.with("main", block(statements));
    }
    if let Some(body) = entry.node("body") {
        statements.extend(body.node_list("statements"));
    }
    // `return 0;` at the end of C's main is the default exit status.
    // An explicit Rattle exit status makes even a zero return significant.
    let status = entry
        .str("returnType")
        .filter(|ty| language == Some("rattle") && (*ty == "integer" || ty.starts_with("source:")));
    if status.is_none() && is_exit_success(statements.last()) {
        statements.pop();
    }
    if matches!(language, Some("c" | "cpp"))
        && let Some(parameters) = c_entry_parameters(&entry)
    {
        program.set("mainParameters", parameters);
    }
    program.set("functions", functions);
    let mut main = block(statements);
    if let Some(status) = status {
        main.set("returnType", status);
    }
    program.set("main", main);
    program.set("mainComments", entry.texts("comments"));
    crate::source_origins::attach_comment_origins(
        program,
        "mainComments",
        crate::source_origins::comment_origins(&entry, "comments"),
    )
}

static LINE_CALLS: LazyLock<Vec<&str>> =
    LazyLock::new(|| library_spellings("library-print-line", "call", None));
static TEXT_CALLS: LazyLock<Vec<&str>> =
    LazyLock::new(|| library_spellings("library-print", "call", None));
static FORMAT_CALLS: LazyLock<Vec<&str>> =
    LazyLock::new(|| library_spellings("library-print", "format", None));

fn join_with_spaces(values: Vec<Node>) -> Node {
    join_with(values, &text(" "))
}

fn join_with(mut values: Vec<Node>, separator: &Node) -> Node {
    if values.len() == 1 {
        return values.remove(0);
    }
    let mut parts = Vec::new();
    for (index, value) in values.into_iter().enumerate() {
        if index > 0 {
            parts.push(separator.clone());
        }
        parts.push(value);
    }
    Node::new("Interpolation").with("parts", parts)
}

/// The length of the placeholder starting at `index`, if one does.
fn percent_placeholder_length(format: &[char], index: usize) -> Option<usize> {
    let at = |offset: usize| format.get(index + offset).copied();
    if at(0) != Some('%') {
        return None;
    }
    let mut length = 1;
    while length < 3 && at(length) == Some('l') {
        length += 1;
    }
    if at(length) == Some('d') {
        return Some(length + 1);
    }
    if length == 1 && matches!(at(1), Some('i' | 's' | 'c' | 'v' | 't' | '%')) {
        return Some(2);
    }
    // A real: %f, %g, %e, %G.
    let length = if at(1) == Some('l') { 2 } else { 1 };
    matches!(at(length), Some('f' | 'g' | 'e' | 'G')).then_some(length + 1)
}

/// The parts of a printf-style format with its values, or None when the
/// format holds a placeholder the meta language does not express (a width,
/// a precision, a hexadecimal) or the values do not match the placeholders:
/// the call then stays a call, rather than a text that drops a value or a
/// digit.
pub(super) fn read_percent_format(format: &str, values: &[Node]) -> Option<Vec<Node>> {
    let characters: Vec<char> = format.chars().collect();
    let mut parts = Vec::new();
    let mut literal = String::new();
    let mut next_value = values.iter();
    let mut index = 0;
    while index < characters.len() {
        let Some(length) = percent_placeholder_length(&characters, index) else {
            if characters[index] == '%' {
                return None;
            }
            literal.push(characters[index]);
            index += 1;
            continue;
        };
        if !literal.is_empty() {
            parts.push(text(std::mem::take(&mut literal)));
        }
        let placeholder: String = characters[index..index + length].iter().collect();
        match placeholder.as_str() {
            "%%" => parts.push(text("%")),
            _ => parts.push(next_value.next()?.clone()),
        }
        index += length;
    }
    if next_value.next().is_some() {
        return None;
    }
    if !literal.is_empty() {
        parts.push(text(literal));
    }
    Some(parts)
}

fn text_value(node: &Node) -> Option<&str> {
    if node.is("Text") {
        node.str("value")
    } else {
        None
    }
}

pub fn parts_to_value(parts: Vec<Node>) -> Node {
    let mut merged: Vec<Node> = Vec::new();
    for part in parts {
        if let (Some(value), Some(previous)) =
            (text_value(&part), merged.last().and_then(text_value))
        {
            let joined = format!("{previous}{value}");
            *merged.last_mut().expect("a previous part") = text(joined);
        } else if text_value(&part) != Some("") {
            merged.push(part);
        }
    }
    match merged.len() {
        0 => text(""),
        // A format with a single placeholder prints just that value.
        1 => merged.remove(0),
        _ => Node::new("Interpolation").with("parts", merged),
    }
}

fn without_trailing_newline(mut parts: Vec<Node>) -> (Vec<Node>, bool) {
    let stripped = parts
        .last()
        .and_then(text_value)
        .and_then(|value| value.strip_suffix('\n'))
        .map(str::to_owned);
    match stripped {
        Some(value) => {
            parts.pop();
            parts.push(text(value));
            (parts, true)
        }
        None => (parts, false),
    }
}

fn stream_parts(expression: &Node) -> Vec<Node> {
    if expression.is("Binary") && expression.str("operator") == Some("stream") {
        let mut parts = expression
            .node("left")
            .map(stream_parts)
            .unwrap_or_default();
        parts.extend(expression.node("right").cloned());
        return parts;
    }
    vec![expression.clone()]
}

fn print(value: Node, newline: bool) -> Node {
    Node::new("Print")
        .with("value", value)
        .with("newline", newline)
}

/// Whether an output procedure ends the line or writes text as it is.
#[derive(Clone, Copy, PartialEq, Eq)]
enum PrintKind {
    Line,
    Text,
}

/// Which kind of output procedure a call names, from the source language's
/// own output procedures where it lists them.
fn print_kind(callee: &str, syntax: Option<&Syntax>) -> Option<PrintKind> {
    if let Some((syntax, own)) =
        syntax.and_then(|syntax| syntax.print_calls.map(|own| (syntax, own)))
    {
        let matches = |name: &&str| {
            if syntax.case_insensitive {
                name.eq_ignore_ascii_case(callee)
            } else {
                *name == callee
            }
        };
        return if own.line.iter().any(matches) {
            Some(PrintKind::Line)
        } else if own.text.iter().any(matches) {
            Some(PrintKind::Text)
        } else {
            None
        };
    }
    if LINE_CALLS.contains(&callee) {
        Some(PrintKind::Line)
    } else if TEXT_CALLS.contains(&callee) || callee == "echo" {
        Some(PrintKind::Text)
    } else {
        None
    }
}

/// The parts of the printed values, with interpolations spread out.
fn spread_interpolations(values: Vec<Node>) -> Vec<Node> {
    values
        .into_iter()
        .flat_map(|value| {
            if value.is("Interpolation") {
                value.node_list("parts")
            } else {
                vec![value]
            }
        })
        .collect()
}

/// The value of the last named argument called one of `names`.
fn named_value<'a>(named: &'a [Node], names: [&str; 2]) -> Option<&'a Node> {
    named
        .iter()
        .rev()
        .find(|argument| {
            argument
                .str("name")
                .is_some_and(|name| names.contains(&name))
        })
        .and_then(|argument| argument.node("value"))
}

/// Python's `print(..., sep=, end=)` and Swift's `print(..., separator:,
/// terminator:)`: an empty end keeps the line open (`""` reads as an empty
/// interpolation where quotes interpolate), and any other end is printed
/// after the values, so `end="!"` is not lost.
fn print_line(values: Vec<Node>, named: &[Node]) -> Node {
    let joined = match (values.is_empty(), named_value(named, ["sep", "separator"])) {
        (true, _) => text(""),
        (false, Some(separator)) => join_with(values, separator),
        (false, None) => join_with_spaces(values),
    };
    let Some(end) = named_value(named, ["end", "terminator"]) else {
        return print(joined, true);
    };
    if text_value(end) == Some("") || (end.is("Interpolation") && end.node_list("parts").is_empty())
    {
        return print(joined, false);
    }
    let (parts, newline) =
        without_trailing_newline(spread_interpolations(vec![joined, end.clone()]));
    print(parts_to_value(parts), newline)
}

fn print_from_call(call: &Node, syntax: Option<&Syntax>) -> Option<Node> {
    if super::standard_error::redirects_native_print(call, syntax.map(|syntax| syntax.id)) {
        return None;
    }
    let callee = call.str("callee").unwrap_or_default();
    let kind = print_kind(callee, syntax);
    let arguments = call.node_list("arguments");
    let (named, values): (Vec<Node>, Vec<Node>) = arguments
        .into_iter()
        .partition(|value| value.is("NamedArgument"));
    if super::rust_print::is_print(callee) {
        return print_from_rust(call, &values, &named);
    }
    if syntax.is_some_and(|s| s.id == "ruby") && callee == "puts" && values.len() == 1 {
        let (parts, newline) = without_trailing_newline(spread_interpolations(values.clone()));
        if newline {
            return Some(print(parts_to_value(parts), true));
        }
    }
    // D's writeln prints its arguments one after another, without spaces.
    let adjacent = syntax.and_then(|syntax| syntax.print_calls);
    if kind == Some(PrintKind::Line) && adjacent.is_some_and(|calls| calls.adjacent) {
        let origin = match values.as_slice() {
            [only] => only.origin.clone(),
            _ => None,
        };
        let mut value = parts_to_value(spread_interpolations(values));
        if value.is("Interpolation") {
            value.origin = origin;
        }
        return Some(print(value, true));
    }
    if kind == Some(PrintKind::Line) {
        return Some(print_line(values, &named));
    }
    if kind == Some(PrintKind::Text) {
        let (parts, newline) = without_trailing_newline(spread_interpolations(values));
        return Some(print(parts_to_value(parts), newline));
    }
    if !FORMAT_CALLS.contains(&callee) {
        return None;
    }
    let (format, values) = values.split_first()?;
    let (parts, newline) =
        without_trailing_newline(read_percent_format(text_value(format)?, values)?);
    Some(print(parts_to_value(parts), newline))
}

fn print_from_rust(call: &Node, values: &[Node], named: &[Node]) -> Option<Node> {
    let line = call.str("callee") == Some("println!");
    if line && values.is_empty() && named.is_empty() {
        return Some(print(text(""), true));
    }
    let (format, values) = values.split_first()?;
    let format = text_value(format)?;
    let Some(parts) = super::rust_print::parts(format, values, named) else {
        return Some(Node::new("Evaluate").with(
            "expression",
            super::rust_print::native_call(call, format, named),
        ));
    };
    let (parts, newline) = if line {
        (parts, true)
    } else {
        without_trailing_newline(parts)
    };
    Some(print(parts_to_value(parts), newline))
}

fn ends_with(node: Option<&Node>, suffix: &str) -> bool {
    node.is_some_and(|node| {
        node.is("Name") && node.str("name").is_some_and(|name| name.ends_with(suffix))
    })
}

/// Replace each known output procedure with the Print concept.
/// The statement an indentation language writes into an empty block
/// (Python's `pass`, Nim's `discard`) does nothing, so it is no statement of
/// the meta language. Without this rule `pass` read back as a variable.
pub fn drop_empty_statements(program: Node, settings: &Settings) -> Node {
    let Ok(syntax) = language_syntax(&settings.from) else {
        return program;
    };
    if syntax.blocks != Blocks::Indentation {
        return program;
    }
    let empty = syntax.empty_statement.unwrap_or("pass");
    rewrite_opt(program.clone(), |current| {
        let is_empty = current.is("Evaluate")
            && current.node("expression").is_some_and(|expression| {
                expression.is("Name") && expression.str("name") == Some(empty)
            });
        (!is_empty).then_some(current)
    })
    .unwrap_or(program)
}

pub fn recognize_print(program: Node, settings: &Settings) -> Node {
    let syntax = language_syntax(&settings.from).ok();
    recognize_output(program, syntax.as_ref())
}

pub(super) fn recognize_output(program: Node, syntax: Option<&Syntax>) -> Node {
    // Keep unbound captures in the format string so diagnostic order survives.
    let rattle = syntax.is_some_and(|s| s.id == "rattle");
    let mut names = HashSet::new();
    if rattle {
        walk(&program, |item| {
            if !item.is("Name")
                && let Some(name) = item.str("name")
            {
                names.insert(name.to_owned());
            }
            for param in item.nodes("parameters") {
                if let Some(name) = param.str("name") {
                    names.insert(name.to_owned());
                }
            }
            if let Some(name) = item.str("variable") {
                names.insert(name.to_owned());
            }
        });
    }
    rewrite(program, |current| {
        if !current.is("Evaluate") {
            return current;
        }
        let Some(expression) = current.node("expression") else {
            return current;
        };
        if expression.is("Call") {
            if rattle && super::rust_print::unresolved_capture(expression, &names) {
                return current;
            }
            return print_from_call(expression, syntax).unwrap_or(current);
        }
        if expression.is("Binary") && expression.str("operator") == Some("stream") {
            let mut values = stream_parts(expression);
            let stream = values.remove(0);
            if ends_with(Some(&stream), "cout") {
                if ends_with(values.last(), "endl") {
                    values.pop();
                    values.push(text("\n"));
                }
                let (parts, newline) = without_trailing_newline(values);
                return print(parts_to_value(parts), newline);
            }
        }
        current
    })
}

/// `str(total)` printed or joined to a text converts only what printing and
/// interpolation already convert, so the conversion is dropped there.
pub fn drop_text_conversions(program: Node, settings: &Settings) -> Node {
    let Ok(syntax) = language_syntax(&settings.from) else {
        return program;
    };
    let conversions = syntax.text_conversions;
    let Some(root) = conversions.first().and_then(|name| name.split('.').next()) else {
        return program;
    };
    if super::names::declared_names(&program).contains(root) {
        return program;
    }
    let is_conversion = |value: &Node| -> bool {
        value.is("Call")
            && value
                .str("callee")
                .is_some_and(|callee| conversions.contains(&callee))
            && value.node_list("arguments").len() == 1
    };
    let unwrap = |value: Node| -> Node {
        if is_conversion(&value) {
            return value.node_list("arguments").remove(0);
        }
        value
    };
    let joined_text = rewrite(program, |current| {
        if current.is("Print") {
            return match current.node("value").cloned() {
                Some(value) => current.with("value", unwrap(value)),
                None => current,
            };
        }
        if current.is("Interpolation") {
            let parts: Vec<Node> = current.node_list("parts").into_iter().map(unwrap).collect();
            return current.with("parts", parts);
        }
        current
    });
    // Delay grouping (a + b) + str(n) until the operands have inferred
    // types. The concatenation pass flattens only actual text additions.
    rewrite(joined_text, |value| {
        if is_conversion(&value) {
            Node::new("Interpolation").with("parts", value.node_list("arguments"))
        } else {
            value
        }
    })
}

fn assigned_names(tree: &Node, kind: &str) -> HashSet<String> {
    let mut assigned = HashSet::new();
    walk(tree, |current| {
        if current.is(kind) {
            assigned.extend(current.str("name").map(str::to_owned));
        }
    });
    assigned
}

fn compound_mutation(current: &Node) -> Option<&Node> {
    match current.kind.as_str() {
        "RecordFieldWrite" => current.node("object"),
        "ArrayAppend" => current.node("array"),
        "CollectionCall"
            if current
                .str("operation")
                .and_then(|op| crate::meta::collections::OPERATIONS.get(op))
                .is_some_and(|op| op.access.as_deref() == Some("write")) =>
        {
            current.nodes("arguments").first().copied()
        }
        _ => None,
    }
}

// Do not let writes in one function mark bindings in its siblings or main.
fn by_function(mut program: Node, mark: fn(Node) -> Node) -> Node {
    if !program.is("Program") || program.nodes("functions").is_empty() {
        return mark(program);
    }
    let functions: Vec<Node> = program
        .node_list("functions")
        .into_iter()
        .map(mark)
        .collect();
    program.remove("functions");
    mark(program).with("functions", functions)
}

pub(crate) fn infer_compound_mutability(program: Node) -> Node {
    by_function(program, mark_compound_mutability)
}

fn mark_compound_mutability(program: Node) -> Node {
    let mut changed = HashSet::new();
    walk(&program, |node| {
        if let Some(name) = compound_mutation(node)
            .filter(|receiver| receiver.is("Name"))
            .and_then(|receiver| receiver.str("name"))
        {
            changed.insert(name.to_owned());
        }
    });
    if changed.is_empty() {
        return program;
    }
    rewrite(program, |node| {
        if node.is("Declaration") && node.str("name").is_some_and(|name| changed.contains(name)) {
            return node.with("elementsAssigned", true);
        }
        node
    })
}

/// A variable is mutable exactly when the program assigns it again. Rust,
/// Swift and Nim also need mutable bindings for modified containers.
fn mutations(program: &Node) -> (HashSet<String>, HashSet<String>) {
    let mut assigned = assigned_names(program, "Assignment");
    let mut stored = assigned_names(program, "IndexAssignment");
    walk(program, |current| {
        if current.is("AssignmentExpression") {
            assigned.extend(current.str("name").map(str::to_owned));
        }
        if current.is("Update")
            && let Some(operand) = current.node("operand")
            && operand.is("Name")
        {
            assigned.insert(operand.str("name").unwrap_or_default().to_owned());
        }
        let changed = if current.is("SetInsert") {
            current.node("collection")
        } else {
            compound_mutation(current)
        };
        if let Some(collection) = changed
            && collection.is("Name")
        {
            stored.insert(collection.str("name").unwrap_or_default().to_owned());
        }
        if current.is("Call")
            && let Some((receiver, method)) =
                current.str("callee").unwrap_or_default().rsplit_once('.')
            && [
                "push", "pop", "shift", "unshift", "splice", "sort", "reverse", "append", "extend",
                "insert", "remove", "clear",
            ]
            .contains(&method)
        {
            stored.insert(receiver.to_owned());
        }
    });
    (assigned, stored)
}

pub fn infer_mutability(program: Node) -> Node {
    // Rattle preserves explicit binding permissions, including shadowed locals.
    if program.flag("nativeRattle") == Some(true) {
        return program;
    }
    by_function(program, mark_mutability)
}

fn mark_mutability(program: Node) -> Node {
    let (assigned, stored) = mutations(&program);
    let mut declared = HashSet::new();
    let mut repeated = HashSet::new();
    walk(&program, |item| {
        if item.is("Declaration")
            && let Some(name) = item.str("name")
            && !declared.insert(name.to_owned())
        {
            repeated.insert(name.to_owned());
        }
    });
    // Sibling blocks can reuse a spelling. Zig rejects var for a binding
    // whose only apparent writes belong to a different block.
    let reused = |item: &Node| {
        item.is("Declaration") && item.str("name").is_some_and(|name| repeated.contains(name))
    };
    rewrite(program, |mut current| {
        if current.is("Block") && current.nodes("statements").into_iter().any(reused) {
            let (local, elements) = mutations(&current);
            let mut statements = current.node_list("statements");
            for item in &mut statements {
                if reused(item) {
                    mark_binding(item, &local, &elements);
                }
            }
            current.set("statements", statements);
        }
        if current.is("Declaration") {
            mark_binding(&mut current, &assigned, &stored);
        }
        current
    })
}

fn mark_binding(current: &mut Node, assigned: &HashSet<String>, stored: &HashSet<String>) {
    let name = current.str("name").unwrap_or_default().to_owned();
    current.remove("elementsAssigned");
    if stored.contains(&name) {
        current.set("elementsAssigned", true);
    }
    current.set("mutable", assigned.contains(&name));
}

pub fn drop_source_details(program: Node) -> Node {
    rewrite(program, |mut current| {
        if current.is("Print") {
            current.remove("fromLibrary");
        }
        if current.is("Return") && current.flag("implicit") == Some(true) {
            current.remove("implicit");
        }
        current
    })
}

fn compound_meaning(operator: &str, from: Option<&Syntax>) -> Option<&'static str> {
    match operator {
        "+=" => Some("add"),
        "-=" => Some("subtract"),
        "*=" => Some("multiply"),
        "/=" => Some(from.map_or("divide", slash_operator)),
        "//=" => Some(from.map_or("divide", |syntax| {
            arithmetic_operator(syntax, "//", "divide")
        })),
        "%=" => Some(from.map_or("remainder", |syntax| {
            arithmetic_operator(syntax, "%", "remainder")
        })),
        _ => None,
    }
}

/// `x += v` means `x = x + v`; the meta language keeps only the plain form.
/// Operators without a meaning (the parser produces none) stay as written.
/// `/=` divides like the `/` of the source language.
pub fn expand_compound_assignment(program: Node, from: Option<&Syntax>) -> Node {
    // Native Rattle operators may resolve to distinct traits.
    if program.flag("nativeRattle") == Some(true) {
        return program;
    }
    rewrite(program, |current| {
        if !current.is("Assignment") {
            return current;
        }
        let meaning = current
            .str("operator")
            .and_then(|operator| compound_meaning(operator, from));
        let Some(operator) = meaning else {
            return current;
        };
        let name = current.str("name").unwrap_or_default().to_owned();
        let mut value = Node::new("Binary")
            .with("operator", operator)
            .with("left", Node::new("Name").with("name", name.clone()));
        if operator == "floorDivide" && current.str("operator") == Some("/=") {
            value.set("slashDivision", true);
        }
        value.set_opt("right", current.node("value").cloned());
        Node::new("Assignment")
            .with("name", name)
            .with("operator", "=")
            .with("value", value)
    })
}

fn flatten_parts(parts: &[Option<&Node>]) -> Vec<Node> {
    parts
        .iter()
        .flatten()
        .flat_map(|part| {
            if part.is("Interpolation") {
                part.node_list("parts")
            } else {
                vec![(*part).clone()]
            }
        })
        .collect()
}

/// PHP's "." operator, R's `paste0(...)` and Go's `fmt.Sprintf(...)` join
/// text: the same concept as an interpolation.
pub fn concatenation_operator(program: Node, settings: &Settings) -> Node {
    use super::text_building::constructed_text;
    let syntax = language_syntax(&settings.from).ok();
    let call = syntax.as_ref().and_then(|syntax| syntax.concatenate_call);
    let format = syntax.as_ref().and_then(|syntax| syntax.format_call);
    rewrite(program, |current| {
        if current.is("Call") && format.is_some() && current.str("callee") == format {
            let arguments = current.nodes("arguments");
            if let Some((first, values)) = arguments.split_first()
                && let Some(format) = text_value(first)
            {
                let values: Vec<Node> = values.iter().map(|value| (*value).clone()).collect();
                if let Some(parts) = read_percent_format(format, &values) {
                    return constructed_text(parts);
                }
            }
        }
        if current.is("Binary") && current.str("operator") == Some("concatenate") {
            let parts = [current.node("left"), current.node("right")];
            return constructed_text(parts.into_iter().flatten().cloned().collect());
        }
        if current.is("Call") && call.is_some() && current.str("callee") == call {
            return constructed_text(current.node_list("arguments"));
        }
        current
    })
}

/// Languages without an integer division operator call a library procedure:
/// JavaScript writes `Math.trunc(a / b)`, Perl `int(a / b)`, PHP
/// `intdiv(a, b)`, Julia `div(a, b)` and Groovy `a.intdiv(b)`. Each means
/// the meta operator "divide". The language description names its spelling.
fn integer_division(call: &Node, spelling: IntegerDivision, operator: &str) -> Option<Node> {
    let callee = call.str("callee").unwrap_or_default();
    let arguments = call.node_list("arguments");
    let divide = |left: Node, right: Node| binary(operator, left, right);
    match (spelling, arguments.as_slice()) {
        (IntegerDivision::Wrapper(wrapper), [first])
            if callee == wrapper
                && first.is("Binary")
                && matches!(
                    first.str("operator"),
                    Some("divide" | "floorDivide" | "realDivide")
                ) =>
        {
            Some(first.clone().with("operator", operator))
        }
        (IntegerDivision::Call(own), [first, second]) if callee == own => {
            Some(divide(first.clone(), second.clone()))
        }
        (IntegerDivision::Method(method), [first, second])
            if callee.strip_prefix('.') == Some(method) =>
        {
            Some(divide(first.clone(), second.clone()))
        }
        // a.intdiv(b) with a named receiver reads as the callee "a.intdiv".
        (IntegerDivision::Method(method), [first]) => {
            let receiver = callee.strip_suffix(method)?.strip_suffix('.')?;
            Some(divide(
                Node::new("Name").with("name", receiver),
                first.clone(),
            ))
        }
        _ => None,
    }
}

pub fn integer_division_calls(program: Node, settings: &Settings) -> Node {
    type DivisionSpelling = fn(&'static str) -> IntegerDivision;
    let forms: [(&str, DivisionSpelling); 3] = [
        ("wrapper", IntegerDivision::Wrapper),
        ("call", IntegerDivision::Call),
        ("method", IntegerDivision::Method),
    ];
    let language = Some(split_version(&settings.from).0);
    let spellings = [
        ("library-integer-division", "divide"),
        ("library-floor-division", "floorDivide"),
    ]
    .into_iter()
    .flat_map(|(library, operator)| {
        forms.into_iter().flat_map(move |(form, bind)| {
            library_spellings(library, form, language)
                .into_iter()
                .map(move |word| (bind(word), operator))
        })
    })
    .collect::<Vec<_>>();
    rewrite(program, |current| {
        if !current.is("Call") {
            return current;
        }
        spellings
            .iter()
            .find_map(|(spelling, operator)| integer_division(&current, *spelling, operator))
            .unwrap_or(current)
    })
}

/// The neutral name of the parameter that a copy named `name` is made from.
fn copy_name(name: &str) -> String {
    let mut words = vec!["initial".to_owned()];
    words.extend(name_words(name));
    words.join("-")
}

/// `let mut first = first;` at the start of a Rust, Kotlin or Swift function
/// only exists because parameters are immutable there, as does Scala's
/// `var first: Long = initialFirst`. Both are details of the source language
/// (see copyReassignedParameters), not part of the meaning: the parameter
/// takes the name of its copy.
pub fn drop_parameter_copies(program: Node) -> Node {
    drop_parameter_copies_for(program, false)
}

fn drop_parameter_copies_for(mut program: Node, elixir: bool) -> Node {
    let functions: Vec<Node> = program
        .node_list("functions")
        .into_iter()
        .map(|mut item| {
            let mut parameters = item.node_list("parameters");
            let mut body = item.node("body").cloned().unwrap_or_else(|| block(vec![]));
            let mut statements = body.node_list("statements");
            while let Some(index) = statements
                .first()
                .and_then(|statement| copied_parameter(statement, &parameters, elixir))
            {
                if elixir {
                    // An independent Elixir binding can still read its source.
                    let source = parameters[index].str("name");
                    let mut used = false;
                    for statement in statements.iter().skip(1) {
                        walk(statement, |node| used |= node.str("name") == source);
                    }
                    if used {
                        break;
                    }
                }
                let copy = statements.remove(0);
                parameters[index].set("name", copy.str("name").unwrap_or_default());
            }
            body.set("statements", statements);
            item.set("parameters", parameters);
            item.set("body", body);
            item
        })
        .collect();
    program.set("functions", functions);
    program
}

/// The index of the parameter that a declaration copies, if it is a copy.
fn copied_parameter(statement: &Node, parameters: &[Node], elixir: bool) -> Option<usize> {
    // Elixir declares a local with its first assignment.
    let binding = elixir
        && statement.is("Assignment")
        && !parameters
            .iter()
            .any(|p| p.str("name") == statement.str("name"));
    if !statement.is("Declaration") && !binding {
        return None;
    }
    let value = statement.node("value").filter(|value| value.is("Name"))?;
    let source = value.str("name")?;
    let local = statement.str("name").unwrap_or_default();
    parameters.iter().position(|parameter| {
        let name = parameter.str("name").unwrap_or_default();
        name == source && (name == local || copy_name(local) == neutral_name(name))
    })
}

static PERL_BUILTINS: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/perl-functions.json"))
        .expect("Perl built-in function names")
});

static PHP_BUILTINS: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/php-functions.json"))
        .expect("PHP built-in function names")
});

// Escape the whole suffix family so box and box_ stay distinct in Rust.
// Python uses range() for loops and str() for text conversions.
// Go uses range and predeclared slice operations when source locals
// have the same names.
fn escaped_binding(name: &str, language: &str, role: Role) -> bool {
    let stem = name.trim_end_matches('_');
    // A script's ordinary main must not shadow the target's generated entry point.
    if role == Role::Function
        && stem.eq_ignore_ascii_case("main")
        && language_syntax(language)
            .is_ok_and(|syntax| syntax.entry_point != super::languages::EntryPoint::TopLevel)
    {
        return true;
    }
    match language {
        "rust" | "javascript" | "typescript" => is_reserved(stem, language),
        "perl" => role == Role::Function && PERL_BUILTINS.contains(stem),
        "php" => {
            role == Role::Function && PHP_BUILTINS.contains(stem.to_ascii_lowercase().as_str())
        }
        "go" => matches!(
            stem.to_ascii_lowercase().as_str(),
            "range" | "len" | "make" | "cap" | "copy" | "append"
        ),
        "python" => stem.eq_ignore_ascii_case("range") || stem.eq_ignore_ascii_case("str"),
        "lua" => matches!(
            stem.to_ascii_lowercase().as_str(),
            "table" | "common_library" | "tostring"
        ),
        _ => false,
    }
}

fn folded_bindings(language: &str) -> bool {
    matches!(
        language,
        "vb" | "ada" | "pascal" | "fortran" | "nim" | "sql"
    )
}

/// Keep distinct names such as dog/Dog and mathematical symbols such as Δ.
pub fn neutral_names(program: Node, from: &str) -> Node {
    let language = split_version(from).0;
    // A native name can also occur in a separately parsed AnTT proposition.
    if language == "rattle" && program.flag("nativeRattle") == Some(true) {
        return program;
    }
    let neutral = |name: &str| {
        if language == "rattle" && name.starts_with('_') {
            return name.to_owned();
        }
        // Recursive SQLite columns use hyphens internally. Temporary
        // tables retain the underscores from the original encoding.
        if language == "sql" && name.starts_with("utid-") {
            return super::names::read_machine_symbol(&name.replace('-', "_"));
        }
        if folded_bindings(language)
            && name
                .get(..5)
                .is_some_and(|s| s.eq_ignore_ascii_case("utid_"))
        {
            return super::names::read_machine_symbol(&name.to_ascii_lowercase());
        }
        neutral_name(&restore_reserved(name, language))
    };
    if !super::languages::SCALAR_LANGUAGE_IDS.contains(&language)
        && !folded_bindings(language)
        && !matches!(
            language,
            "objc"
                | "bash"
                | "matlab"
                | "lean"
                | "rocq"
                | "gml"
                | "javascript"
                | "typescript"
                | "python"
                | "rust"
                | "go"
                | "c"
                | "cpp"
                | "java"
                | "kotlin"
                | "scala"
                | "groovy"
                | "dart"
                | "zig"
                | "d"
                | "swift"
                | "csharp"
                | "ruby"
                | "julia"
                | "lua"
                | "r"
                | "php"
                | "perl"
        )
    {
        return super::names::rename_declared_with_member_spelling(
            program,
            |identifier, _| neutral(identifier),
            true,
        );
    }
    let mut names = HashMap::new();
    let mut used = HashSet::new();
    let mut collisions = HashSet::new();
    for identifier in super::names::declared_names(&program) {
        let key = neutral(&identifier);
        // "new Array" is one callee, so preserve a local constructor's name.
        if identifier == "Array" && matches!(language, "javascript" | "typescript") {
            collisions.insert(key.clone());
        }
        if !used.insert(key.clone()) {
            collisions.insert(key.clone());
        }
        names.insert(identifier, key);
    }
    super::names::rename_declared_with_member_spelling(
        program,
        |identifier, role| {
            let key = &names[identifier];
            if (matches!(
                language,
                "objc"
                    | "bash"
                    | "matlab"
                    | "gml"
                    | "dart"
                    | "lua"
                    | "r"
                    | "zig"
                    | "elixir"
                    | "agda"
                    | "kova"
                    | "blood"
                    | "rattle"
            ) || from == "python@2")
                && identifier.starts_with("utid_")
            {
                return super::names::read_machine_symbol(identifier);
            }
            if matches!(language, "ruby" | "crystal")
                && let Some(local) = identifier.strip_prefix('_')
                && local
                    .trim_start_matches('_')
                    .chars()
                    .next()
                    .is_some_and(char::is_uppercase)
                && !names.contains_key(local)
                && (collisions.contains(key) || (!local.is_ascii() && local.chars().count() == 1))
            {
                return local.to_owned();
            }
            if collisions.contains(key)
                && escaped_binding(identifier, language, role)
                && !names.contains_key(identifier.trim_end_matches('_'))
                && let Some(binding) = identifier.strip_suffix('_')
            {
                return binding.to_owned();
            }
            if collisions.contains(key)
                || (!identifier.is_ascii() && identifier.chars().count() == 1)
            {
                identifier.to_owned()
            } else {
                key.clone()
            }
        },
        true,
    )
}

// ---------------------------------------------------------------------------
// Meaning layer (after type inference)
// ---------------------------------------------------------------------------

/// `"Total: " + total` is text concatenation, which the meta language keeps
/// as one interpolation independent of the target's operator.
pub fn concatenation_to_interpolation(program: Node) -> Node {
    normalize_concatenation(program, "")
}

fn normalize_concatenation(program: Node, language: &str) -> Node {
    let cpp = language == "cpp";
    let calls = if cpp {
        super::cpp_library::integer_calls(&program)
    } else {
        HashMap::new()
    };
    rewrite(program, |mut current| {
        if language == "bash" {
            current = super::dialects::bash_text_arguments(current);
        }
        // External meta bypasses the source reader's concatenation rule.
        if current.is("Binary")
            && current.str("operator") == Some("concatenate")
            && let (Some(left), Some(right)) = (current.node("left"), current.node("right"))
        {
            return super::text_building::constructed_text(vec![left.clone(), right.clone()])
                .with("type", "text");
        }
        if cpp && current.is("Call") {
            return super::cpp_library::decimal_text(current, &calls);
        }
        if !current.is("Binary") || current.str("operator") != Some("add") {
            return current;
        }
        let sides = current.node("left").zip(current.node("right"));
        if cpp
            && sides
                .is_some_and(|(left, right)| super::cpp_library::is_character_concat(left, right))
        {
            // The native overload adds a character, not its decimal code.
            current.kind = "CppCharacterConcat".into();
            return current.with("type", "text");
        }
        let sides = if cpp {
            sides.and_then(|(left, right)| {
                super::cpp_library::string_part(left).zip(super::cpp_library::string_part(right))
            })
        } else {
            sides.filter(|_| current.str("type") == Some("text"))
        };
        let Some((left, right)) = sides else {
            return current;
        };
        let value = parts_to_value(flatten_parts(&[Some(left), Some(right)]));
        // `"" + year` is the text of `year`: the name keeps its own type.
        if value.is("Text") || value.is("Interpolation") {
            value.with("type", "text")
        } else {
            Node::new("Interpolation")
                .with("parts", vec![value])
                .with("type", "text")
        }
    })
}

// ---------------------------------------------------------------------------
// Context layer: adapt comments to the target language.
// ---------------------------------------------------------------------------

fn is_word_character(character: char) -> bool {
    character.is_ascii_alphanumeric() || character == '_'
}

/// Replace every occurrence of `pattern` whose surroundings pass `before`
/// (the character in front, if any) and `after` (the character behind).
fn replace_bounded(
    value: &str,
    pattern: &str,
    replacement: &str,
    before: impl Fn(Option<char>) -> bool,
    after: impl Fn(Option<char>) -> bool,
) -> String {
    let mut result = String::new();
    let mut rest = value;
    let mut previous = None;
    while let Some(index) = rest.find(pattern) {
        let in_front =
            rest[..index]
                .chars()
                .next_back()
                .or(if index == 0 { previous } else { None });
        let behind = rest[index + pattern.len()..].chars().next();
        if before(in_front) && after(behind) {
            result.push_str(&rest[..index]);
            result.push_str(replacement);
            previous = pattern.chars().next_back();
            rest = &rest[index + pattern.len()..];
        } else {
            let skip = index + rest[index..].chars().next().map_or(1, char::len_utf8);
            result.push_str(&rest[..skip]);
            previous = rest[..skip].chars().next_back();
            rest = &rest[skip..];
        }
    }
    result.push_str(rest);
    result
}

// Match self-references in program titles, without rewriting unrelated
// language names or mistaking C++ and C# for C.
fn adapt_language_label(comment: &str, source: &str, target: &str) -> String {
    static SUFFIX: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"^[\p{L}\p{M}\p{N}_#+-]").unwrap());
    let mut output = String::new();
    let mut start = 0;
    for (index, _) in comment.match_indices(source) {
        let before = &comment[..index];
        let prefix = before.trim_end_matches([' ', '\t']);
        let end = index + source.len();
        if prefix.len() < before.len()
            && ["in", "In", "language:", "Language:"].iter().any(|word| {
                prefix
                    .strip_suffix(*word)
                    .is_some_and(|left| !left.chars().next_back().is_some_and(is_word_character))
            })
            && !SUFFIX.is_match(&comment[end..])
        {
            output.push_str(&comment[start..index]);
            output.push_str(target);
            start = end;
        }
    }
    output.push_str(&comment[start..]);
    output
}

fn comment_label(id: &str) -> Option<&'static str> {
    if let Ok(language) = crate::natural::natural_language(id) {
        return Some(&language.label);
    }
    language_syntax(id).ok().map(|syntax| syntax.label)
}

// Natural language targets skip formal syntax adaptation. The original
// source id still matters for comments in either direction.
pub(crate) fn adapt_natural_comments(
    program: Node,
    from: Option<&str>,
    to: &str,
    settings: &Settings,
) -> Node {
    if settings.mode == Mode::SameEffect && crate::natural::is_natural_language(to) {
        return adapt_comments(program, settings);
    }
    if settings.mode != Mode::ContextDependent || from == Some(to) {
        return program;
    }
    let (Some(source), Some(target)) = (from.and_then(comment_label), comment_label(to)) else {
        return program;
    };
    map_comments(program, |text| adapt_language_label(text, source, target))
}

/// Rename the source language and its terms in a comment: "in C" becomes
/// "in C#", "function call" becomes "method call".
pub fn adapt_comment_text(comment: &str, source: &Syntax, target: &Syntax) -> String {
    let not_word = |character: Option<char>| !character.is_some_and(is_word_character);
    let mut result = adapt_language_label(comment, source.label, target.label);
    let pairs = [
        (source.terms.call, target.terms.call),
        (source.terms.routine, target.terms.routine),
    ];
    for (source_word, target_word) in pairs {
        if source_word != target_word {
            result = replace_bounded(&result, source_word, target_word, not_word, not_word);
        }
    }
    result
}

/// Change the text of every comment of a program: comment statements, the
/// comments before the program and its main function, and the comments of
/// each function.
pub fn map_comments(program: Node, mut change: impl FnMut(&str) -> String) -> Node {
    let mut adapted = rewrite(program, |current| {
        if !current.is("Comment") {
            return current;
        }
        let changed = change(current.str("text").unwrap_or_default());
        current.with("text", changed)
    });
    for key in ["comments", "mainComments"] {
        let texts: Vec<String> = adapted.texts(key).iter().map(|text| change(text)).collect();
        adapted.set(key, texts);
    }
    let functions: Vec<Node> = adapted
        .node_list("functions")
        .into_iter()
        .map(|item| {
            let comments: Vec<String> = item
                .texts("comments")
                .iter()
                .map(|text| change(text))
                .collect();
            item.with("comments", comments)
        })
        .collect();
    adapted.set("functions", functions);
    adapted
}

pub fn adapt_comments(program: Node, settings: &Settings) -> Node {
    if settings.mode == Mode::SameEffect {
        let mut stripped = rewrite_opt(program, |current| {
            (!current.is("Comment")).then_some(current)
        })
        .unwrap_or_else(|| Node::new("Program"));
        stripped.set("comments", Vec::<String>::new());
        stripped.set("mainComments", Vec::<String>::new());
        let functions: Vec<Node> = stripped
            .node_list("functions")
            .into_iter()
            .map(|item| item.with("comments", Vec::<String>::new()))
            .collect();
        stripped.set("functions", functions);
        return stripped;
    }
    if settings.mode == Mode::Literal || settings.from == settings.to {
        return program;
    }
    let (Ok(source), Ok(target)) = (
        language_syntax(&settings.from),
        language_syntax(&settings.to),
    ) else {
        return program;
    };
    map_comments(program, |value| adapt_comment_text(value, &source, &target))
}

/// Rust, Kotlin and Swift parameters cannot be reassigned. When a function
/// assigns a parameter, the target works on a mutable local copy instead.
///
/// Scala cannot declare a local with the name of a parameter, so there the
/// parameter itself is renamed: `def f(initialFirst: Long)` with
/// `var first: Long = initialFirst`.
pub fn copy_reassigned_parameters(mut program: Node, settings: &Settings) -> Node {
    let Ok(syntax) = language_syntax(&settings.to) else {
        return program;
    };
    // Native Rattle parameters already have explicit ownership and mutability.
    if syntax.id == "rattle" && program.node("rattle").is_some() {
        return program;
    }
    program = argument_passing::borrow(program, syntax.id);
    let immutable = syntax.immutable_parameters;
    let scalar = matches!(syntax.id, "blood" | "elixir" | "kova" | "rattle");
    if immutable == ImmutableParameters::No && !scalar {
        return program;
    }
    let fresh = scalar.then(|| argument_passing::fresh_array_arguments(&program));
    let occupied = scalar.then(|| super::names::declared_names(&program));
    let renamed = immutable == ImmutableParameters::Renamed;
    let functions: Vec<Node> = program
        .node_list("functions")
        .into_iter()
        .map(|mut item| {
            let body = item.node("body").cloned().unwrap_or_else(|| block(vec![]));
            let (mut assigned, stored) = mutations(&body);
            let mut owned = HashSet::new();
            if immutable == ImmutableParameters::No {
                assigned.clear();
            }
            if let (Some(fresh), Some(occupied)) = (&fresh, &occupied) {
                let indices = fresh.get(item.str("name").unwrap_or_default());
                for (index, p) in item.nodes("parameters").into_iter().enumerate() {
                    let name = p.str("name").unwrap_or_default();
                    if stored.contains(name)
                        && matches!(p.str("type"), Some("array" | "array<real>"))
                    {
                        if p.str("passing").is_none()
                            && !occupied.contains(&copy_name(name))
                            && indices.is_some_and(|set| set.contains(&index))
                        {
                            assigned.insert(name.to_owned());
                            owned.insert(name.to_owned());
                        } else {
                            // Keep the original parameter visible to the capability check.
                            assigned.remove(name);
                        }
                    }
                }
            }
            // Indexed array writes in Ada and Lean need a writable local.
            // Map writes change the collection behind an immutable handle.
            if matches!(syntax.id, "lean" | "ada") {
                for parameter in item.nodes("parameters") {
                    let name = parameter.str("name").unwrap_or_default();
                    if stored.contains(name)
                        && parameter.str("passing") != Some("mutable-reference")
                        && matches!(
                            parameter.str("type"),
                            Some("array" | "array<integer>" | "array<real>" | "array<text>")
                        )
                    {
                        assigned.insert(name.to_owned());
                    }
                }
            } else if matches!(syntax.id, "rust" | "swift" | "nim") {
                assigned.extend(stored.into_iter().filter(|name| {
                    !item.nodes("parameters").iter().any(|p| {
                        p.str("name") == Some(name.as_str())
                            && p.str("passing") == Some("mutable-reference")
                    })
                }));
            }
            let source = |name: &str| {
                if owned.contains(name) || (renamed && assigned.contains(name)) {
                    copy_name(name)
                } else {
                    name.to_owned()
                }
            };
            let mut statements: Vec<Node> = item
                .nodes("parameters")
                .into_iter()
                .filter(|parameter| {
                    parameter
                        .str("name")
                        .is_some_and(|name| assigned.contains(name))
                })
                .map(|parameter| {
                    let name = parameter.str("name").unwrap_or_default();
                    let kind = parameter.str("type");
                    Node::new("Declaration")
                        .with("name", name)
                        .with_opt("type", kind)
                        .with(
                            "value",
                            Node::new("Name")
                                .with("name", source(name))
                                .with_opt("type", kind),
                        )
                        .with("mutable", true)
                })
                .collect();
            if statements.is_empty() {
                return item;
            }
            let parameters: Vec<Node> = item
                .node_list("parameters")
                .into_iter()
                .map(|mut parameter| {
                    let name = source(parameter.str("name").unwrap_or_default());
                    parameter.set("name", name);
                    parameter
                })
                .collect();
            statements.extend(body.node_list("statements"));
            item.set("parameters", parameters);
            item.set("body", block(statements));
            item
        })
        .collect();
    program.set("functions", functions);
    program
}

// A target can merge two otherwise reversible spellings, such as dogCount
// and dogcount. Compare names after applying the target's reserved words.
fn spell_unique_bindings(
    program: Node,
    syntax: &Syntax,
    spell: impl Fn(&str, Role) -> String,
) -> Node {
    let folded = folded_bindings(syntax.id);
    // Nim ignores underscores. Fixed-width scalar codes keep adjacent
    // digits unambiguous even when a compiler drops the separators.
    let nim = syntax.id == "nim";
    let fold = |name: &str| {
        let lower = if folded {
            name.to_lowercase()
        } else {
            name.to_owned()
        };
        if nim { lower.replace('_', "") } else { lower }
    };
    let (prefix, width) = if nim { ("utid", 6) } else { ("utid_", 1) };
    let functions: HashSet<_> = program
        .nodes("functions")
        .iter()
        .filter_map(|item| item.str("name").map(str::to_owned))
        .collect();
    let mut names = HashMap::new();
    let mut used = HashSet::new();
    let mut collisions = HashSet::new();
    for id in super::names::declared_names(&program) {
        let role = if functions.contains(&id) {
            Role::Function
        } else {
            Role::Variable
        };
        let name = spell(&id, role);
        let key = fold(&name);
        if !used.insert(key.clone()) {
            collisions.insert(key);
        }
        names.insert(id, name);
    }
    rename_declared(program, |id, _| {
        let name = &names[id];
        let key = fold(name);
        if key.starts_with(prefix)
            || collisions.contains(&key)
            || (folded && !id.is_ascii() && id.chars().count() == 1)
            || (folded && id.is_ascii() && neutral_name(&restore_reserved(name, syntax.id)) != id)
        {
            super::names::encoded_symbol(id, width)
        } else {
            name.clone()
        }
    })
}

/// Spell every declared name in the target's naming convention.
pub fn spell_names(program: Node, settings: &Settings) -> Node {
    let Ok(mut syntax) = language_syntax(&settings.to) else {
        return program;
    };
    // SQL uses internal state column names that its reader matches literally.
    if syntax.id != "sql" {
        if let Some(convention) = settings.function_naming {
            syntax.naming.function = convention;
        }
        if let Some(convention) = settings.variable_naming {
            syntax.naming.variable = convention;
        }
    }
    let program = super::function_scope::adapt(program, settings);
    if folded_bindings(syntax.id) {
        return spell_unique_bindings(program, &syntax, |id, role| {
            let spelled = spell_name(id, syntax.naming_convention(role));
            avoid_reserved(ascii_name(spelled, syntax.id, false), syntax.id)
        });
    }
    let native_rattle = syntax.id == "rattle" && program.node("rattle").is_some();
    let wildcard = syntax.id == "rattle" && split_version(&settings.from).0 == "rattle";
    let spell = |identifier: &str, role| {
        // Preserve native spellings shared with separately parsed contracts.
        if (wildcard && identifier == "_") || (native_rattle && !identifier.contains('-')) {
            return identifier.to_owned();
        }
        // Transliterating a mathematical letter could merge Δ with D or δ with d.
        if matches!(syntax.id, "c" | "cpp" | "perl")
            && !identifier.is_ascii()
            && identifier.chars().count() == 1
        {
            return identifier.to_owned();
        }
        let spelled = spell_name(identifier, syntax.naming_convention(role));
        if settings.target == "javascript@es5" && matches!(spelled.as_str(), "require" | "utCommon")
        {
            return format!("{spelled}_");
        }
        // Agda uses underscores for argument slots. Encode the main family
        // and escape the encoding marker itself to prevent collisions.
        if (syntax.id == "agda" && spelled.starts_with("utid_"))
            || (role == Role::Function
                && ((syntax.machine && spelled.eq_ignore_ascii_case("main"))
                    || (syntax.id == "agda"
                        && spelled.trim_end_matches('_').eq_ignore_ascii_case("main"))))
        {
            return super::names::encoded_symbol(identifier, 1);
        }
        let name = if syntax.machine
            || matches!(syntax.id, "elixir" | "kova" | "blood")
            || ((matches!(
                syntax.id,
                "objc" | "bash" | "matlab" | "gml" | "dart" | "lua" | "r" | "rattle" | "zig"
            ) || settings.target == "python@2")
                && (!spelled.is_ascii() || spelled.starts_with("utid_")))
        {
            super::names::machine_symbol(identifier, spelled)
        } else {
            ascii_name(spelled, syntax.id, false)
        };
        // Initial capitals denote constants in Ruby and Crystal and aliases in Elixir.
        if matches!(syntax.id, "ruby" | "crystal" | "elixir")
            && name
                .trim_start_matches('_')
                .chars()
                .next()
                .is_some_and(char::is_uppercase)
        {
            return format!("_{name}");
        }
        if escaped_binding(&name, syntax.id, role) {
            return format!("{name}_");
        }
        avoid_reserved(name, syntax.id)
    };
    if settings.function_naming.is_some() || settings.variable_naming.is_some() {
        spell_unique_bindings(program, &syntax, spell)
    } else {
        rename_declared(program, spell)
    }
}
