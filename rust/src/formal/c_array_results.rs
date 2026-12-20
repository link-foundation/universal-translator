//! Allocate a returned array in the consuming C caller, then pass it to
//! the producer as the last parameter. Recognize only the verified inverse
//! with a single direct call and a size determined by the input arrays.
use super::{real_printing::names_of, versions::split_version};
use crate::meta::{Node, Settings, block, name, walk};

fn temporary(producer: &Node) -> Option<String> {
    Some(format!("ut-out-{}", producer.str("name")?))
}

fn array(id: &str) -> Node {
    name(id).with("type", "array")
}

fn parameter(id: &str) -> Node {
    Node::new("Parameter")
        .with("name", id)
        .with("type", "array")
}

fn forwarded(call: &Node, params: &[Node]) -> bool {
    let args = call.nodes("arguments");
    args.len() == params.len()
        && params.iter().zip(args).all(|(p, a)| {
            p.str("type") == Some("array") && p.str("name").is_some_and(|id| a.is_name(id))
        })
}

fn single_use(program: &Node, producer: &Node, body: &Node, binding: &str) -> bool {
    let mut uses = 0;
    let mut valid = true;
    let Some(callee) = producer.str("name") else {
        return false;
    };
    walk(program, |n| {
        if n.str("callee") == Some(callee)
            || (n.is("FunctionReference") && n.str("name") == Some(callee))
        {
            uses += 1;
        }
    });
    walk(body, |n| {
        if n.is("Return")
            || (n.str("name") == Some(binding) && (n.is("Assignment") || n.is("Declaration")))
            || n.str("variable") == Some(binding)
        {
            valid = false;
        }
    });
    uses == 1 && valid
}

fn has_offset(length: &Node) -> bool {
    length.is("Binary")
        && length.str("operator") == Some("add")
        && length.node("right").is_some_and(|v| {
            v.is("Number")
                && v.number("value").is_some_and(|n| {
                    n.fract() == 0.0 && (0.0..=crate::meta::tree::MAX_SAFE_INTEGER).contains(&n)
                })
        })
}

fn move_storage(declaration: &Node, binding: &str, from: &[Node], to: &[Node]) -> Option<Node> {
    let value = declaration.node("value")?;
    if !declaration.is("Declaration")
        || declaration.str("type") != Some("array")
        || !value.is("NewArray")
        || !value.node("fill")?.is_number(0.0)
    {
        return None;
    }
    let length = value.node("length")?;
    let plus = has_offset(length);
    let base = if plus { length.node("left")? } else { length };
    if !base.is("Length") {
        return None;
    }
    let input = base.node("array")?;
    let i = from
        .iter()
        .position(|p| p.str("name").is_some_and(|id| input.is_name(id)))?;
    let moved = base.clone().with("array", array(to.get(i)?.str("name")?));
    let bound = if plus {
        length.clone().with("left", moved)
    } else {
        moved
    };
    Some(
        declaration
            .clone()
            .with("name", binding)
            .with("mutable", false)
            .with("elementsAssigned", true)
            .with("value", value.clone().with("length", bound)),
    )
}

fn consumer(wrapper: &Node) -> Option<&Node> {
    if !matches!(
        wrapper.str("returnType"),
        Some("integer" | "real" | "text" | "boolean")
    ) {
        return None;
    }
    let last = *wrapper.node("body")?.nodes("statements").last()?;
    let expression = last.node("value")?;
    if !last.is("Return") || !expression.is("Call") {
        return None;
    }
    let params = wrapper.nodes("parameters");
    let args = expression.nodes("arguments");
    let (_, others) = args.split_last()?;
    others
        .iter()
        .all(|arg| {
            params
                .iter()
                .any(|p| p.str("name").is_some_and(|id| arg.is_name(id)))
        })
        .then_some(expression)
}

fn body(fn_: &Node, statements: Vec<Node>) -> Option<Node> {
    Some(fn_.clone().with(
        "body",
        fn_.node("body")?.clone().with("statements", statements),
    ))
}

fn consume(expression: &Node, value: Node) -> Option<Node> {
    let mut args = expression.node_list("arguments");
    *args.last_mut()? = value;
    Some(Node::new("Return").with("value", expression.clone().with("arguments", args)))
}

fn arrays(params: &[Node], wrapper: &[Node]) -> bool {
    params.len() == wrapper.len() && params.iter().all(|p| p.str("type") == Some("array"))
}

fn lower(
    program: &Node,
    wrapper: &Node,
    producer: &Node,
    expression: &Node,
    call: &Node,
) -> Option<(Node, Node)> {
    let mut params = producer.node_list("parameters");
    let inputs = wrapper.node_list("parameters");
    if producer.str("returnType") != Some("array")
        || wrapper.node("body")?.nodes("statements").len() != 1
        || !arrays(&params, &inputs)
        || !forwarded(call, &inputs)
    {
        return None;
    }
    let statements = producer.node("body")?.node_list("statements");
    let [declaration, rest @ .., returned] = statements.as_slice() else {
        return None;
    };
    let binding = declaration.str("name")?;
    let id = temporary(producer)?;
    if !returned.is("Return")
        || !returned.node("value")?.is_name(binding)
        || names_of(program, str::to_owned).contains(&id)
        || !single_use(program, producer, &block(rest.to_vec()), binding)
    {
        return None;
    }
    let storage = move_storage(declaration, &id, &params, &inputs)?;
    params.push(parameter(binding));
    let mut args = call.node_list("arguments");
    args.push(array(&id));
    let write = Node::new("Evaluate").with(
        "expression",
        call.clone().with("type", "nothing").with("arguments", args),
    );
    Some((
        body(producer, rest.to_vec())?
            .with("parameters", params)
            .with("returnType", "nothing"),
        body(
            wrapper,
            vec![storage, write, consume(expression, array(&id))?],
        )?,
    ))
}

fn raise(
    program: &Node,
    wrapper: &Node,
    producer: &Node,
    expression: &Node,
    call: &Node,
) -> Option<(Node, Node)> {
    let statements = wrapper.node("body")?.nodes("statements");
    let [storage, _, _] = statements.as_slice() else {
        return None;
    };
    let id = temporary(producer)?;
    let mut params = producer.node_list("parameters");
    let output = params.pop()?;
    let binding = output.str("name")?;
    let mut inputs = wrapper.node_list("parameters");
    if producer.str("returnType") != Some("nothing")
        || output.str("type") != Some("array")
        || storage.str("name") != Some(id.as_str())
        || !expression.nodes("arguments").last()?.is_name(&id)
        || !arrays(&params, &inputs)
        || !single_use(program, producer, producer.node("body")?, binding)
    {
        return None;
    }
    let declaration = move_storage(storage, binding, &inputs, &params)?;
    inputs.push(parameter(&id));
    if !forwarded(call, &inputs) {
        return None;
    }
    let mut args = call.node_list("arguments");
    args.pop();
    let value = call.clone().with("arguments", args);
    let mut restored = vec![declaration];
    restored.extend(producer.node("body")?.node_list("statements"));
    restored.push(Node::new("Return").with("value", array(binding)));
    Some((
        body(producer, restored)?
            .with("parameters", params)
            .with("returnType", "array"),
        body(wrapper, vec![consume(expression, value)?])?,
    ))
}

fn evaluation(wrapper: &Node) -> Option<&Node> {
    let second = *wrapper.node("body")?.nodes("statements").get(1)?;
    if !second.is("Evaluate") {
        return None;
    }
    second.node("expression")
}

fn adapt(program: Node, reading: bool) -> Node {
    let mut functions = program.node_list("functions");
    for i in 0..functions.len() {
        let wrapper = &functions[i];
        let Some(expression) = consumer(wrapper) else {
            continue;
        };
        let call = if reading {
            evaluation(wrapper)
        } else {
            expression.nodes("arguments").last().copied()
        };
        let Some(call) = call.filter(|c| c.is("Call")) else {
            continue;
        };
        let Some(j) = functions
            .iter()
            .position(|f| f.str("name") == call.str("callee"))
        else {
            continue;
        };
        if i == j {
            continue;
        }
        let convert = if reading { raise } else { lower };
        if let Some((producer, consumer)) =
            convert(&program, wrapper, &functions[j], expression, call)
        {
            functions[j] = producer;
            functions[i] = consumer;
        }
    }
    program.with("functions", functions)
}

pub(super) fn lower_results(program: Node, settings: &Settings) -> Node {
    if settings.to == "c" {
        adapt(program, false)
    } else {
        program
    }
}

pub(super) fn raise_results(program: Node, settings: &Settings) -> Node {
    if split_version(&settings.from).0 == "c" {
        adapt(program, true)
    } else {
        program
    }
}
