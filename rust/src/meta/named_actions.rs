//! Specialize closed calls with statically known zero-argument actions.
//! Keep data arguments at the original call site, in evaluation order.
use super::callables::{function_signature, only_function_arguments};
use super::{Node, Value, rewrite, walk};
use std::collections::{HashMap, HashSet};

const ACTION: &str = "function<;nothing>";

pub(crate) fn lower(program: Node, target: &str) -> Node {
    if matches!(
        target,
        "bash"
            | "gml"
            | "agda"
            | "blood"
            | "crystal"
            | "elixir"
            | "kova"
            | "rattle"
            | "objc"
            | "fortran"
            | "nasm"
            | "gas"
            | "arm64"
            | "cil"
            | "jvm"
            | "llvm"
            | "wat"
    ) && program.is("Program")
        && program.node("main").is_some()
        && !program.nodes("functions").is_empty()
        && ["imports", "definitions", "mainParameters"]
            .iter()
            .all(|key| {
                program
                    .get(key)
                    .is_none_or(|v| v.as_list().is_some_and(<[Value]>::is_empty))
            })
        && only_function_arguments(&program, false)
        && let Some((functions, main)) = specialize(&program)
    {
        return program.with("functions", functions).with("main", main);
    }
    program
}

struct Consumer<'a> {
    parameters: Vec<&'a Node>,
    actions: Vec<usize>,
    body_size: usize,
    copies: Vec<(Vec<String>, String)>,
}

impl Consumer<'_> {
    fn bindings(&self, call: &Node) -> Option<Vec<String>> {
        let arguments = call.nodes("arguments");
        if arguments.len() != self.parameters.len() {
            return None;
        }
        self.actions
            .iter()
            .map(|&i| {
                let arg = arguments[i];
                (arg.is("FunctionReference") && arg.str("type") == Some(ACTION))
                    .then_some(arg.str("name")?.to_owned())
            })
            .collect()
    }

    fn data(&self, values: Vec<&Node>) -> Vec<Node> {
        values
            .into_iter()
            .enumerate()
            .filter(|(i, _)| !self.actions.contains(i))
            .map(|(_, value)| value.clone())
            .collect()
    }

    fn copy(&self, function: &Node, bindings: &[String], name: &str) -> Option<Node> {
        let names: HashMap<_, _> = self
            .actions
            .iter()
            .zip(bindings)
            .map(|(&i, binding)| (self.parameters[i].str("name").unwrap(), binding.as_str()))
            .collect();
        let body = rewrite(function.node("body")?.clone(), |mut item| {
            if item.is("Invoke")
                && item.nodes("arguments").is_empty()
                && let Some(target) = item.node("target")
                && target.is("Name")
                && target.str("type") == Some(ACTION)
                && let Some(&callee) = target.str("name").and_then(|id| names.get(id))
            {
                item.kind = "Call".into();
                item.remove("target");
                item.set("callee", callee);
            }
            item
        });
        // Any remaining mention can store, shadow or overwrite a removed parameter.
        let mut valid = true;
        walk(&body, |item| {
            valid &= !item.is("Invoke")
                && !["name", "callee", "variable"]
                    .iter()
                    .any(|key| item.str(key).is_some_and(|id| names.contains_key(id)));
        });
        valid.then(|| {
            function
                .clone()
                .with("name", name)
                .with("parameters", self.data(self.parameters.clone()))
                .with("body", body)
        })
    }
}

fn specialize(program: &Node) -> Option<(Vec<Node>, Node)> {
    let mut consumers = HashMap::new();
    let mut declared = HashSet::new();
    let mut callbacks = HashSet::new();
    for function in program.nodes("functions") {
        let name = function.str("name")?;
        if !function.is("Function") || !declared.insert(name) {
            return None;
        }
        let parameters = function.nodes("parameters");
        if parameters.is_empty() && function.str("returnType") == Some("nothing") {
            callbacks.insert(name);
        }
        let mut actions = Vec::new();
        let mut seen = HashSet::new();
        for (i, param) in parameters.iter().enumerate() {
            if !seen.insert(param.str("name")?) {
                return None;
            }
            if param.str("type").and_then(function_signature).is_some() {
                if param.str("type") != Some(ACTION) {
                    return None;
                }
                actions.push(i);
            }
        }
        if !actions.is_empty() {
            // Duplicating decorators or parameter defaults can repeat side effects.
            if !function.nodes("annotations").is_empty()
                || parameters.iter().any(|p| {
                    p.fields
                        .keys()
                        .any(|k| !matches!(k.as_str(), "name" | "type"))
                })
            {
                return None;
            }
            let mut body_size = 0;
            walk(function.node("body")?, |_| body_size += 1);
            consumers.insert(
                name,
                Consumer {
                    parameters,
                    actions,
                    body_size,
                    copies: Vec::new(),
                },
            );
        }
    }
    if consumers.is_empty() {
        return None;
    }

    let mut used = HashSet::new();
    let mut references = 0usize;
    let mut valid = true;
    walk(program, |item| {
        for key in ["name", "variable", "callee"] {
            if let Some(id) = item.str(key) {
                used.insert(id.to_owned());
                if key == "variable"
                    || (key == "name"
                        && matches!(
                            item.kind.as_str(),
                            "Parameter" | "Declaration" | "Assignment" | "AssignmentExpression"
                        ))
                {
                    callbacks.remove(id);
                }
            }
        }
        references += usize::from(item.is("FunctionReference"));
    });
    for function in program.nodes("functions") {
        let consumer = consumers.contains_key(function.str("name")?);
        walk(function, |item| {
            valid &= (consumer || !item.is("Invoke"))
                && !item
                    .str("callee")
                    .is_some_and(|id| consumers.contains_key(id));
        });
    }
    let main = program.node("main")?;
    let mut count = 0;
    let mut budget = 65536usize;
    walk(main, |item| {
        valid &= !item.is("Invoke");
        let Some(consumer) = item.str("callee").and_then(|id| consumers.get_mut(id)) else {
            return;
        };
        let Some(bindings) = consumer.bindings(item) else {
            valid = false;
            return;
        };
        valid &= item.is("Call") && bindings.iter().all(|id| callbacks.contains(id.as_str()));
        references -= bindings.len();
        if valid && !consumer.copies.iter().any(|(tuple, _)| tuple == &bindings) {
            count += 1;
            let name = format!("bound-action{count}");
            if count > 64 || consumer.body_size > budget || used.contains(&name) {
                valid = false;
                return;
            }
            budget -= consumer.body_size;
            consumer.copies.push((bindings, name));
        }
    });
    if !valid || references != 0 {
        return None;
    }

    let mut functions = Vec::new();
    for function in program.nodes("functions") {
        if let Some(consumer) = consumers.get(function.str("name")?) {
            if consumer.copies.is_empty() {
                return None;
            }
            for (bindings, name) in &consumer.copies {
                functions.push(consumer.copy(function, bindings, name)?);
            }
        } else {
            functions.push(function.clone());
        }
    }
    let main = rewrite(main.clone(), |mut item| {
        if let Some(consumer) = item.str("callee").and_then(|id| consumers.get(id)) {
            let bindings = consumer.bindings(&item).expect("validated call");
            let (_, name) = consumer
                .copies
                .iter()
                .find(|(tuple, _)| tuple == &bindings)
                .expect("planned binding");
            item.set("callee", name.as_str());
            item.set("arguments", consumer.data(item.nodes("arguments")));
        }
        item
    });
    Some((functions, main))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn repeat() -> Node {
        let task: serde_json::Value =
            serde_json::from_str(include_str!("../../../examples/rosetta/10163.json")).unwrap();
        crate::Translator::new()
            .to_meta(task["source"].as_str().unwrap(), "javascript")
            .unwrap()
    }

    #[test]
    fn shares_action_bodies_and_keeps_each_count() {
        let program = repeat();
        assert_eq!(lower(program.clone(), "c"), program);
        let result = lower(program, "bash");
        let functions = result.nodes("functions");
        assert_eq!(functions.len(), 4);
        for (function, action) in functions[2..].iter().zip(["ping", "pong"]) {
            assert_eq!(function.nodes("parameters").len(), 1);
            let mut calls = Vec::new();
            walk(function, |item| {
                if item.is("Call") {
                    calls.push(item.str("callee").unwrap().to_owned());
                }
            });
            assert_eq!(calls, [action]);
        }
        let statements = result.node("main").unwrap().nodes("statements");
        assert_eq!(statements.len(), 3);
        for (statement, (id, count)) in statements.iter().zip([(1usize, 3.), (2, 0.), (2, 1.)]) {
            let call = statement.node("expression").unwrap();
            assert_eq!(call.str("callee"), functions[id + 1].str("name"));
            let args = call.nodes("arguments");
            assert_eq!(args.len(), 1);
            assert!(args[0].is_number(count));
        }
    }

    #[test]
    fn refuses_collisions_shadowing_escapes_and_recursion() {
        let program = repeat();
        let mut functions = program.node_list("functions");
        let mut params = functions[2].node_list("parameters");
        params[0].set("annotations", vec![Node::new("Annotation")]);
        functions[2].set("parameters", params);
        let annotated = program.clone().with("functions", functions);
        assert_eq!(lower(annotated.clone(), "bash"), annotated);
        for extra in [
            Node::new("Declaration").with("name", "bound-action1"),
            Node::new("Declaration").with("name", "ping"),
            Node::new("Assignment").with("name", "action"),
            Node::new("Return").with("value", super::super::name("action")),
            Node::new("Call").with("callee", "repeat-action"),
        ] {
            let mut functions = program.node_list("functions");
            let mut statements = functions[2].node("body").unwrap().node_list("statements");
            statements.push(extra);
            functions[2].set("body", super::super::block(statements));
            let changed = program.clone().with("functions", functions);
            assert_eq!(lower(changed.clone(), "bash"), changed);
        }
    }
}
