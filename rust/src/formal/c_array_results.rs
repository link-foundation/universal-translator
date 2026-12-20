//! Allocate a returned array in the consuming C caller, then pass it to
//! the producer as the last parameter. Recognize only the verified inverse
//! with a single direct call and a size determined by the input arrays.
use super::{real_printing::names_of, versions::split_version};
use crate::meta::{Node, Settings, block, name, number, rewrite, walk};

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

// A fresh local reassigned from a same-size transform can reuse its storage.
// No alias may observe the copy. Read every input first, then copy the entire
// result before the function returns.
fn replacement_site(body: &Node, callee: &str, reading: bool) -> Option<Node> {
    let (kind, field) = if reading {
        ("Evaluate", "expression")
    } else {
        ("Assignment", "value")
    };
    let mut site = None;
    walk(body, |n| {
        if n.is(kind)
            && let Some(call) = n.node(field)
            && call.is("Call")
            && call.str("callee") == Some(callee)
            && let [arg] = call.nodes("arguments").as_slice()
            && arg.is("Name")
            && (reading || n.str("name") == arg.str("name"))
        {
            site = Some(call.clone());
        }
    });
    site
}

fn private_storage(body: &Node, binding: &str, reading: bool) -> bool {
    if !body.nodes("statements").iter().any(|n| {
        n.is("Declaration")
            && n.str("name") == Some(binding)
            && n.node("value").is_some_and(|v| v.is("NewArray"))
    }) {
        return false;
    }
    let (mut stores, mut declarations, mut reads, mut accesses) = (0, 0, 0, 0);
    walk(body, |n| {
        if n.is("Assignment") && n.str("name") == Some(binding) {
            stores += 1;
        }
        if n.is("Declaration") && n.str("name") == Some(binding) {
            declarations += 1;
        }
        if n.is_name(binding) {
            reads += 1;
        }
        if (n.is("Length") || n.is("Index")) && n.node("array").is_some_and(|a| a.is_name(binding))
        {
            accesses += 1;
        }
    });
    declarations == 1 && stores == i32::from(!reading) && reads == accesses + 1
}

fn same_length(statements: &[Node], input: &str, output: &str) -> bool {
    let mut aliases = std::collections::HashSet::new();
    let length = |n: &Node| n.is("Length") && n.node("array").is_some_and(|a| a.is_name(input));
    for n in statements {
        if !n.is("Declaration") || n.flag("mutable") == Some(true) {
            return false;
        }
        let (Some(value), Some(binding)) = (n.node("value"), n.str("name")) else {
            return false;
        };
        if binding == output {
            return value.is("NewArray")
                && value.node("length").is_some_and(|len| {
                    length(len)
                        || (len.is("Name")
                            && len.str("name").is_some_and(|id| aliases.contains(id)))
                });
        }
        if length(value) {
            aliases.insert(binding);
        }
    }
    false
}

fn copy_loop(input: &str, output: &str, id: &str) -> Node {
    let index = name(id).with("type", "integer");
    let value = Node::new("Index")
        .with("array", array(output))
        .with("index", index.clone())
        .with("type", "integer");
    let store = Node::new("IndexAssignment")
        .with("name", input)
        .with("index", index)
        .with("value", value);
    Node::new("CountingLoop")
        .with("variable", id)
        .with("start", number(0.0).with("type", "integer"))
        .with(
            "end",
            Node::new("Length")
                .with("array", array(input))
                .with("type", "integer"),
        )
        .with("body", block(vec![store]))
}

fn copied_output<'a>(loop_: &'a Node, input: &str, id: &str) -> Option<&'a str> {
    let stores = loop_.node("body")?.nodes("statements");
    let [store] = stores.as_slice() else {
        return None;
    };
    let end = loop_.node("end")?;
    let value = store.node("value")?;
    let source = value.node("array")?;
    if loop_.is("CountingLoop")
        && loop_.str("variable") == Some(id)
        && loop_.node("step").is_none()
        && loop_.node("start")?.is_number(0.0)
        && end.is("Length")
        && end.node("array")?.is_name(input)
        && store.is("IndexAssignment")
        && store.str("name") == Some(input)
        && store.node("index")?.is_name(id)
        && value.is("Index")
        && value.node("index")?.is_name(id)
        && source.is("Name")
    {
        return source.str("name");
    }
    None
}

fn replace_call(wrapper: &Node, call: &Node, binding: &str, reading: bool) -> Option<Node> {
    let body = rewrite(wrapper.node("body")?.clone(), |n| {
        if reading && n.is("Declaration") && n.str("name") == Some(binding) {
            return n.with("mutable", true);
        }
        if reading
            && n.is("Evaluate")
            && n.node("expression").and_then(|v| v.str("callee")) == call.str("callee")
        {
            return Node::new("Assignment")
                .with("name", binding)
                .with("operator", "=")
                .with("value", call.clone());
        }
        if !reading && n.is("Assignment") && n.str("name") == Some(binding) {
            return Node::new("Evaluate").with("expression", call.clone().with("type", "nothing"));
        }
        n
    });
    Some(wrapper.clone().with("body", body))
}

fn replace_local(
    program: &Node,
    wrapper: &Node,
    producer: &Node,
    reading: bool,
) -> Option<(Node, Node)> {
    let callee = producer.str("name")?;
    let wrapper_body = wrapper.node("body")?;
    let call = replacement_site(wrapper_body, callee, reading)?;
    let binding = call.nodes("arguments")[0].str("name")?;
    if !private_storage(wrapper_body, binding, reading) {
        return None;
    }
    let input = producer.nodes("parameters")[0].str("name")?;
    let id = format!("ut-copy-{callee}");
    let mut statements = producer.node("body")?.node_list("statements");
    let last = statements.pop()?;
    let output = if reading {
        copied_output(&last, input, &id)?
    } else {
        let value = last.node("value")?;
        if !last.is("Return") || !value.is("Name") {
            return None;
        }
        value.str("name")?
    };
    if input == output
        || !same_length(&statements, input, output)
        || !single_use(program, producer, &block(statements.clone()), input)
        || (!reading && names_of(program, str::to_owned).contains(&id))
    {
        return None;
    }
    statements.push(if reading {
        Node::new("Return").with("value", array(output))
    } else {
        copy_loop(input, output, &id)
    });
    Some((
        body(producer, statements)?.with("returnType", if reading { "array" } else { "nothing" }),
        replace_call(wrapper, &call, binding, reading)?,
    ))
}

fn adapt_locals(program: &Node, functions: &mut [Node], reading: bool) {
    for j in 0..functions.len() {
        let producer = &functions[j];
        if producer.str("returnType") != Some(if reading { "nothing" } else { "array" })
            || !matches!(producer.nodes("parameters").as_slice(), [p] if p.str("type")==Some("array"))
        {
            continue;
        }
        for i in 0..functions.len() {
            if i != j
                && let Some((changed, wrapper)) =
                    replace_local(program, &functions[i], &functions[j], reading)
            {
                functions[j] = changed;
                functions[i] = wrapper;
                break;
            }
        }
    }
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
    adapt_locals(&program, &mut functions, reading);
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
