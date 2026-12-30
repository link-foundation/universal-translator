//! Whether a translation does what its source does, as far as the meta
//! language can tell: both texts are read into meta programs, and the two
//! must be the same when the parts without an effect on a run are left out.
//! Those parts are comments, imports, blank lines, declared types and
//! whether a variable may change. Two programs with the same meta program
//! run the same statements on the same values in the same order, so this is
//! a proof of the same effect for the narrow set of programs the meta
//! language reads; anything the meta language does not model (overflow,
//! float formatting, library behaviour) stays outside it.
//!
//! The same check as js/src/translation/equivalence.js.

use crate::GrammarError;
use crate::formal::versions::split_version;
use crate::meta::integer_arithmetic::{
    normalize_machine_integer_zero, normalize_source_integer_zero,
};
use crate::meta::loop_control::{lower_conditional_restarts, uses_conditional_restart};
use crate::meta::notation::format_meta;
use crate::meta::tree::{Node, Value, is_literal_empty_array};
use crate::translator::{Options, Translator};

/// Fields that do not change what a program does.
const WITHOUT_EFFECT: [&str; 10] = [
    "blankAfter",
    "comments",
    "imports",
    "mainComments",
    "mutable",
    "returnType",
    // Rust casts have already consumed the character type. Keep the scalar value.
    "rustCharacter",
    "sourceMember",
    "type",
    "unresolvedMember",
];

/// Statements that do not change what a program does.
const LAYOUT: [&str; 2] = ["Blank", "Comment"];

const MAX_DIFFERENCES: usize = 5;

fn is_layout(value: &Value) -> bool {
    matches!(value, Value::Node(node) if LAYOUT.contains(&node.kind.as_str()))
}

fn value_effect(value: &Value) -> Value {
    match value {
        Value::List(items) => Value::List(
            items
                .iter()
                .filter(|item| !is_layout(item))
                .map(value_effect)
                .collect(),
        ),
        Value::Node(node) => Value::Node(effect_of(node)),
        other => other.clone(),
    }
}

// Machine branches encode literal Boolean guards as a test against zero.
fn boolean_guard(node: &Node) -> Option<Node> {
    let operator = node.str("operator")?;
    let left = node.node("left")?;
    if node.is("Binary")
        && matches!(operator, "equal" | "notEqual")
        && (left.is_number(0.0) || left.is_number(1.0))
        && node.node("right")?.is_number(0.0)
    {
        let value = left.is_number(0.0) == (operator == "equal");
        return Some(crate::source_origins::inherit(
            Node::new("Boolean").with("value", value),
            node,
        ));
    }
    None
}

// A branch ladder can read back a || b || c as a || (b || c).
// Keep operand order and each short-circuit boundary between unlike operators.
fn logical_effect(root: &Node) -> Option<Node> {
    let operator = root.str("operator")?;
    if !matches!(operator, "and" | "or") {
        return None;
    }
    let mut stack = vec![root];
    let mut chain = None;
    while let Some(next) = stack.pop() {
        if next.is("Binary") && next.str("operator") == Some(operator) {
            stack.push(next.node("right")?);
            stack.push(next.node("left")?);
        } else {
            let operand = effect_of(next);
            chain = Some(match chain {
                Some(left) => crate::meta::tree::binary(operator, left, operand),
                None => operand,
            });
        }
    }
    chain.map(|value| crate::source_origins::inherit(value, root))
}

/// The meta program without the parts that have no effect.
pub fn effect_of(node: &Node) -> Node {
    if node.is("Binary")
        && let Some(chain) = logical_effect(node)
    {
        return chain;
    }
    if node.is("NewArray")
        && let (Some(length), Some(fill)) = (node.node("length"), node.node("fill"))
        && is_literal_empty_array(length, fill)
    {
        return crate::source_origins::inherit(
            Node::new("ArrayLiteral").with("elements", Vec::<Node>::new()),
            node,
        );
    }
    Node {
        kind: node.kind.clone(),
        origin: node.origin.clone(),
        syntax: node.syntax.clone(),
        fields: node
            .fields
            .iter()
            .filter(|(field, _)| !WITHOUT_EFFECT.contains(&field.as_str()))
            .map(|(field, value)| {
                if field == "condition"
                    && (node.is("While") || node.is("If"))
                    && let Value::Node(condition) = value
                    && let Some(literal) = boolean_guard(condition)
                {
                    return (field.clone(), Value::Node(literal));
                }
                (field.clone(), value_effect(value))
            })
            .collect(),
    }
}

/// A line where the two meta programs differ, 1-based and without its
/// indentation.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Difference {
    pub line: usize,
    pub source: String,
    pub target: String,
}

/// The outcome of a check.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Equivalence {
    pub equivalent: bool,
    /// The translation that was checked.
    pub translation: String,
    /// The lines of the meta program of the source.
    pub meta_lines: usize,
    /// At most five of the lines where the two differ.
    pub differences: Vec<Difference>,
}

fn lines_of(program: &Node) -> Vec<String> {
    format_meta(&effect_of(program))
        .trim_end()
        .split('\n')
        .map(str::to_owned)
        .collect()
}

fn differences_of(source: &[String], target: &[String]) -> Vec<Difference> {
    let line = |lines: &[String], index: usize| {
        lines
            .get(index)
            .map(|line| line.trim().to_owned())
            .unwrap_or_default()
    };
    (0..source.len().max(target.len()))
        .filter(|&index| source.get(index) != target.get(index))
        .take(MAX_DIFFERENCES)
        .map(|index| Difference {
            line: index + 1,
            source: line(source, index),
            target: line(target, index),
        })
        .collect()
}

/// Compares a source with a translation of it, written by the translator
/// when none is given (a hand-written one is checked the same way).
pub fn check_equivalence(
    translator: &Translator,
    (source, from): (&str, &str),
    (translation, to): (Option<&str>, &str),
    options: Options,
) -> Result<Equivalence, GrammarError> {
    let (translation, program) = match translation {
        Some(text) => (text.to_owned(), translator.to_meta(source, from)?),
        None if matches!(from, "wat" | "jvm") && from != to => {
            let program = translator.to_meta(source, from)?;
            (
                translator.write_typed(&program, from, to, options)?,
                program,
            )
        }
        None => (
            translator.translate_with(source, from, to, options)?,
            translator.to_meta(source, from)?,
        ),
    };
    let program =
        normalize_source_integer_zero(program, split_version(from).0, split_version(to).0);
    let program = crate::formal::record_scalars::lower(program, to);
    let program = crate::meta::named_actions::lower(program, split_version(to).0);
    let program = crate::formal::cpp_library::lower_cpp_program(program, split_version(to).0);
    let program = crate::formal::c_entry::lower(program, split_version(to).0, false);
    let program = crate::formal::function_scope::lower_branch_locals(
        program,
        split_version(from).0,
        split_version(to).0,
    );
    let program = if matches!(split_version(to).0, "sql" | "bash")
        && let Some(plan) = crate::meta::real_reductions::plan(&program)
    {
        crate::meta::real_reductions::lift(plan)
    } else if split_version(to).0 == "sql"
        && let Some(plan) = crate::meta::sqlite_lookup::plan(&program)
    {
        crate::meta::sqlite_lookup::lift(&plan)
    } else if split_version(to).0 == "sql" {
        crate::meta::sqlite_recurrence::normalize(crate::meta::sql_values::lower_output(
            crate::formal::c_array_growth::bounded_growth(program, false),
        ))
    } else {
        program
    };
    check_read_back(translator, program, translation, from, to)
}

/// Check a WebAssembly module or a JVM class against its text translation.
pub fn check_binary_equivalence(
    translator: &Translator,
    (source, from): (&[u8], &str),
    (translation, to): (Option<&str>, &str),
    options: Options,
) -> Result<Equivalence, GrammarError> {
    let (program, syntax) = match from {
        "wasm" => (translator.to_meta_wasm(source)?, "wat"),
        "jvm-class" => (translator.to_meta_jvm_class(source)?, "jvm"),
        _ => {
            return Err(GrammarError::new(format!(
                "Unsupported binary input {from}"
            )));
        }
    };
    let program = normalize_machine_integer_zero(program, split_version(to).0);
    let translation = match translation {
        Some(text) => text.to_owned(),
        None => translator.write_typed(&program, syntax, to, options)?,
    };
    check_read_back(translator, program, translation, from, to)
}

fn check_read_back(
    translator: &Translator,
    program: Node,
    translation: String,
    from: &str,
    to: &str,
) -> Result<Equivalence, GrammarError> {
    let target = translator.to_meta(&translation, to)?;
    let program = crate::formal::function_scope::lexical_read_back(program, to);
    let target_id = split_version(to).0;
    let program = if !program.nodes("functions").is_empty()
        && (matches!(target_id, "perl" | "bash")
            || crate::formal::languages::MACHINE_TARGETS
                .iter()
                .any(|syntax| syntax.id == target_id))
    {
        crate::meta::truth::raise_integer_predicates(program)
    } else {
        program
    };
    let (program, target) = if uses_conditional_restart(split_version(from).0)
        || uses_conditional_restart(split_version(to).0)
    {
        (
            lower_conditional_restarts(program),
            lower_conditional_restarts(target),
        )
    } else {
        (program, target)
    };
    let source_lines = lines_of(&program);
    let target_lines = lines_of(&target);
    let differences = differences_of(&source_lines, &target_lines);
    Ok(Equivalence {
        equivalent: differences.is_empty(),
        translation,
        meta_lines: source_lines.len(),
        differences,
    })
}
