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

// A local binding can own an array if every call creates a fresh value.
// Indirect calls and externally supplied parameters cannot prove ownership.
pub(super) fn fresh_array_arguments(program: &Node) -> Signatures {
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
                    args.get(*i)
                        .is_some_and(|a| a.is("ArrayLiteral") || a.is("NewArray"))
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
