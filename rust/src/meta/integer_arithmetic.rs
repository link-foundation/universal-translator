//! Shared integer rounding algorithms lower only operations a target lacks.
use super::{GrammarError, Node, Settings, binary, json_node, number, rewrite, same_meaning, walk};
use serde_json::Value as Json;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

static DATA: LazyLock<Json> = LazyLock::new(|| {
    let mut data: Json =
        serde_json::from_str(include_str!("../../../data/integer-arithmetic.json"))
            .expect("integer arithmetic data");
    let radix: Json =
        serde_json::from_str(include_str!("../../../data/runtime/integer-radix.json"))
            .expect("integer radix helpers");
    if let Json::Object(helpers) = radix {
        data["helpers"]
            .as_object_mut()
            .expect("helpers")
            .extend(helpers);
    }
    data
});

static HELPER_BODIES: LazyLock<Vec<(String, Node, Node)>> = LazyLock::new(|| {
    DATA["helpers"]
        .as_object()
        .expect("helpers")
        .iter()
        .map(|(operator, template)| {
            let body = json_node(&template["body"]);
            // Earlier releases used "result", an implicit variable reserved by Nim.
            let legacy = rewrite(body.clone(), |mut item| {
                if item.str("name") == Some("quotient") {
                    item.set("name", "result");
                }
                item
            });
            (operator.clone(), body, legacy)
        })
        .collect()
});

pub(super) fn radix_parser() -> Node {
    json_node(&DATA["helpers"]["ParseIntegerRadix"])
}

fn profile(key: &str, id: &str) -> bool {
    DATA[key]
        .as_array()
        .expect("profile list")
        .iter()
        .any(|v| v.as_str() == Some(id))
}

pub(crate) fn floor_division(id: &str) -> bool {
    profile("floorDivision", id)
}
pub(crate) fn floor_modulo(id: &str) -> bool {
    profile("floorModulo", id)
}

const C_ZERO_OPERATORS: &[&str] = &["divide", "remainder"];
const MACHINE_ZERO_OPERATORS: &[&str] = &["divide", "remainder", "multiply"];

fn has_signed_zero(id: &str) -> bool {
    matches!(id, "javascript" | "typescript")
}

fn normalizes_source_integer_zero(from: &str, to: &str) -> bool {
    matches!(from, "c" | "cpp" | "objc") && has_signed_zero(to)
}

fn may_produce_negative_zero(item: &Node) -> bool {
    let operand = |key| {
        item.node(key)
            .filter(|value| value.is("Number"))
            .and_then(|value| value.number("value"))
    };
    let (Some(left), Some(right)) = (operand("left"), operand("right")) else {
        return true;
    };
    let dividend = left + 0.0;
    let divisor = right + 0.0;
    let value = match item.str("operator") {
        Some("divide") => (dividend / divisor).trunc(),
        Some("multiply") => dividend * divisor,
        _ => dividend % divisor,
    };
    value == 0.0 && value.is_sign_negative()
}

fn normalize_integer_zero(item: Node) -> Node {
    // In JavaScript, -0 + 0 is +0 and evaluates the integer operation once.
    if item.str("type") == Some("integer") && may_produce_negative_zero(&item) {
        binary("add", item, number(0.0).with("type", "integer")).with("type", "integer")
    } else {
        item
    }
}

fn normalize_integer_zeros(program: Node, operators: &[&str]) -> Node {
    rewrite(program, |item| {
        if item.is("Binary")
            && item
                .str("operator")
                .is_some_and(|operator| operators.contains(&operator))
        {
            normalize_integer_zero(item)
        } else {
            item
        }
    })
}

pub(crate) fn normalize_machine_integer_zero(program: Node, id: &str) -> Node {
    if has_signed_zero(id) {
        normalize_integer_zeros(program, MACHINE_ZERO_OPERATORS)
    } else {
        program
    }
}

pub(crate) fn normalize_source_integer_zero(program: Node, from: &str, to: &str) -> Node {
    if normalizes_source_integer_zero(from, to) {
        normalize_integer_zeros(program, C_ZERO_OPERATORS)
    } else {
        program
    }
}

fn radix_return_type(kind: &str) -> Option<&'static str> {
    match kind {
        "FormatIntegerRadix" | "ParseIntegerRadix" => DATA["helpers"][kind]["returnType"].as_str(),
        _ => None,
    }
}

fn native(operator: &str, id: &str, kind: Option<&str>) -> bool {
    match operator {
        "power" => kind != Some("integer") || !profile("integerPower", id),
        "divide" => !floor_division(id),
        "floorDivide" => floor_division(id),
        "remainder" => !floor_modulo(id),
        "modulo" => floor_modulo(id),
        _ => true,
    }
}

struct Lower<'a> {
    target: &'a str,
    language: &'a str,
    used: HashSet<String>,
    names: HashMap<String, String>,
    functions: Vec<Node>,
    error: Option<GrammarError>,
}

impl Lower<'_> {
    fn helper(&mut self, operator: &str) -> String {
        if let Some(name) = self.names.get(operator) {
            return name.clone();
        }
        let mut definition = json_node(&DATA["helpers"][operator]);
        let base = definition.str("name").expect("helper name").to_owned();
        let mut callee = base.clone();
        let mut suffix = 2;
        while self.used.contains(&callee) {
            callee = format!("{base}-{suffix}");
            suffix += 1;
        }
        self.used.insert(callee.clone());
        self.names.insert(operator.into(), callee.clone());
        definition.set("name", callee.clone());
        // The helper already corrects signed zero. Keep its algorithm recognizable.
        let definition = self.lower(definition, false);
        self.functions.push(definition);
        callee
    }

    fn lower(&mut self, program: Node, normalize_zero: bool) -> Node {
        rewrite(program, |current| {
            if let Some(result) = radix_return_type(&current.kind)
                && profile("radixTargets", self.language)
            {
                return Node::new("Call")
                    .with("callee", self.helper(&current.kind))
                    .with("arguments", current.node_list("arguments"))
                    .with("type", result);
            }
            let operator = current.str("operator").unwrap_or_default();
            if normalize_zero && current.is("Binary") && C_ZERO_OPERATORS.contains(&operator) {
                return normalize_integer_zero(current);
            }
            if !current.is("Binary") || native(operator, self.language, current.str("type")) {
                return current;
            }
            if current.str("type") == Some("real") {
                if operator == "remainder" {
                    return current;
                }
                self.error = Some(GrammarError::new(format!(
                    "Real {operator} has no verified lowering for {}",
                    self.target
                )));
                return current;
            }
            if self.language == "sql" && matches!(operator, "modulo" | "floorDivide") {
                return current;
            }
            let callee = self.helper(operator);
            let mut call = Node::new("Call");
            if matches!(self.language, "c" | "cpp" | "objc") {
                call.set("arithmeticHelper", true);
            }
            call.with("callee", callee)
                .with(
                    "arguments",
                    vec![
                        current.node("left").expect("left").clone(),
                        current.node("right").expect("right").clone(),
                    ],
                )
                .with("type", "integer")
        })
    }
}

pub(crate) fn lower(program: Node, settings: &Settings) -> Result<Node, GrammarError> {
    if settings.to == "sql"
        && super::sqlite_actions::plan(&program)
            .is_some_and(|plan| plan.iter().any(|row| row.is("scalar-floorDivide")))
    {
        return Ok(program);
    }
    let mut used = HashSet::new();
    walk(&program, |current| {
        for key in ["name", "variable", "callee"] {
            if let Some(name) = current.str(key) {
                used.insert(name.to_owned());
            }
        }
        for parameter in current.node_list("parameters") {
            if let Some(name) = parameter.str("name") {
                used.insert(name.to_owned());
            }
        }
        if matches!(current.kind.as_str(), "Lambda" | "BlockLambda") {
            used.extend(current.texts("parameters"));
        }
    });
    let mut lower = Lower {
        target: &settings.target,
        language: &settings.to,
        used,
        names: HashMap::new(),
        functions: vec![],
        error: None,
    };
    let mut result = lower.lower(
        program,
        normalizes_source_integer_zero(&settings.from, &settings.to),
    );
    if let Some(error) = lower.error {
        return Err(error);
    }
    if !lower.functions.is_empty() {
        lower.functions.extend(result.node_list("functions"));
        result.set("functions", lower.functions);
    }
    Ok(result)
}

/// Full algorithm matching; rebinding and escaping prevent recognition.
pub(crate) fn raise(mut program: Node, _: &Settings) -> Node {
    loop {
        let mut candidates = HashMap::new();
        let mut definitions = HashMap::new();
        for item in program.node_list("functions") {
            let name = item.str("name").unwrap_or_default();
            *definitions.entry(name.to_owned()).or_insert(0) += 1;
            let params = item.node_list("parameters");
            if !name.starts_with("ut-integer-")
                || item.node("documentation").is_some()
                || params.len() != 2
                || params
                    .iter()
                    .zip(["first", "second"])
                    .any(|(p, n)| p.str("name") != Some(n))
            {
                continue;
            }
            if let Some(candidate) = item.node("body") {
                for (operator, body, legacy) in HELPER_BODIES.iter() {
                    let expected = &DATA["helpers"][operator];
                    if item.str("returnType") == expected["returnType"].as_str()
                        && (radix_return_type(operator).is_none()
                            || params.iter().enumerate().all(|(i, p)| {
                                p.str("type") == expected["parameters"][i]["type"].as_str()
                            }))
                        && (same_meaning(candidate, body) || same_meaning(candidate, legacy))
                    {
                        candidates.insert(name.to_owned(), operator.clone());
                    }
                }
            }
        }
        candidates.retain(|name, _| definitions.get(name) == Some(&1));
        walk(&program, |current| {
            if matches!(
                current.kind.as_str(),
                "Name" | "FunctionReference" | "Declaration" | "Assignment" | "Catch"
            ) {
                candidates.remove(current.str("name").unwrap_or_default());
            }
            if let Some(variable) = current.str("variable") {
                candidates.remove(variable);
            }
            for parameter in current.node_list("parameters") {
                candidates.remove(parameter.str("name").unwrap_or_default());
            }
            if matches!(current.kind.as_str(), "Lambda" | "BlockLambda") {
                for parameter in current.texts("parameters") {
                    candidates.remove(&parameter);
                }
            }
            if current.is("Call") {
                let callee = current.str("callee").unwrap_or_default();
                let args = current.nodes("arguments");
                // This helper agrees with power only for nonnegative integers.
                if args.len() != 2
                    || (candidates.get(callee).is_some_and(|op| op == "power")
                        && !(args[1].is("Number")
                            && args[1].str("type") != Some("real")
                            && args[1].number("value").is_some_and(|n| {
                                (0.0..=9_007_199_254_740_991.0).contains(&n) && n.fract() == 0.0
                            })))
                {
                    candidates.remove(callee);
                }
            }
        });
        if candidates.is_empty() {
            return program;
        }
        let functions = program
            .node_list("functions")
            .into_iter()
            .filter(|f| !candidates.contains_key(f.str("name").unwrap_or_default()))
            .collect::<Vec<_>>();
        program.set("functions", functions);
        program = rewrite(program, |current| {
            let Some(operator) = candidates
                .get(current.str("callee").unwrap_or_default())
                .filter(|_| current.is("Call"))
            else {
                return current;
            };
            let args = current.node_list("arguments");
            if let Some(result) = radix_return_type(operator) {
                return Node::new(operator)
                    .with("arguments", args)
                    .with("type", result);
            }
            binary(operator, args[0].clone(), args[1].clone()).with("type", "integer")
        });
    }
}
