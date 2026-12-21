use super::emitter::{Emitter, Result, field};
use crate::GrammarError;
use crate::meta::{Node, callables::function_signature, walk};

pub(super) fn prepare(e: &mut Emitter, program: &Node) {
    if e.id() == "pascal"
        && program.nodes("functions").iter().any(|f| {
            f.nodes("parameters")
                .iter()
                .any(|parameter| parameter.str("type").and_then(function_signature).is_some())
        })
    {
        e.state::<PascalCallbacks>().names = super::names::declared_names(program)
            .into_iter()
            .map(|name| name.to_ascii_lowercase())
            .collect();
    }
    if e.id() == "r" {
        walk(program, |item| {
            if matches!(
                item.kind.as_str(),
                "Lambda" | "BlockLambda" | "FunctionReference" | "Invoke"
            ) {
                e.uses.insert("eager-calls");
            }
        });
    }
}

#[derive(Default)]
struct JavaCallables {
    interfaces: Vec<(String, String)>,
    factories: Vec<Vec<String>>,
}

#[derive(Default)]
struct PascalCallbacks {
    names: std::collections::HashSet<String>,
    aliases: Vec<(String, String)>,
}

pub(super) fn pascal_declarations(e: &mut Emitter) -> Vec<String> {
    std::mem::take(&mut e.state::<PascalCallbacks>().aliases)
        .into_iter()
        .flat_map(|(name, signature)| [format!("type {name} = {signature};"), String::new()])
        .collect()
}

fn subprogram_type(e: &mut Emitter, args: &[String], returns: &str, procedure: bool) -> String {
    let ada = e.id() == "ada";
    let list = if args.is_empty() {
        String::new()
    } else {
        let parameters = args
            .iter()
            .enumerate()
            .map(|(i, part)| format!("Arg{i} : {part}"))
            .collect::<Vec<_>>()
            .join("; ");
        format!(" ({parameters})")
    };
    let signature = if procedure {
        format!("procedure{list}")
    } else {
        let separator = if ada { " return " } else { ": " };
        format!("function{list}{separator}{returns}")
    };
    if ada {
        return format!("access {signature}");
    }
    let callbacks = e.state::<PascalCallbacks>();
    if let Some((name, _)) = callbacks
        .aliases
        .iter()
        .find(|(_, kind)| *kind == signature)
    {
        return name.clone();
    }
    let mut name = format!("UtCallback{}", callbacks.aliases.len());
    while callbacks.names.contains(&name.to_ascii_lowercase()) {
        name.push('_');
    }
    callbacks.aliases.push((name.clone(), signature));
    name
}

pub(super) fn type_name(e: &mut Emitter, kind: &str) -> Option<String> {
    let (parameters, result) = function_signature(kind)?;
    if !matches!(
        e.id(),
        "typescript"
            | "pascal"
            | "zig"
            | "ada"
            | "c"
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
            | "d"
            | "nim"
            | "java"
            | "lean"
            | "rocq"
    ) {
        return None;
    }
    let args: Vec<_> = parameters.iter().map(|kind| e.type_name(kind)).collect();
    let returns = e.type_name(result);
    let list = args.join(", ");
    Some(match e.id() {
        "pascal" | "ada" => subprogram_type(e, &args, &returns, result == "nothing"),
        "c" => format!(
            "{returns} (*)({})",
            if args.is_empty() { "void" } else { &list }
        ),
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
        "zig" => format!("*const fn ({list}) {returns}"),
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
        "d" => format!("{returns} delegate({list})"),
        "nim" => {
            let parameters = args
                .iter()
                .enumerate()
                .map(|(index, part)| format!("arg{index}: {part}"))
                .collect::<Vec<_>>()
                .join(", ");
            let returns = if result == "nothing" {
                String::new()
            } else {
                format!(": {returns}")
            };
            format!("(proc ({parameters}){returns} {{.closure.}})")
        }
        "java" => {
            let interfaces = &mut e.state::<JavaCallables>().interfaces;
            let index = interfaces.iter().position(|(existing, _)| existing == kind);
            let name = format!("Callable${}", index.unwrap_or(interfaces.len()));
            if index.is_none() {
                let parameters = args
                    .iter()
                    .enumerate()
                    .map(|(i, part)| format!("{part} arg{i}"))
                    .collect::<Vec<_>>()
                    .join(", ");
                let declaration =
                    format!("private interface {name} {{ {returns} invoke({parameters}); }}");
                interfaces.push((kind.into(), declaration));
            }
            name
        }
        "lean" | "rocq" => {
            let lean = e.id() == "lean";
            let arrow = if lean { " → " } else { " -> " };
            let mut types = args;
            if types.is_empty() {
                types.push(if lean { "Unit" } else { "unit" }.into());
            }
            types.push(if result != "nothing" {
                returns
            } else if lean {
                "IO Unit".into()
            } else {
                "Action unit unit".into()
            });
            format!("({})", types.join(arrow))
        }
        _ => unreachable!(),
    })
}

pub(super) fn function_reference(e: &mut Emitter, expression: &Node) -> String {
    let name = expression.str("name").unwrap_or_default();
    match e.id() {
        "zig" if expression.flag("closureEntry") == Some(true) => format!("&{name}"),
        "rust" => format!("std::rc::Rc::new({name})"),
        "ruby" => format!("method(:{name})"),
        "php" => e.quote(name),
        "perl" => format!("\\&{name}"),
        "ada" => format!("{name}'Access"),
        "matlab" | "pascal" => format!("@{name}"),
        "d" | "java" => {
            let (parameters, result) = expression
                .str("type")
                .and_then(function_signature)
                .expect("function reference has a signature");
            let args = (0..parameters.len())
                .map(|i| format!("arg{i}"))
                .collect::<Vec<_>>();
            let typed = parameters
                .iter()
                .zip(&args)
                .map(|(kind, name)| format!("{} {name}", e.type_name(kind)))
                .collect::<Vec<_>>()
                .join(", ");
            let prefix = if result == "nothing" { "" } else { "return " };
            let args = args.join(", ");
            if e.id() == "java" {
                let signature = e.type_name(expression.str("type").unwrap_or_default());
                let returns = e.type_name(result);
                format!(
                    "new {signature}() {{ public {returns} invoke({typed}) {{ {prefix}Main.{name}({args}); }} }}"
                )
            } else {
                format!("delegate ({typed}) {{ {prefix}.{name}({args}); }}")
            }
        }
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

fn write_choice(e: &mut Emitter, branch: &Node) -> Result<String> {
    if branch.is("Block") {
        return write_choice(e, branch.nodes("statements")[0]);
    }
    if branch.is("Return") {
        return e.expression(field(branch, "value")?);
    }
    let test = e.expression(field(branch, "condition")?)?;
    let yes = write_choice(e, field(branch, "then")?)?;
    let otherwise = field(branch, "otherwise")?;
    let no = write_choice(e, otherwise)?;
    if e.id() == "python" {
        return Ok(format!("({yes} if {test} else {no})"));
    }
    if matches!(e.id(), "c" | "objc") {
        return Ok(format!("({test} ? {yes} : {no})"));
    }
    let other = if otherwise.is("If") {
        no
    } else {
        format!("{{ {no} }}")
    };
    Ok(format!("if {test} {{ {yes} }} else {other}"))
}

fn fits_choice_type(branch: &Node, kind: &str, target: &str) -> bool {
    if branch.is("Block") {
        return fits_choice_type(branch.nodes("statements")[0], kind, target);
    }
    if branch.is("Return") {
        return branch.node("value").is_some_and(|value| {
            value.str("type").is_none_or(|ty| ty == kind)
                || (target == "go" && kind == "real" && value.is("Number"))
        });
    }
    ["then", "otherwise"].iter().all(|key| {
        branch
            .node(key)
            .is_some_and(|arm| fits_choice_type(arm, kind, target))
    })
}

pub(super) fn invocation(e: &mut Emitter, expression: &Node) -> Result<String> {
    if let Some(branch) = crate::meta::callables::conditional_invocation(expression) {
        if matches!(e.id(), "go" | "rust" | "c" | "objc")
            && let Some(kind) = expression.str("type")
            && !fits_choice_type(branch, kind, e.id())
        {
            return Err(GrammarError::new(
                "Conditional branches require a common result type",
            ));
        }
        if matches!(e.id(), "python" | "rust" | "c" | "objc") {
            let value = write_choice(e, branch)?;
            return Ok(if e.id() == "rust" {
                format!("({value})")
            } else {
                value
            });
        }
    }
    let target = field(expression, "target")?;
    if matches!(e.id(), "lean" | "rocq") {
        let subject = e.expression_in(target, 8.0)?;
        let args = expression.nodes("arguments");
        return if e.id() == "lean" {
            super::dialects::lean::call(e, &subject, &args, 8.0)
        } else {
            super::dialects::rocq::call(e, &subject, &args, 8.0)
        };
    }
    let subject = e.expression(target)?;
    let args = expression
        .nodes("arguments")
        .into_iter()
        .map(|arg| e.expression(arg))
        .collect::<Result<Vec<_>>>()?;
    if e.id() == "ada" {
        return Ok(if args.is_empty() {
            format!("{subject}.all")
        } else {
            format!("{subject} ({})", args.join(", "))
        });
    }
    // PHP 5 accepts $f(x), but not factory()(x) or (function () {...})().
    let php_callback = e.id() == "php" && e.syntax.version == Some("5") && !target.is("Name");
    if e.id() == "matlab" || php_callback {
        let apply = if php_callback {
            "call_user_func"
        } else {
            "feval"
        };
        return Ok(format!(
            "{apply}({})",
            std::iter::once(subject)
                .chain(args)
                .collect::<Vec<_>>()
                .join(", ")
        ));
    }
    let callee = if e.id() == "csharp" && matches!(target.kind.as_str(), "Lambda" | "BlockLambda") {
        let kind = e.type_name(target.str("type").unwrap_or_default());
        format!("(({kind}) ({subject}))")
    } else if matches!(target.kind.as_str(), "Name" | "Call" | "Invoke") {
        subject
    } else {
        format!("({subject})")
    };
    let suffix = match e.id() {
        "ruby" | "groovy" => ".call",
        "perl" => "->",
        "vb" => ".Invoke",
        "java" => ".invoke",
        _ => "",
    };
    Ok(format!("{callee}{suffix}({})", args.join(", ")))
}

fn lambda_body(
    e: &mut Emitter,
    expression: &Node,
    void_result: bool,
    preamble: &[String],
) -> Result<String> {
    let start = e.lines.len();
    e.depth += 1;
    for line in preamble {
        e.line(line);
    }
    let value = field(expression, "body")?;
    let result = if expression.is("BlockLambda") {
        e.body(value)
    } else if void_result {
        e.statement(&Node::new("Evaluate").with("expression", value.clone()))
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

fn java_closure(
    e: &mut Emitter,
    expression: &Node,
    prefix: &str,
    returns: &str,
    void_result: bool,
) -> Result<String> {
    let captures = expression.texts("captures");
    let environment = captures
        .iter()
        .zip(expression.texts("captureTypes"))
        .map(|(name, kind)| format!("final {} {name}", e.type_name(&kind)))
        .collect::<Vec<_>>()
        .join(", ");
    let signature = e.type_name(expression.str("type").unwrap_or_default());
    let factories = &mut e.state::<JavaCallables>().factories;
    let index = factories.len();
    let name = format!("closure${index}");
    factories.push(Vec::new());
    let unit = e.unit;
    let depth = e.depth;
    e.depth = 3;
    let written = lambda_body(e, expression, void_result, &[]);
    e.depth = depth;
    let written = written?;
    let method_indent = unit.repeat(2);
    e.state::<JavaCallables>().factories[index] = vec![
        format!("private static {signature} {name}({environment}) {{"),
        format!("{unit}return new {signature}() {{"),
        format!(
            "{method_indent}public {returns} invoke({prefix}) {{{}",
            written.trim_end()
        ),
        format!("{method_indent}}}"),
        format!("{unit}}};"),
        "}".into(),
    ];
    Ok(format!("{name}({})", captures.join(", ")))
}

pub(super) fn write_java_declarations(e: &mut Emitter) {
    let callables = std::mem::take(e.state::<JavaCallables>());
    for (_, declaration) in callables.interfaces {
        e.line("");
        e.line(&declaration);
    }
    for factory in callables.factories {
        e.line("");
        for line in factory {
            e.line(&line);
        }
    }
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
    let void_result = signature.is_some_and(|signature| signature.1 == "nothing");
    let value = |e: &mut Emitter| e.expression(field(expression, "body")?);
    let body = |e: &mut Emitter| lambda_body(e, expression, void_result, &[]);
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
            format!(
                "sub {{{}}}",
                lambda_body(e, expression, void_result, &preamble)?
            )
        }
        "go" => {
            let parameters = names
                .iter()
                .zip(&types)
                .map(|(name, kind)| format!("{name} {kind}"))
                .collect::<Vec<_>>()
                .join(", ");
            let returns = if void_result {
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
            let (kind, result) = if void_result {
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
        "r" => {
            let preamble = names
                .iter()
                .map(|name| format!("base::force({name})"))
                .collect::<Vec<_>>();
            format!(
                "function({args}) {{{}}}",
                lambda_body(e, expression, void_result, &preamble)?
            )
        }
        "matlab" => format!("@({args}) {}", value(e)?),
        "java" => java_closure(e, expression, &prefix, &returns, void_result)?,
        "lean" | "rocq" => {
            let parameters = if names.is_empty() {
                if e.id() == "lean" {
                    "(_ : Unit)"
                } else {
                    "(_ : unit)"
                }
                .into()
            } else {
                names
                    .iter()
                    .zip(&types)
                    .map(|(name, kind)| format!("({name} : {kind})"))
                    .collect::<Vec<_>>()
                    .join(" ")
            };
            format!("(fun {parameters} => {})", value(e)?)
        }
        "d" => format!("delegate ({prefix}) {{{}}}", body(e)?),
        "nim" => {
            let returns = if void_result {
                String::new()
            } else {
                format!(": {returns}")
            };
            format!("(proc ({suffix}){returns} {{.closure.}} ={})", body(e)?)
        }
        "groovy" => format!("{{ {args} ->{}}}", body(e)?),
        _ => {
            return Err(GrammarError::new(format!(
                "{} has no function-value emitter",
                e.syntax.label
            )));
        }
    })
}
