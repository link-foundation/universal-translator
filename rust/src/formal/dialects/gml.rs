//! GameMaker Language: a script with JavaScript's statements and
//! functions, whose output is `show_debug_message` and whose template
//! strings are `$"text {value}"`. Arrays are spelled in array_spellings.rs.

use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Format, Result, field};
use crate::meta::{GrammarError, Node};

pub(crate) struct GameMaker;

impl ParserDialect for GameMaker {}

impl EmitterDialect for GameMaker {
    fn quote(&self, e: &Emitter, value: &str) -> String {
        if !value.contains('\0') {
            return e.base_quote(value);
        }
        let parts = value
            .split('\0')
            .map(|part| e.base_quote(part))
            .collect::<Vec<_>>();
        format!("({})", parts.join(" + chr(0) + "))
    }

    /// `show_debug_message` ends every line it writes.
    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        if statement.flag("newline") != Some(true) {
            return Err(GrammarError::new(format!(
                "{} writes whole lines only (show_debug_message)",
                e.syntax.label
            )));
        }
        let value = e.expression(field(statement, "value")?)?;
        Ok(format!("show_debug_message({value});"))
    }

    /// Join text with literal braces or NUL explicitly.
    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        let needs_concatenation = parts.iter().any(|part| {
            part.is("Text")
                && part
                    .str("value")
                    .is_some_and(|value| value.contains(['{', '}', '\0']))
        });
        if needs_concatenation {
            return e.concatenation(parts);
        }
        Ok(format!("${}", e.render(parts, "{", "}", Format::None)?))
    }
}
