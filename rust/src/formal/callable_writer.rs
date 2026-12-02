use super::emitter::{Emitter, Result, field};
use crate::GrammarError;
use crate::meta::{Node, callables::function_signature};

pub(super) fn type_name(e: &mut Emitter, kind: &str) -> Option<String> {
    let (parameters, result) = function_signature(kind)?;
    if !matches!(
        e.id(),
        "typescript"
            | "go"
            | "rust"
            | "cpp"
            | "csharp"
            | "vb"
            | "kotlin"
            | "swift"
            | "scala"
            | "dart"
            | "groovy"
    ) {
        return None;
    }
    let args: Vec<_> = parameters.iter().map(|kind| e.type_name(kind)).collect();
    let returns = e.type_name(result);
    let list = args.join(", ");
    Some(match e.id() {
        "typescript" => {
            let parameters = args
                .iter()
                .enumerate()
                .map(|(index, part)| format!("arg{index}: {part}"))
                .collect::<Vec<_>>()
                .join(", ");
            format!("({parameters}) => {returns}")
        }
        "go" if result == "nothing" => format!("func({list})"),
        "go" => format!("func({list}) {returns}"),
        "rust" => format!("std::rc::Rc<dyn Fn({list}) -> {returns}>"),
        "cpp" => {
            e.uses.insert("functional");
            format!("std::function<{returns}({list})>")
        }
        "csharp" if result == "nothing" && args.is_empty() => "System.Action".into(),
        "csharp" if result == "nothing" => format!("System.Action<{list}>"),
        "csharp" => format!(
            "System.Func<{}>",
            args.into_iter()
                .chain([returns])
                .collect::<Vec<_>>()
                .join(", ")
        ),
        "vb" if result == "nothing" && args.is_empty() => "System.Action".into(),
        "vb" if result == "nothing" => format!("System.Action(Of {list})"),
        "vb" => format!(
            "System.Func(Of {})",
            args.into_iter()
                .chain([returns])
                .collect::<Vec<_>>()
                .join(", ")
        ),
        "kotlin" | "swift" => format!("({list}) -> {returns}"),
        "scala" => format!("({list}) => {returns}"),
        "dart" => format!("{returns} Function({list})"),
        "groovy" => "groovy.lang.Closure".into(),
        _ => unreachable!(),
    })
}

pub(super) fn function_reference(e: &mut Emitter, expression: &Node) -> String {
    let name = expression.str("name").unwrap_or_default();
    match e.id() {
        "rust" => format!("std::rc::Rc::new({name})"),
        "ruby" => format!("method(:{name})"),
        "php" => e.quote(name),
        "perl" => format!("\\&{name}"),
        "kotlin" => format!("::{name}"),
        "scala" => format!("{name} _"),
        "groovy" => format!("this.&{name}"),
        "vb" => format!(
            "CType(AddressOf {name}, {})",
            e.type_name(expression.str("type").unwrap_or_default())
        ),
        _ => name.into(),
    }
}

pub(super) fn invocation(e: &mut Emitter, expression: &Node) -> Result<String> {
    let target = field(expression, "target")?;
    let subject = e.expression(target)?;
    let callee = if matches!(target.kind.as_str(), "Name" | "Call" | "Invoke") {
        subject
    } else {
        format!("({subject})")
    };
    let args = expression
        .nodes("arguments")
        .into_iter()
        .map(|arg| e.expression(arg))
        .collect::<Result<Vec<_>>>()?
        .join(", ");
    let suffix = match e.id() {
        "ruby" | "groovy" => ".call",
        "perl" => "->",
        "vb" => ".Invoke",
        _ => "",
    };
    Ok(format!("{callee}{suffix}({args})"))
}

fn lambda_body(e: &mut Emitter, expression: &Node, preamble: &[String]) -> Result<String> {
    let start = e.lines.len();
    e.depth += 1;
    for line in preamble {
        e.line(line);
    }
    let value = field(expression, "body")?;
    let result = if expression.is("BlockLambda") {
        e.body(value)
    } else {
        e.statement(&Node::new("Return").with("value", value.clone()))
    };
    let lines = e.lines[start..].join("\n");
    while e.lines.len() > start {
        e.lines.pop();
    }
    e.depth -= 1;
    result?;
    Ok(format!("\n{}\n{}", lines, e.unit.repeat(e.depth)))
}

pub(super) fn lambda(e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
    let signature = expression.str("type").and_then(function_signature);
    let names = expression
        .texts("parameters")
        .iter()
        .map(|name| e.variable(name))
        .collect::<Vec<_>>();
    let args = names.join(", ");
    let (types, returns) = if let Some((parameters, result)) = &signature {
        (
            parameters
                .iter()
                .map(|kind| e.type_name(kind))
                .collect::<Vec<_>>(),
            e.type_name(result),
        )
    } else {
        (vec![String::new(); names.len()], String::new())
    };
    let prefix = names
        .iter()
        .zip(&types)
        .map(|(name, kind)| format!("{kind} {name}"))
        .collect::<Vec<_>>()
        .join(", ");
    let suffix = names
        .iter()
        .zip(&types)
        .map(|(name, kind)| format!("{name}: {kind}"))
        .collect::<Vec<_>>()
        .join(", ");
    let is_block = expression.is("BlockLambda");
    let value = |e: &mut Emitter| e.expression(field(expression, "body")?);
    let body = |e: &mut Emitter| lambda_body(e, expression, &[]);
    let compact = |e: &mut Emitter| {
        if is_block {
            Ok(format!("{{{}}}", body(e)?))
        } else {
            value(e)
        }
    };
    let grouped = |written: String| {
        if parent > 0.0 {
            format!("({written})")
        } else {
            written
        }
    };
    Ok(match e.id() {
        "javascript" if e.syntax.declaration_keyword == Some("var") => {
            format!("function ({args}) {{{}}}", body(e)?)
        }
        "javascript" => grouped(format!("({args}) => {}", compact(e)?)),
        "typescript" => grouped(format!("({suffix}) => {}", compact(e)?)),
        "python" => {
            let space = if args.is_empty() { "" } else { " " };
            grouped(format!("lambda{space}{args}: {}", value(e)?))
        }
        "ruby" if is_block => format!("->({args}) {{{}}}", body(e)?),
        "ruby" => format!("->({args}) {{ {} }}", value(e)?),
        "lua" => format!("function({args}){}end", body(e)?),
        "php" => {
            let mutable = expression.texts("mutableCaptures");
            let captures = expression
                .texts("captures")
                .iter()
                .map(|name| {
                    let mode = if mutable.contains(name) { "&" } else { "" };
                    format!("{mode}{}", e.variable(name))
                })
                .collect::<Vec<_>>();
            let imports = if captures.is_empty() {
                String::new()
            } else {
                format!(" use ({})", captures.join(", "))
            };
            format!("function ({args}){imports} {{{}}}", body(e)?)
        }
        "perl" => {
            let preamble = if args.is_empty() {
                vec![]
            } else {
                vec![format!("my ({args}) = @_;")]
            };
            format!("sub {{{}}}", lambda_body(e, expression, &preamble)?)
        }
        "go" => {
            let parameters = names
                .iter()
                .zip(&types)
                .map(|(name, kind)| format!("{name} {kind}"))
                .collect::<Vec<_>>()
                .join(", ");
            let returns = if signature.is_some_and(|signature| signature.1 == "nothing") {
                String::new()
            } else {
                format!(" {returns}")
            };
            format!("func({parameters}){returns} {{{}}}", body(e)?)
        }
        "rust" => {
            let closure = format!(
                "std::rc::Rc::new(move |{suffix}| -> {returns} {{{}}})",
                body(e)?
            );
            let clones = expression
                .texts("callableCaptures")
                .iter()
                .map(|name| format!("let {name} = {name}.clone();"))
                .collect::<Vec<_>>();
            if clones.is_empty() {
                closure
            } else {
                format!("{{ {} {closure} }}", clones.join(" "))
            }
        }
        "cpp" => format!("[=]({prefix}) -> {returns} {{{}}}", body(e)?),
        "csharp" => grouped(format!("({prefix}) => {}", compact(e)?)),
        "vb" => {
            let parameters = names
                .iter()
                .zip(&types)
                .map(|(name, kind)| format!("{name} As {kind}"))
                .collect::<Vec<_>>()
                .join(", ");
            let (kind, result) = if signature.is_some_and(|signature| signature.1 == "nothing") {
                ("Sub", String::new())
            } else {
                ("Function", format!(" As {returns}"))
            };
            format!("{kind}({parameters}){result}{}End {kind}", body(e)?)
        }
        "kotlin" => format!("fun({suffix}): {returns} {{{}}}", body(e)?),
        "swift" => format!("{{ ({suffix}) -> {returns} in{}}}", body(e)?),
        "dart" if is_block => grouped(format!("({prefix}) {{{}}}", body(e)?)),
        "dart" => grouped(format!("({prefix}) => {}", value(e)?)),
        "scala" => grouped(format!("({suffix}) => {}", value(e)?)),
        "julia" if is_block => grouped(format!("({args}) -> begin{}end", body(e)?)),
        "julia" => grouped(format!("({args}) -> {}", value(e)?)),
        "r" => format!("function({args}) {{{}}}", body(e)?),
        "groovy" => format!("{{ {args} ->{}}}", body(e)?),
        _ => {
            return Err(GrammarError::new(format!(
                "{} has no function-value emitter",
                e.syntax.label
            )));
        }
    })
}
