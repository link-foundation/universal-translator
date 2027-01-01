//! Check data-dependent scalar loops against every literal call. Keep the
//! original control flow in the query and recheck it on SQL readback.
use super::{Node, sqlite_stream::Query, walk};
use std::collections::BTreeMap;

pub(super) fn literal_calls(body: &Node, main: &Node) -> bool {
    let mut scalar = false;
    walk(body, |n| {
        scalar |= matches!(
            n.kind.as_str(),
            "TextItem" | "TextSlice" | "TextCompare" | "TextLength" | "TextUtf16Length"
        );
    });
    scalar
        && main.nodes("statements").iter().all(|item| {
            item.is("Blank")
                || item.is("Comment")
                || (item.is("Print")
                    && item.node("value").is_some_and(|v| {
                        v.is("Call")
                            && v.nodes("arguments")
                                .first()
                                .is_some_and(|arg| arg.is("Text"))
                    }))
        })
}

#[derive(Clone)]
enum Value {
    Integer(i64),
    Text(String),
    Boolean(bool),
}
use Value::{Boolean, Integer, Text};

impl Value {
    fn integer(self) -> Option<i64> {
        if let Integer(n) = self { Some(n) } else { None }
    }

    fn boolean(self) -> Option<bool> {
        if let Boolean(b) = self { Some(b) } else { None }
    }
}

fn binary(op: &str, left: Value, right: Value) -> Option<Value> {
    if op == "and" || op == "or" {
        let (a, b) = (left.boolean()?, right.boolean()?);
        return Some(Boolean(if op == "and" { a && b } else { a || b }));
    }
    let (a, b) = (left.integer()?, right.integer()?);
    Some(match op {
        "equal" => Boolean(a == b),
        "notEqual" => Boolean(a != b),
        "less" => Boolean(a < b),
        "lessOrEqual" => Boolean(a <= b),
        "greater" => Boolean(a > b),
        "greaterOrEqual" => Boolean(a >= b),
        "add" => Integer(a.checked_add(b)?),
        "subtract" => Integer(a.checked_sub(b)?),
        "multiply" => Integer(a.checked_mul(b)?),
        "remainder" => Integer(a.checked_rem(b)?),
        "divide" => Integer(a.checked_div(b)?),
        "floorDivide" => Integer(a.checked_div_euclid(b)?),
        _ => return None,
    })
}

struct Batch {
    values: BTreeMap<String, Value>,
    work: usize,
    units: usize,
}

impl Batch {
    fn read(&mut self, expr: &Node) -> Option<Value> {
        self.work = self.work.checked_sub(1)?;
        let value = match expr.kind.as_str() {
            "Text" => Text(expr.str("value")?.to_owned()),
            "Number" => Integer(expr.number("value")? as i64),
            "Name" => self.values.get(expr.str("name")?)?.clone(),
            "Binary" => binary(
                expr.str("operator")?,
                self.read(expr.node("left")?)?,
                self.read(expr.node("right")?)?,
            )?,
            "Unary" => Boolean(!self.read(expr.node("operand")?)?.boolean()?),
            "Interpolation" => {
                let mut result = String::new();
                for part in expr.nodes("parts") {
                    match self.read(part)? {
                        Text(s) => result.push_str(&s),
                        Integer(n) => result.push_str(&n.to_string()),
                        Boolean(_) => return None,
                    }
                }
                Text(result)
            }
            _ => self.text_operation(expr)?,
        };
        match &value {
            Text(s) => {
                let len = s.encode_utf16().take(16_385).count();
                (len <= 16_384).then_some(())?;
                self.units = self.units.checked_sub(len)?;
            }
            Integer(n) if n.unsigned_abs() > 9_007_199_254_740_991 => return None,
            _ => (),
        }
        Some(value)
    }

    fn text_operation(&mut self, expr: &Node) -> Option<Value> {
        let args = expr.nodes("arguments");
        let Text(input) = self.read(args.first()?)? else {
            return None;
        };
        Some(match expr.kind.as_str() {
            "TextCompare" => {
                let Text(other) = self.read(args.get(1)?)? else {
                    return None;
                };
                Integer(input.cmp(&other) as i64)
            }
            "TextLength" => Integer(input.chars().count() as i64),
            "TextUtf16Length" => Integer(input.encode_utf16().count() as i64),
            "TextItem" => {
                let index = self.read(args.get(1)?)?.integer()?;
                Text(
                    usize::try_from(index)
                        .ok()
                        .and_then(|i| input.chars().nth(i))
                        .into_iter()
                        .collect(),
                )
            }
            "TextSlice" => {
                let start = self.read(args.get(1)?)?.integer()?.clamp(0, 16_384) as usize;
                let end = self.read(args.get(2)?)?.integer()?.clamp(0, 16_384) as usize;
                Text(input.chars().take(end).skip(start).collect())
            }
            _ => return None,
        })
    }
}

pub(super) fn check_literal_calls(helper: &Query, main: &Query) -> Option<()> {
    // Charge repeated reads as well as writes against the shared budget.
    let mut batch = Batch {
        values: BTreeMap::new(),
        work: 600_000,
        units: 16_000_000,
    };
    for call in &main.flow.steps {
        batch.values.clear();
        for (key, arg) in helper
            .flow
            .names
            .iter()
            .zip(call.value.as_ref()?.nodes("arguments"))
        {
            let value = batch.read(arg)?;
            batch.values.insert(key.clone(), value);
        }
        let mut pc = 0;
        while let Some(step) = helper.flow.steps.get(pc) {
            if let Some(test) = &step.guard
                && batch.read(test)?.boolean()?
            {
                pc += 1;
                continue;
            }
            if let Some(value) = &step.value {
                let result = batch.read(value)?;
                if let Some(key) = &step.key {
                    batch.values.insert(key.clone(), result);
                }
            }
            pc = step.next;
        }
    }
    Some(())
}
