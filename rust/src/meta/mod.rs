//! The meta language shared by every formal and natural language: the
//! language-independent tree ([`tree`]), its type inference ([`types`]) and
//! truth rules ([`truth`]), its standard library ([`library`]), Links
//! Notation reading ([`links`]), and the
//! rule and error types that every stage uses.

pub(crate) mod ada_zig_selections;
pub(crate) mod agda_equations;
pub(crate) mod agda_reader;
pub(crate) mod agda_selection;
pub(crate) mod assembly_selection;
pub(crate) mod bound_operations;
pub(crate) mod c_selection;
pub(crate) mod callables;
pub(crate) mod collections;
pub(crate) mod counted_line_output;
pub(crate) mod counting_loops;
pub(crate) mod definitions;
pub(crate) mod evaluation_order;
pub mod for_each;
pub mod imprecision;
pub(crate) mod indexed_selection;
pub(crate) mod integer_arithmetic;
pub(crate) mod io;
pub(crate) mod java_selection;
pub(crate) mod language_id;
pub mod library;
pub(crate) mod library_members;
pub mod links;
pub(crate) mod loop_control;
pub(crate) mod managed_selection;
pub(crate) mod map_selections;
pub(crate) mod named_actions;
pub(crate) mod names;
pub mod notation;
pub(crate) mod nullable_selection;
pub mod ontology;
pub(crate) mod queries;
pub(crate) mod question_keys;
pub(crate) mod questions;
pub(crate) mod range_selection;
pub(crate) mod real_reductions;
pub(crate) mod regex_pattern;
mod relative_layout;
pub(crate) mod rocq_selection;
pub(crate) mod runtime_operations;
pub(crate) mod scalar_imports;
pub(crate) mod scalar_keywords;
pub(crate) mod scalar_selections;
pub mod source_layout;
pub(crate) mod sql_values;
pub(crate) mod sqlite_actions;
mod sqlite_array_calls;
mod sqlite_array_inputs;
mod sqlite_array_updates;
mod sqlite_boolean_calls;
mod sqlite_continuations;
pub(crate) mod sqlite_draw_loop;
mod sqlite_eager;
pub(crate) mod sqlite_files;
mod sqlite_fixed;
pub(crate) mod sqlite_flow;
mod sqlite_guarded_results;
mod sqlite_helper;
pub(crate) mod sqlite_indexed_array;
pub(crate) mod sqlite_list;
mod sqlite_literal_calls;
pub(crate) mod sqlite_lookup;
mod sqlite_radix;
mod sqlite_range_helper;
pub(crate) mod sqlite_recurrence;
pub(crate) mod sqlite_recursions;
pub(crate) mod sqlite_regex;
mod sqlite_scalar_lookup;
mod sqlite_specialize;
pub(crate) mod sqlite_stream;
mod sqlite_text_inputs;
mod sqlite_text_tables;
pub(crate) mod sqlite_vector;
mod sqlite_word_inputs;
pub(crate) mod text_repetition;
pub mod tree;
pub mod truth;
pub mod types;
pub(crate) mod vb_pascal_selections;
pub(crate) mod wasm_selection;

use std::fmt;
use std::sync::Arc;

pub use crate::Mode;
pub use tree::*;

/// A failure to read, lower or write a program. Syntax errors name the
/// source line.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GrammarError {
    pub message: String,
    pub line: Option<usize>,
}

impl GrammarError {
    pub fn new(message: impl Into<String>) -> Self {
        GrammarError {
            message: message.into(),
            line: None,
        }
    }

    /// A syntax error at a source line.
    pub fn syntax(message: impl Into<String>, line: usize) -> Self {
        GrammarError {
            message: message.into(),
            line: Some(line),
        }
    }
}

impl fmt::Display for GrammarError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self.line {
            Some(line) => write!(formatter, "{} (line {line})", self.message),
            None => formatter.write_str(&self.message),
        }
    }
}

impl std::error::Error for GrammarError {}

/// What a rule knows about the translation it takes part in.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Settings {
    pub from: String,
    pub to: String,
    /// The target with its version (`python@2`), for the rules that depend
    /// on it.
    pub target: String,
    pub function_naming: Option<names::Convention>,
    pub variable_naming: Option<names::Convention>,
    pub mode: Mode,
}

/// The tree-to-tree function of a rule.
pub type RuleFn = Arc<dyn Fn(Node, &Settings) -> Node + Send + Sync>;

/// A named tree-to-tree step.
#[derive(Clone)]
pub struct Rule {
    pub name: String,
    pub apply: RuleFn,
}

impl fmt::Debug for Rule {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Rule")
            .field("name", &self.name)
            .finish()
    }
}

/// A hook that receives the name of each finished stage ("parsed",
/// "understood", "typed", "transformed", "adapted") and its tree.
pub type Trace = Arc<dyn Fn(&str, &Node) + Send + Sync>;

/// Apply rules in order.
pub fn apply_rules(tree: Node, rules: &[Rule], settings: &Settings) -> Node {
    rules
        .iter()
        .fold(tree, |current, rule| (rule.apply)(current, settings))
}
