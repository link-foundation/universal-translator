//! Propagate writes through function arguments to the caller's binding.
mod array_aliases;
mod conditional_growth;
use super::{HashMap, HashSet, Node, Settings, rewrite, split_version, walk};

const MUTABLE: &str = "mutable-reference";
type Signatures = HashMap<String, HashSet<usize>>;

fn writes(body: &Node, signatures: &Signatures, shared_resize: bool) -> HashSet<String> {
    let mut names = HashSet::new();
    walk(body, |item| {
        let target = match item.kind.as_str() {
            "IndexAssignment" => item.str("name"),
            "ArrayAppend" if shared_resize => {
                item.node("array").and_then(|array| array.str("name"))
            }
            _ => None,
        };
        if let Some(name) = target {
            names.insert(name.to_owned());
        }
        if item.is("Call")
            && let Some(indices) = signatures.get(item.str("callee").unwrap_or_default())
        {
            for (i, argument) in item.nodes("arguments").into_iter().enumerate() {
                if indices.contains(&i)
                    && argument.is("Name")
                    && let Some(name) = argument.str("name")
                {
                    names.insert(name.to_owned());
                }
            }
        }
    });
    names
}

pub(super) fn infer(mut program: Node, settings: &Settings) -> Node {
    let language = split_version(&settings.from).0;
    program = array_aliases::resolve_array_aliases(program, language);
    program = conditional_growth::lower(program);
    if !matches!(
        language,
        "javascript"
            | "typescript"
            | "python"
            | "ruby"
            | "java"
            | "csharp"
            | "go"
            | "kotlin"
            | "scala"
            | "dart"
            | "groovy"
            | "lua"
            | "julia"
            | "zig"
            | "wat"
            | "c"
            | "objc"
            | "pascal"
            | "fortran"
            | "d"
            | "vb"
            | "gml"
    ) || program.nodes("functions").is_empty()
    {
        return program;
    }
    // Replacing a binding with the result of the call already
    // transfers the changed value back to the caller.
    let mut replaced = HashMap::new();
    walk(&program, |item| {
        if item.is("Assignment")
            && item.str("operator") == Some("=")
            && let Some(value) = item.node("value").filter(|item| item.is("Call"))
            && let Some(name) = item.str("name")
        {
            replaced.insert(std::ptr::from_ref(value), name.to_owned());
        }
    });
    let mut calls = Signatures::new();
    walk(&program, |item| {
        if item.is("Call")
            && let Some(name) = item.str("callee")
        {
            let actual = calls.entry(name.to_owned()).or_default();
            for (i, arg) in item.nodes("arguments").iter().enumerate() {
                if arg.is("Name")
                    && arg.str("name")
                        != replaced.get(&std::ptr::from_ref(item)).map(String::as_str)
                {
                    actual.insert(i);
                }
            }
        }
    });
    let mut signatures = Signatures::new();
    let mut functions = program.node_list("functions");
    loop {
        let mut changed = false;
        for function in &mut functions {
            let Some(body) = function.node("body") else {
                continue;
            };
            // SetLength detaches Pascal arrays, indexed writes remain shared.
            let names = writes(body, &signatures, language != "pascal");
            let name = function.str("name").unwrap_or_default();
            let mut params = function.node_list("parameters");
            for (i, p) in params.iter_mut().enumerate() {
                if p.str("passing").is_none()
                    && p.str("type").is_some_and(|t| t.starts_with("array"))
                    && p.str("name").is_some_and(|id| names.contains(id))
                    && calls.get(name).is_none_or(|args| args.contains(&i))
                {
                    signatures.entry(name.to_owned()).or_default().insert(i);
                    p.set("passing", MUTABLE);
                    changed = true;
                }
            }
            function.set("parameters", params);
        }
        if !changed {
            break;
        }
    }
    program.set("functions", functions);
    program
}

fn replacement_argument<'a>(item: &'a Node, name: &str) -> Option<&'a Node> {
    let value = item.node("value")?;
    if !item.is("Assignment")
        || item.str("operator")? != "="
        || !value.is("Call")
        || value.str("type")? != "array"
    {
        return None;
    }
    let args = value.nodes("arguments");
    let (&arg, others) = args.split_first()?;
    (arg.is("Name")
        && arg.str("name") == Some(name)
        && others
            .iter()
            .all(|a| matches!(a.str("type"), Some("integer" | "real" | "boolean" | "text"))))
    .then_some(arg)
}

// In a = update(a), a fresh input can be passed on if the original
// binding is dead and the new binding never escapes. Record the exact
// argument nodes so other calls to the same function are still checked.
fn owned_updates(function: &Node, direct: &Signatures) -> Option<Vec<*const Node>> {
    let statements = function.node("body")?.nodes("statements");
    let (&alias, rest) = statements.split_first()?;
    let value = alias.node("value")?;
    if !alias.is("Declaration") || alias.str("type")? != "array" || !value.is("Name") {
        return None;
    }
    let source = value.str("name")?;
    let name = alias.str("name")?;
    let params = function.nodes("parameters");
    let index = params.iter().position(|p| p.str("name") == Some(source))?;
    if !direct.get(function.str("name")?)?.contains(&index)
        || params.iter().any(|p| p.str("name") == Some(name))
    {
        return None;
    }
    let mut uses = HashSet::new();
    let mut updates = Vec::new();
    let mut valid = true;
    for statement in rest {
        walk(statement, |item| {
            if item.str("name") == Some(source)
                || item.str("variable") == Some(source)
                || item.str("variable") == Some(name)
            {
                valid = false;
            }
            if (item.is("Index") || item.is("Length"))
                && let Some(array) = item.node("array")
            {
                uses.remove(&std::ptr::from_ref(array));
            }
            if item.str("name") != Some(name) {
                return;
            }
            if item.is("Name") {
                uses.insert(std::ptr::from_ref(item));
            } else if let Some(arg) = replacement_argument(item, name) {
                uses.remove(&std::ptr::from_ref(arg));
                updates.push(std::ptr::from_ref(arg));
            } else if !item.is("IndexAssignment") {
                valid = false;
            }
        });
    }
    (valid && uses.is_empty()).then_some(updates)
}

// A local binding can own an array if every call creates a fresh value.
// Indirect calls and externally supplied parameters cannot prove ownership.
pub(super) fn fresh_array_arguments(program: &Node) -> Signatures {
    let mut updates = HashSet::new();
    let direct = array_arguments(program, &updates);
    for function in program.nodes("functions") {
        if let Some(args) = owned_updates(function, &direct) {
            updates.extend(args);
        }
    }
    if updates.is_empty() {
        direct
    } else {
        array_arguments(program, &updates)
    }
}

fn array_arguments(program: &Node, updates: &HashSet<*const Node>) -> Signatures {
    let mut fresh = Signatures::new();
    let mut indirect = HashSet::new();
    walk(program, |item| {
        if item.is("FunctionReference")
            && let Some(name) = item.str("name")
        {
            indirect.insert(name.to_owned());
        }
        if item.is("Call")
            && let Some(name) = item.str("callee")
        {
            let args = item.nodes("arguments");
            fresh
                .entry(name.to_owned())
                .or_insert_with(|| (0..args.len()).collect())
                .retain(|i| {
                    args.get(*i).is_some_and(|a| {
                        a.is("ArrayLiteral")
                            || a.is("NewArray")
                            || updates.contains(&std::ptr::from_ref(*a))
                    })
                });
        }
    });
    fresh.retain(|name, indices| !indirect.contains(name) && !indices.is_empty());
    fresh
}

pub(super) fn borrow(mut program: Node, to: &str) -> Node {
    if !matches!(to, "rust" | "cpp" | "swift" | "nim") {
        return program;
    }
    let mut signatures = Signatures::new();
    for function in program.nodes("functions") {
        for (i, p) in function.nodes("parameters").iter().enumerate() {
            if p.str("passing") == Some(MUTABLE) {
                signatures
                    .entry(function.str("name").unwrap_or_default().to_owned())
                    .or_default()
                    .insert(i);
            }
        }
    }
    if signatures.is_empty() {
        return program;
    }
    let scope = |body: &Node, params: Vec<&Node>| {
        let written = writes(body, &signatures, true);
        rewrite(body.clone(), |mut item| {
            if to == "rust"
                && item.is("Return")
                && let Some(value) = item.node("value").filter(|n| n.is("Name"))
                && params.iter().any(|p| {
                    p.str("passing") == Some(MUTABLE) && p.str("name") == value.str("name")
                })
            {
                item.set("value", value.clone().with("passing", "clone"));
            }
            if item.is("Declaration") && item.str("name").is_some_and(|id| written.contains(id)) {
                item.set("elementsAssigned", true);
            }
            if matches!(to, "rust" | "swift")
                && item.is("Call")
                && let Some(indices) = signatures.get(item.str("callee").unwrap_or_default())
            {
                let mut args = item.node_list("arguments");
                for (i, arg) in args.iter_mut().enumerate() {
                    if indices.contains(&i) {
                        let reborrow = params.iter().any(|p| {
                            p.str("passing") == Some(MUTABLE) && p.str("name") == arg.str("name")
                        });
                        arg.set("passing", if reborrow { "reborrow" } else { MUTABLE });
                    }
                }
                item.set("arguments", args);
            }
            item
        })
    };
    if let Some(body) = program.node("main") {
        program.set("main", scope(body, Vec::new()));
    }
    let mut functions = program.node_list("functions");
    for function in &mut functions {
        if let Some(body) = function.node("body") {
            function.set("body", scope(body, function.nodes("parameters")));
        }
    }
    program.set("functions", functions);
    program
}
