//! Resolve nonescaping array aliases before a target can copy or move them.
use super::{HashMap, HashSet, Node, walk};
use crate::meta::{rewrite, rewrite_opt};

#[derive(Default)]
struct Storage {
    owners: HashMap<String, String>,
    literals: HashMap<String, Node>,
    stores: HashSet<String>,
}

impl Storage {
    // Branches may write the same allocations, but cannot change bindings.
    fn local_statement(&mut self, line: &Node, copy: bool) -> bool {
        let mut safe = true;
        walk(line, |item| {
            safe &= match item.kind.as_str() {
                "Name" => item
                    .str("name")
                    .is_some_and(|name| self.owners.contains_key(name)),
                "IndexAssignment" | "ArrayAppend" => {
                    let receiver = if item.is("ArrayAppend") {
                        item.node("array")
                    } else {
                        Some(item)
                    };
                    receiver.and_then(|r| r.str("name")).is_some_and(|name| {
                        let Some(owner) = self.owners.get(name) else {
                            return false;
                        };
                        self.stores
                            .insert(if copy { name.to_owned() } else { owner.clone() });
                        true
                    })
                }
                "Declaration" => line.is("Declaration"),
                "If" | "Block" | "ArrayLiteral" | "Print" | "Number" | "Text" | "Boolean"
                | "Index" | "Length" | "Binary" | "Unary" => true,
                _ => false,
            };
        });
        safe
    }

    fn analyze(lines: &[&Node], copy: bool) -> Option<Self> {
        let mut data = Self::default();
        for line in lines {
            if !data.local_statement(line, copy) {
                return None;
            }
            if !line.is("Declaration") {
                continue;
            }
            let name = line.str("name")?;
            if data.owners.contains_key(name) || !line.str("type")?.starts_with("array") {
                return None;
            }
            let value = line.node("value")?;
            let owner = if value.is("ArrayLiteral") {
                data.literals.insert(name.to_owned(), value.clone());
                name.to_owned()
            } else if value.is("Name") {
                let source = value.str("name")?;
                let root = data.owners.get(source)?;
                // PHP takes a snapshot. Only duplicate a pristine literal,
                // never re-evaluate an expression or replay an earlier store.
                if copy
                    && (data.stores.contains(source)
                        || data
                            .literals
                            .get(root)?
                            .nodes("elements")
                            .iter()
                            .any(|e| !matches!(e.kind.as_str(), "Number" | "Text" | "Boolean")))
                {
                    return None;
                }
                root.clone()
            } else {
                return None;
            };
            data.owners.insert(name.to_owned(), owner);
        }
        data.owners
            .retain(|name, owner| name.as_str() != owner.as_str());
        (!data.stores.is_empty() && !data.owners.is_empty()).then_some(data)
    }

    fn apply(&self, mut item: Node, copy: bool) -> Option<Node> {
        let Some(name) = item.str("name") else {
            return Some(item);
        };
        let alias = self.owners.get(name);
        let stored = self.stores.contains(name);
        if item.is("Declaration") {
            if let Some(owner) = alias {
                if !copy {
                    return None;
                }
                item.set("value", self.literals[owner].clone());
            }
            item.set("mutable", false);
            item.remove("elementsAssigned");
            if stored {
                item.set("elementsAssigned", true);
            }
        } else if !copy
            && (item.is("Name") || item.is("IndexAssignment"))
            && let Some(owner) = alias
        {
            item.set("name", owner.clone());
        }
        Some(item)
    }
}

// Each fresh allocation gets its own binding. A bottom-up rewrite reads
// the initializer before switching the name and leaves old aliases intact.
fn separate_bindings(main: &Node) -> Node {
    if !main.nodes("statements").iter().any(|s| s.is("Assignment")) {
        return main.clone();
    }
    let used = crate::meta::for_each::used_names(main, &[]);
    let mut active = HashMap::new();
    let mut next = 0;
    rewrite(main.clone(), |mut item| {
        let Some(name) = item.str("name").map(str::to_owned) else {
            return item;
        };
        if item.is("Declaration") {
            active.insert(name.clone(), name.clone());
        }
        if (item.is("Name") || item.is("IndexAssignment"))
            && let Some(binding) = active.get(&name)
        {
            item.set("name", binding.clone());
        }
        if item.is("Assignment")
            && item.str("operator") == Some("=")
            && active.contains_key(&name)
            && let Some(kind) = item
                .node("value")
                .filter(|value| value.is("ArrayLiteral"))
                .and_then(|value| value.str("type"))
                .map(str::to_owned)
        {
            while used.contains(&format!("utarray{next}")) {
                next += 1;
            }
            let fresh = format!("utarray{next}");
            next += 1;
            active.insert(name, fresh.clone());
            item.kind = "Declaration".to_owned();
            item.remove("operator");
            item.set("name", fresh);
            item.set("type", kind);
            item.set("mutable", false);
        }
        item
    })
}

// The first growth pass runs before type inference. Recover unresolved
// statement calls on typed aliases only if storage analysis below also
// confirms their provenance and the absence of escapes.
fn alias_append(line: &Node, methods: &[&str], aliases: &HashMap<String, String>) -> Option<Node> {
    let call = line.node("expression")?;
    if !line.is("Evaluate") || !call.is("Call") {
        return None;
    }
    let callee = call.str("callee")?;
    let (receiver, method) = callee.split_once('.')?;
    let kind = aliases.get(receiver)?;
    let element = if kind == "array" {
        "integer"
    } else {
        kind.strip_prefix("array<")?.strip_suffix('>')?
    };
    let args = call.nodes("arguments");
    if !methods.contains(&method) || args.len() != 1 || args[0].str("type") != Some(element) {
        return None;
    }
    Some(crate::source_origins::inherit(
        Node::new("ArrayAppend")
            .with(
                "array",
                crate::meta::name(receiver).with("type", kind.clone()),
            )
            .with("value", args[0].clone())
            .with("sourceMember", callee),
        line,
    ))
}

fn typed_bindings(main: &Node, language: &str) -> Node {
    if !matches!(language, "javascript" | "typescript" | "python" | "ruby")
        || !main
            .nodes("statements")
            .iter()
            .any(|s| s.is("Evaluate") || s.is("If"))
    {
        return main.clone();
    }
    let methods =
        crate::meta::ontology::library_spellings("library-array-append", "method", Some(language));
    let mut aliases = HashMap::new();
    let mut lines = main.node_list("statements");
    for line in &mut lines {
        if line.is("Declaration")
            && line.node("value").is_some_and(|v| v.is("Name"))
            && let (Some(name), Some(kind)) = (
                line.str("name"),
                line.str("type").filter(|kind| kind.starts_with("array")),
            )
        {
            aliases.insert(name.to_owned(), kind.to_owned());
        }
        if line.is("Assignment")
            && let Some(name) = line.str("name")
        {
            aliases.remove(name);
        }
        if line.is("If") {
            *line = rewrite(line.clone(), |item| {
                alias_append(&item, &methods, &aliases).unwrap_or(item)
            });
        } else if let Some(append) = alias_append(line, &methods, &aliases) {
            *line = append;
        }
    }
    main.clone().with("statements", lines)
}

pub(super) fn resolve_array_aliases(program: Node, language: &str) -> Node {
    if !matches!(
        language,
        "php"
            | "javascript"
            | "typescript"
            | "python"
            | "ruby"
            | "perl"
            | "lua"
            | "java"
            | "csharp"
            | "kotlin"
            | "dart"
            | "scala"
            | "groovy"
            | "julia"
            | "go"
            | "d"
            | "vb"
    ) || !program.nodes("functions").is_empty()
    {
        return program;
    }
    let Some(main) = program.node("main") else {
        return program;
    };
    let lines = main.nodes("statements");
    let copy = language == "php";
    if !lines
        .iter()
        .any(|s| s.is("Declaration") && s.node("value").is_some_and(|v| v.is("Name")))
    {
        return program;
    }
    // Preserve growth checks for calls already recognized on the owner.
    let mut existing_append = false;
    walk(main, |item| existing_append |= item.is("ArrayAppend"));
    if existing_append {
        return program;
    }
    let bindings = if copy {
        main.clone()
    } else {
        separate_bindings(&typed_bindings(main, language))
    };
    if let Some(storage) = Storage::analyze(&bindings.nodes("statements"), copy)
        && let Some(changed) = rewrite_opt(bindings, |item| storage.apply(item, copy))
    {
        return program.with("main", changed);
    }
    program
}
