//! Recognize bounded loops that flush numbered lines on a periodic restart.
use super::Node;

pub(crate) fn is_name(value: Option<&Node>, name: &str) -> bool {
    value.is_some_and(|node| node.is("Name") && node.str("name") == Some(name))
}

pub(crate) fn line_text(value: &Node) -> Option<&str> {
    let literal = value.is("Text").then(|| value.str("value")).flatten()?;
    is_line_text(literal).then_some(literal)
}

fn is_line_text(literal: &str) -> bool {
    !literal.is_empty() && !literal.contains(['\0', '\r', '\n'])
}

pub(crate) fn bound(value: Option<&Node>) -> Option<f64> {
    let node = value.filter(|node| node.is("Number"))?;
    node.number("value")
        .filter(|value| value.fract() == 0.0 && (0.0..=9007199254740991.0).contains(value))
}

pub(crate) fn is_print(statement: &Node, newline: bool) -> bool {
    statement.is("Print") && statement.flag("newline") == Some(newline)
}

pub(crate) fn is_continue(statement: &Node) -> bool {
    statement.is("LoopControl") && statement.str("action") == Some("continue")
}

pub(crate) fn restart_branch(owner: &Node) -> Option<(&Node, &Node)> {
    if !owner.is("CountingLoop") || owner.node("step").is_some() {
        return None;
    }
    let statements = owner.node("body")?.nodes("statements");
    let [branch, write] = statements.as_slice() else {
        return None;
    };
    (branch.is("If") && branch.node("otherwise").is_none()).then_some((branch, write))
}

fn line_period(condition: &Node, variable: &str) -> Option<f64> {
    let remainder = condition.node("left")?;
    let zero = condition.node("right")?;
    if condition.is("Binary")
        && condition.str("operator") == Some("equal")
        && zero.is_number(0.0)
        && remainder.is("Binary")
        && remainder.str("operator") == Some("remainder")
        && is_name(remainder.node("left"), variable)
    {
        return bound(remainder.node("right")).filter(|period| *period > 0.0);
    }
    None
}

#[derive(Clone, Copy)]
pub(crate) struct LineLayout {
    pub(crate) start: u64,
    pub(crate) end: u64,
    pub(crate) period: u64,
}

/// Delay output only if the range bounds the buffer and ends at a flush.
pub(crate) fn periodic_line_layout(
    owner: &Node,
    branch: &Node,
    separator: &Node,
) -> Option<LineLayout> {
    let period = line_period(branch.node("condition")?, owner.str("variable")?)? as u64;
    let separator = separator
        .is("Text")
        .then(|| separator.str("value"))
        .flatten()?;
    let start = bound(owner.node("start"))? as u64;
    let end = bound(owner.node("end"))? as u64;
    let layout = LineLayout { start, end, period };
    layout.is_complete(separator).then_some(layout)
}

impl LineLayout {
    pub(crate) fn is_complete(self, separator: &str) -> bool {
        let count = self.end.saturating_sub(self.start);
        let last = self.end.saturating_sub(1);
        if count == 0
            || last > 999999
            || last.checked_rem(self.period) != Some(0)
            || !is_line_text(separator)
        {
            return false;
        }
        let width = last.to_string().len() + separator.encode_utf16().count();
        count.min(self.period) as u128 * width as u128 <= 65536
    }
}

pub(crate) fn interpolation_parts(value: Option<&Node>) -> Vec<&Node> {
    value
        .filter(|value| value.is("Interpolation"))
        .map_or_else(Vec::new, |value| value.nodes("parts"))
}

pub(crate) struct RestartOutput<'a> {
    pub(crate) branch: &'a Node,
    pub(crate) flush: &'a Node,
    pub(crate) restart: &'a Node,
    pub(crate) term: &'a Node,
    pub(crate) separator: &'a Node,
    pub(crate) layout: LineLayout,
}

pub(crate) fn restart_output(owner: &Node) -> Option<RestartOutput<'_>> {
    let (branch, write) = restart_branch(owner)?;
    let then = branch.node("then")?;
    let statements = then.nodes("statements");
    let [flush, restart] = statements.as_slice() else {
        return None;
    };
    let parts = interpolation_parts(write.node("value"));
    let [term, separator] = parts.as_slice() else {
        return None;
    };
    let variable = owner.str("variable")?;
    if !is_print(flush, true)
        || !is_name(flush.node("value"), variable)
        || !is_continue(restart)
        || !is_print(write, false)
        || !is_name(Some(term), variable)
    {
        return None;
    }
    let layout = periodic_line_layout(owner, branch, separator)?;

    Some(RestartOutput {
        branch,
        flush,
        restart,
        term,
        separator,
        layout,
    })
}
