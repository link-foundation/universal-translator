//! Resolve nonescaping array aliases before a target can copy or move them.
use super::{HashMap, HashSet, Node, walk};
use crate::meta::{Value, rewrite, rewrite_opt};

#[derive(Default)]
struct Storage {
    owners: HashMap<String, String>,
    scalars: HashMap<String, Option<f64>>,
    literals: HashMap<String, Node>,
    stores: HashSet<String>,
    resized: HashSet<String>,
}

impl Storage {
    // Branches may write the same allocations, but cannot change bindings.
    fn local_statement(&mut self, line: &Node, copy: bool) -> bool {
        let mut safe = true;
        walk(line, |item| {
            safe &= match item.kind.as_str() {
                "Name" => item.str("name").is_some_and(|name| {
                    self.owners.contains_key(name) || self.scalars.contains_key(name)
                }),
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
                        if copy && !in_bounds(item, &self.literals[name], &self.scalars) {
                            self.resized.insert(name.to_owned());
                        }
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

    fn analyze(lines: &[&Node], copy: bool, functions: &[&Node]) -> Option<Self> {
        let mut data = Self::default();
        let mut passed = false;
        for line in lines {
            // Calls can change elements but cannot reassign an outer binding.
            if line.is("Evaluate")
                && let Some(call) = line.node("expression").filter(|expr| expr.is("Call"))
                && functions
                    .iter()
                    .any(|f| f.str("name") == call.str("callee"))
                && let [arg] = call.nodes("arguments").as_slice()
                && arg.is("Name")
                && arg
                    .str("name")
                    .is_some_and(|name| data.owners.contains_key(name))
            {
                passed = true;
                continue;
            }
            if !data.local_statement(line, copy) {
                return None;
            }
            if !line.is("Declaration") {
                continue;
            }
            let name = line.str("name")?;
            if data.owners.contains_key(name) || data.scalars.contains_key(name) {
                return None;
            }
            let value = line.node("value")?;
            let kind = line.str("type")?;
            if matches!(kind, "integer" | "real" | "text" | "boolean")
                && value.str("type") == Some(kind)
            {
                let index = if kind == "integer" && line.flag("mutable") == Some(false) {
                    numeric_index(value, &data.scalars)
                } else {
                    None
                };
                data.scalars.insert(name.to_owned(), index);
                continue;
            }
            if !kind.starts_with("array") {
                return None;
            }
            let owner = if value.is("ArrayLiteral") {
                data.literals.insert(name.to_owned(), value.clone());
                name.to_owned()
            } else if value.is("Name") {
                let source = value.str("name")?;
                let root = data.owners.get(source)?;
                if copy {
                    if data.resized.contains(source) {
                        return None;
                    }
                    let literal = snapshot(
                        value,
                        data.literals.get(source)?,
                        data.stores.contains(source),
                    )?;
                    data.literals.insert(name.to_owned(), literal);
                }
                root.clone()
            } else {
                return None;
            };
            data.owners.insert(name.to_owned(), owner);
        }
        data.owners
            .retain(|name, owner| name.as_str() != owner.as_str());
        if data.owners.is_empty() || (data.stores.is_empty() && !passed) {
            return None;
        }
        // An alias captured by a function must stay in the outer scope.
        let mut captured = false;
        for function in functions {
            walk(function, |item| {
                captured |= item
                    .str("name")
                    .is_some_and(|name| data.owners.contains_key(name));
            });
        }
        (!captured).then_some(data)
    }

    fn apply(&self, mut item: Node, copy: bool) -> Option<Node> {
        let Some(name) = item.str("name") else {
            return Some(item);
        };
        let alias = self.owners.get(name);
        let stored = self.stores.contains(name);
        if item.is("Declaration") && !self.scalars.contains_key(name) {
            if alias.is_some() {
                if !copy {
                    return None;
                }
                item.set("value", self.literals[name].clone());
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

// A scalar name can prove a store stays within the PHP snapshot only
// when its immutable initializer resolves to a known integer.
fn numeric_index(index: &Node, scalars: &HashMap<String, Option<f64>>) -> Option<f64> {
    match index.kind.as_str() {
        "Name" => *scalars.get(index.str("name")?)?,
        "Number" => index.number("value"),
        _ => None,
    }
}

fn in_bounds(store: &Node, literal: &Node, scalars: &HashMap<String, Option<f64>>) -> bool {
    let Some(elements) = literal.get("elements").and_then(|value| value.as_list()) else {
        return false;
    };
    store
        .node("index")
        .and_then(|index| numeric_index(index, scalars))
        .is_some_and(|value| value.fract() == 0.0 && value >= 0.0 && value < elements.len() as f64)
}

// PHP snapshots the immediate source. Reading by index avoids replaying its
// initializer or observing changes to an earlier copy later in the chain.
fn snapshot(source: &Node, literal: &Node, modified: bool) -> Option<Node> {
    let elements = literal.nodes("elements");
    if !modified
        && elements
            .iter()
            .all(|e| matches!(e.kind.as_str(), "Number" | "Text" | "Boolean"))
    {
        return Some(literal.clone());
    }
    let mut reads = Vec::with_capacity(elements.len());
    for (index, element) in elements.iter().enumerate() {
        let kind = element.str("type")?;
        if !matches!(kind, "integer" | "real" | "text" | "boolean") {
            return None;
        }
        reads.push(
            Node::new("Index")
                .with("array", source.clone())
                .with(
                    "index",
                    crate::meta::number(index as f64).with("type", "integer"),
                )
                .with("type", kind),
        );
    }
    Some(literal.clone().with("elements", reads))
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

// Process splits backwards so a rebind also redirects later tests. Limit
// continuation copying to eight paths. Storage::analyze checks the result.
fn binding_splits(main: &Node) -> Vec<usize> {
    main.nodes("statements")
        .iter()
        .enumerate()
        .filter(|(_, line)| {
            line.is("If")
                && ["then", "otherwise"].iter().any(|key| {
                    line.node(key).is_some_and(|body| {
                        body.nodes("statements").iter().any(|s| s.is("Assignment"))
                    })
                })
        })
        .map(|(index, _)| index)
        .collect()
}

fn path_bindings(main: &Node, splits: Vec<usize>) -> Option<Node> {
    let lines = main.nodes("statements");
    let split = *splits.first()?;
    if splits.last()? + 1 == lines.len() || lines[..split].iter().any(|s| s.is("Assignment")) {
        return None;
    }
    let arrays: HashMap<_, _> = lines[..split]
        .iter()
        .filter_map(|line| {
            if !line.is("Declaration") {
                return None;
            }
            let kind = line.str("type")?;
            kind.starts_with("array")
                .then_some((line.str("name")?, kind))
        })
        .collect();
    let mut prefix: Vec<_> = lines[..split].iter().copied().cloned().collect();
    let mut used = crate::meta::for_each::used_names(main, &[]);
    let mut end = lines.len();
    let mut tail = None;
    for split in splits.into_iter().rev() {
        let suffix: Vec<&Node> = lines[split + 1..end]
            .iter()
            .copied()
            .chain(tail.iter())
            .collect();
        let mut branch = lines[split].clone();
        for key in ["then", "otherwise"] {
            let body = branch
                .node(key)
                .cloned()
                .unwrap_or_else(|| crate::meta::block(vec![]));
            if !body.is("Block") {
                return None;
            }
            let statements = path_statements(
                &body.nodes("statements"),
                &suffix,
                &arrays,
                &mut prefix,
                &mut used,
            )?;
            branch.set(key, body.with("statements", statements));
        }
        tail = Some(branch);
        end = split;
    }
    prefix.push(tail?);
    Some(main.clone().with("statements", prefix))
}

// The allocation can move before the branch. Computed elements must be
// evaluated at the original assignment site, after preceding stores.
fn reserve_element(
    element: &Node,
    index: usize,
    name: &str,
    writes: &mut Vec<Node>,
) -> Option<Node> {
    let kind = element.str("type")?;
    let initial = match kind {
        "text" => crate::meta::text(""),
        "boolean" => Node::new("Boolean").with("value", false),
        "integer" | "real" => crate::meta::number(0.0),
        _ => return None,
    };
    if matches!(element.kind.as_str(), "Number" | "Text" | "Boolean") {
        return Some(element.clone());
    }
    writes.push(crate::source_origins::inherit(
        Node::new("IndexAssignment")
            .with("name", name)
            .with(
                "index",
                crate::meta::number(index as f64).with("type", "integer"),
            )
            .with("value", element.clone()),
        element,
    ));
    Some(initial.with("type", kind))
}

fn path_statements(
    lines: &[&Node],
    suffix: &[&Node],
    arrays: &HashMap<&str, &str>,
    prefix: &mut Vec<Node>,
    used: &mut HashSet<String>,
) -> Option<Vec<Node>> {
    let Some(split) = lines.iter().position(|s| s.is("Assignment")) else {
        return Some(lines.iter().chain(suffix).copied().cloned().collect());
    };
    let assignment = lines[split];
    let name = assignment.str("name")?;
    let value = assignment.node("value")?;
    let kind = value.str("type")?;
    if assignment.str("operator") != Some("=") || arrays.get(name) != Some(&kind) {
        return None;
    }
    let mut statements: Vec<_> = lines[..split].iter().copied().cloned().collect();
    let owner = if value.is("Name") && arrays.get(value.str("name")?) == Some(&kind) {
        value.str("name")?.to_owned()
    } else if value.is("ArrayLiteral") {
        let mut next = 0;
        while used.contains(&format!("utarray{next}")) {
            next += 1;
        }
        let fresh = format!("utarray{next}");
        used.insert(fresh.clone());
        let elements = value
            .nodes("elements")
            .into_iter()
            .enumerate()
            .map(|(i, item)| reserve_element(item, i, &fresh, &mut statements))
            .collect::<Option<Vec<_>>>()?;
        prefix.push(crate::source_origins::inherit(
            Node::new("Declaration")
                .with("name", fresh.clone())
                .with("type", kind)
                .with("mutable", false)
                .with("value", value.clone().with("elements", elements)),
            assignment,
        ));
        fresh
    } else {
        return None;
    };
    statements.extend(lines[split + 1..].iter().chain(suffix).map(|line| {
        rewrite((*line).clone(), |mut item| {
            if (item.is("Name") || item.is("IndexAssignment")) && item.str("name") == Some(name) {
                item.set("name", owner.clone());
            }
            item
        })
    }));
    Some(statements)
}

// Each literal in a loop-free program needs only one slice. Use a scalar
// offset per binding and account for every array use so offsets never escape.
#[derive(Default)]
struct BufferPlan {
    arrays: HashSet<String>,
    scalars: HashMap<String, Option<f64>>,
    references: isize,
    minimum: usize,
    maximum: Option<usize>,
    size: usize,
}

impl BufferPlan {
    fn access(&mut self, item: &Node) -> Option<()> {
        if item.is("Index") {
            let array = item.node("array")?;
            if !array.is("Name") || !self.arrays.contains(array.str("name")?) {
                return None;
            }
            self.references -= 1;
        } else if !self.arrays.contains(item.str("name")?)
            || item.node("value")?.str("type") != Some("integer")
        {
            return None;
        }
        let index = numeric_index(item.node("index")?, &self.scalars)?;
        if index.fract() != 0.0 || !(0.0..16384.0).contains(&index) {
            return None;
        }
        self.maximum = self.maximum.max(Some(index as usize));
        Some(())
    }

    fn binding(&mut self, item: &Node) -> Option<()> {
        if item.is("Assignment")
            && (item.str("operator") != Some("=") || !self.arrays.contains(item.str("name")?))
        {
            return None;
        }
        let value = item.node("value")?;
        if value.str("type") != Some("array") {
            return None;
        }
        self.references -= 1;
        (value.is("ArrayLiteral") || (value.is("Name") && self.arrays.contains(value.str("name")?)))
            .then_some(())
    }

    fn check(&mut self, item: &Node, line: &Node) -> Option<()> {
        match item.kind.as_str() {
            "If" => (item.node("then")?.is("Block")
                && item.node("otherwise").is_none_or(|body| body.is("Block")))
            .then_some(()),
            "Declaration" => {
                if !std::ptr::eq(item, line)
                    || item.str("type")? != item.node("value")?.str("type")?
                {
                    return None;
                }
                match item.str("type")? {
                    "array" => self.binding(item),
                    "integer" | "boolean" | "text" | "real" => Some(()),
                    _ => None,
                }
            }
            "Assignment" => self.binding(item),
            "Index" | "IndexAssignment" => self.access(item),
            "Name" => {
                let name = item.str("name")?;
                if self.arrays.contains(name) {
                    self.references += 1;
                    Some(())
                } else {
                    self.scalars.contains_key(name).then_some(())
                }
            }
            "ArrayLiteral" => {
                self.references += 1;
                let elements = item.nodes("elements");
                self.minimum = self.minimum.min(elements.len());
                self.size += elements.len();
                elements
                    .iter()
                    .all(|e| e.str("type") == Some("integer"))
                    .then_some(())
            }
            "Block" | "Print" | "Number" | "Text" | "Boolean" | "Binary" | "Unary" => Some(()),
            _ => None,
        }
    }

    fn validate(main: &Node) -> Option<()> {
        let mut plan = Self {
            minimum: usize::MAX,
            ..Self::default()
        };
        for line in main.nodes("statements") {
            let mut safe = true;
            walk(line, |item| safe = safe && plan.check(item, line).is_some());
            if !safe || plan.references != 0 || plan.size > 16384 {
                return None;
            }
            if line.is("Declaration") {
                let name = line.str("name")?;
                if plan.arrays.contains(name) || plan.scalars.contains_key(name) {
                    return None;
                }
                if line.str("type") == Some("array") {
                    plan.arrays.insert(name.to_owned());
                } else {
                    let index = if line.str("type") == Some("integer")
                        && line.flag("mutable") == Some(false)
                    {
                        numeric_index(line.node("value")?, &plan.scalars)
                    } else {
                        None
                    };
                    plan.scalars.insert(name.to_owned(), index);
                }
            }
        }
        (plan.maximum? < plan.minimum).then_some(())
    }
}

// Allocate in source order, independent of the traversal order of If fields.
// Compute the new elements while the pre-assignment offset is still live.
fn buffer_block(block: &mut Node, elements: &mut Vec<Node>, buffer: &str) -> Option<()> {
    let Value::List(lines) = block.remove("statements")? else {
        return None;
    };
    let mut statements = Vec::new();
    for entry in lines {
        let Value::Node(mut line) = entry else {
            return None;
        };
        if line.is("If") {
            for key in ["then", "otherwise"] {
                if let Some(Value::Node(body)) = line.fields.get_mut(key) {
                    buffer_block(body, elements, buffer)?;
                }
            }
        } else if line.is("Block") {
            buffer_block(&mut line, elements, buffer)?;
        } else if (line.is("Declaration") || line.is("Assignment"))
            && line.node("value")?.str("type") == Some("array")
        {
            let value = line.node("value")?;
            let offset = if value.is("Name") {
                value.clone().with("type", "integer")
            } else {
                let start = elements.len();
                for e in value.nodes("elements") {
                    elements.push(reserve_element(e, elements.len(), buffer, &mut statements)?);
                }
                crate::meta::number(start as f64).with("type", "integer")
            };
            line.set("value", offset);
            if line.is("Declaration") {
                line.set("type", "integer");
                line.remove("elementsAssigned");
            }
        }
        statements.push(line);
    }
    block.set("statements", statements);
    Some(())
}

fn buffer_bindings(main: Node) -> Option<Node> {
    BufferPlan::validate(&main)?;
    let used = crate::meta::for_each::used_names(&main, &[]);
    let mut next = 0;
    while used.contains(&format!("utbuffer{next}")) {
        next += 1;
    }
    let buffer = format!("utbuffer{next}");
    let mut changed = rewrite(main, |mut item| {
        if item.is("Index") || item.is("IndexAssignment") {
            let base = if item.is("Index") {
                item.node("array").unwrap()
            } else {
                &item
            };
            let offset = crate::meta::name(base.str("name").unwrap()).with("type", "integer");
            let index = crate::meta::add(offset, item.node("index").unwrap().clone())
                .with("type", "integer");
            item.set("index", index);
            if item.is("Index") {
                item.set("array", crate::meta::name(&buffer).with("type", "array"));
            } else {
                item.set("name", buffer.clone());
            }
        }
        item
    });
    let mut elements = Vec::new();
    buffer_block(&mut changed, &mut elements, &buffer)?;
    let declaration = Node::new("Declaration")
        .with("name", buffer)
        .with("type", "array")
        .with("mutable", false)
        .with("elementsAssigned", true)
        .with(
            "value",
            Node::new("ArrayLiteral")
                .with("type", "array")
                .with("elements", elements),
        );
    let Value::List(lines) = changed.fields.get_mut("statements")? else {
        return None;
    };
    lines.insert(0, Value::Node(declaration));
    Some(changed)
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
    ) || (!program.nodes("functions").is_empty()
        && !matches!(language, "javascript" | "typescript"))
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
    let functions = program.nodes("functions");
    let bindings = if copy || !functions.is_empty() {
        main.clone()
    } else {
        let typed = typed_bindings(main, language);
        let splits = binding_splits(&typed);
        if splits.len() > 3 {
            return match buffer_bindings(typed) {
                Some(changed) => program.with("main", changed),
                None => program,
            };
        }
        separate_bindings(&path_bindings(&typed, splits).unwrap_or(typed))
    };
    if let Some(storage) = Storage::analyze(&bindings.nodes("statements"), copy, &functions)
        && let Some(changed) = rewrite_opt(bindings, |item| storage.apply(item, copy))
    {
        return program.with("main", changed);
    }
    program
}
