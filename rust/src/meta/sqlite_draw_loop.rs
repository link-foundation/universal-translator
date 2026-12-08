//! Recognize a closed loop whose exit depends on alternate random draws.
use super::runtime_operations::{is_random_bound, operation};
use super::sqlite_recurrence::{closed_main, executable_statements, integer_literal};
use super::tree::{Node, binary, block, name, number};

pub(crate) struct DrawLoop {
    pub(crate) sample: String,
    pub(crate) first: u32,
    pub(crate) second: u32,
    pub(crate) stop: u32,
}

pub(crate) fn stop_value(value: f64, first: u32) -> Option<u32> {
    (value.fract() == 0.0 && value >= 0.0 && value < f64::from(first)).then_some(value as u32)
}

fn draw_bound(value: &Node) -> Option<u32> {
    if !value.is("RandomBelow") {
        return None;
    }
    let [argument] = value.nodes("arguments").try_into().ok()?;
    is_random_bound(argument).then_some(argument.number("value")? as u32)
}

fn exit_sample(exit: &Node, sample: &str, first: u32) -> Option<u32> {
    if !exit.is("If") || exit.node("otherwise").is_some() {
        return None;
    }
    let [transfer] = executable_statements(exit.node("then")?).try_into().ok()?;
    let condition = exit.node("condition")?;
    if !transfer.is("LoopControl")
        || transfer.str("action") != Some("break")
        || !condition.is("Binary")
        || condition.str("operator") != Some("equal")
        || !condition.node("left")?.is_name(sample)
    {
        return None;
    }
    stop_value(integer_literal(condition.node("right")?)?, first)
}

pub(crate) fn plan(program: &Node) -> Option<DrawLoop> {
    let [repeat] = executable_statements(closed_main(program)?)
        .try_into()
        .ok()?;
    let condition = repeat.node("condition")?;
    if !repeat.is("While") || !condition.is("Boolean") || condition.flag("value") != Some(true) {
        return None;
    }
    let [sample, print, exit, next] = executable_statements(repeat.node("body")?)
        .try_into()
        .ok()?;
    let sample_name = sample.str("name")?;
    if !sample.is("Declaration")
        || !print.is("Print")
        || print.flag("newline") != Some(true)
        || !print.node("value")?.is_name(sample_name)
        || !next.is("Print")
        || next.flag("newline") != Some(true)
    {
        return None;
    }
    let first = draw_bound(sample.node("value")?)?;
    let second = draw_bound(next.node("value")?)?;
    Some(DrawLoop {
        sample: sample_name.into(),
        first,
        second,
        stop: exit_sample(exit, sample_name, first)?,
    })
}

impl DrawLoop {
    pub(crate) fn lift(self) -> Node {
        let draw = |bound| {
            operation("RandomBelow")
                .and_then(|op| op.expression(vec![number(f64::from(bound))]))
                .expect("validated SQLite draw limit")
        };
        let print = |value: Node| {
            Node::new("Print")
                .with("value", value)
                .with("newline", true)
        };
        Node::new("While")
            .with("condition", Node::new("Boolean").with("value", true))
            .with(
                "body",
                block(vec![
                    Node::new("Declaration")
                        .with("name", self.sample.as_str())
                        .with("type", "integer")
                        .with("value", draw(self.first))
                        .with("mutable", false),
                    print(name(&self.sample)),
                    Node::new("If")
                        .with(
                            "condition",
                            binary("equal", name(&self.sample), number(f64::from(self.stop))),
                        )
                        .with(
                            "then",
                            block(vec![Node::new("LoopControl").with("action", "break")]),
                        ),
                    print(draw(self.second)),
                ]),
            )
    }
}
