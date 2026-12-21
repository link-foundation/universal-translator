//! Preserve the evaluation point of a local initialized inside a branch.
//! Use JS function scope for implicit locals read after their block closes.
use super::names::neutral_name;
use crate::meta::{Node, Settings, block, number, rewrite, walk};
use std::collections::HashSet;

fn shared_locals(body: &Node) -> HashSet<String> {
    let mut closed = HashSet::new();
    let mut shared = HashSet::new();
    // walk visits statements before the enclosing block. A new declaration
    // in a sibling loop starts a fresh temporary until that loop ends.
    walk(body, |item| {
        if item.is("Block") {
            for statement in item.nodes("statements") {
                if statement.is("Declaration")
                    && let Some(id) = statement.str("name")
                {
                    closed.insert(id.to_owned());
                }
            }
        } else if let Some(id) = item.str("name") {
            if item.is("Declaration") {
                closed.remove(id);
            } else if (item.is("Name") || item.is("Assignment")) && closed.contains(id) {
                shared.insert(id.to_owned());
            }
        }
    });
    shared
}

fn mark(body: Node) -> Node {
    let shared = shared_locals(&body);
    if shared.is_empty() {
        return body;
    }
    rewrite(body, |mut item| {
        if item.is("Declaration") && item.str("name").is_some_and(|id| shared.contains(id)) {
            item.set("functionScoped", true);
        }
        item
    })
}

// An empty integer vector represents an unbound local. Indexing it before
// the first assignment fails in both targets, instead of inventing a zero.
fn local_cells(body: Node, parameters: Vec<&Node>) -> (Node, bool) {
    let mut names = shared_locals(&body);
    if names.is_empty() {
        return (body, false);
    }
    for parameter in parameters {
        if let Some(id) = parameter.str("name") {
            names.remove(id);
        }
    }
    walk(&body, |item| {
        if matches!(
            item.kind.as_str(),
            "Lambda" | "Function" | "BlockLambda" | "Closure"
        ) {
            names.clear();
        }
        if let Some(id) = item.str("variable") {
            names.remove(id);
        }
        if let Some(id) = item.str("name") {
            let integer_write = matches!(item.kind.as_str(), "Assignment" | "Declaration")
                && item.node("value").and_then(|v| v.str("type")) == Some("integer");
            if !item.is("Name") && !integer_write {
                names.remove(id);
            }
        }
    });
    if names.is_empty() {
        return (body, false);
    }
    let array = |elements: Vec<Node>| {
        Node::new("ArrayLiteral")
            .with("elements", elements)
            .with("type", "array")
    };
    let mut lowered = rewrite(body, |item| {
        let Some(id) = item.str("name").filter(|id| names.contains(*id)) else {
            return item;
        };
        if item.is("Name") {
            return Node::new("Index")
                .with("array", item.with("type", "array"))
                .with("index", number(0.0))
                .with("type", "integer");
        }
        Node::new("Assignment")
            .with("name", id)
            .with("operator", "=")
            .with(
                "value",
                array(vec![
                    item.node("value")
                        .expect("checked integer initializer")
                        .clone(),
                ]),
            )
    });
    let mut names: Vec<_> = names.into_iter().collect();
    names.sort_by(|a, b| a.encode_utf16().cmp(b.encode_utf16()));
    let mut cells: Vec<Node> = names
        .into_iter()
        .map(|name| {
            Node::new("Declaration")
                .with("name", name)
                .with("type", "array")
                .with("value", array(vec![]))
                .with("mutable", true)
        })
        .collect();
    cells.extend(lowered.node_list("statements"));
    lowered.set("statements", cells);
    (lowered, true)
}

pub(crate) fn lower_branch_locals(mut program: Node, from: &str, to: &str) -> Node {
    if from != "python" || !matches!(to, "go" | "rust") {
        return program;
    }
    let mut changed = false;
    if let Some(body) = program.node("main").cloned() {
        let (main, updated) = local_cells(body, program.nodes("mainParameters"));
        changed = updated;
        program.set("main", main);
    }
    let mut functions = program.node_list("functions");
    for item in &mut functions {
        if let Some(body) = item.node("body").cloned() {
            let (body, updated) = local_cells(body, item.nodes("parameters"));
            if updated {
                changed = true;
                item.set("body", body);
                if item.str("returnType") == Some("nothing") {
                    item.remove("returnType");
                }
            }
        }
    }
    if changed {
        program.set("functions", functions);
        crate::meta::types::infer_types(program)
    } else {
        program
    }
}

pub(super) fn adapt(mut program: Node, settings: &Settings) -> Node {
    if matches!(settings.to.as_str(), "go" | "rust") {
        return lower_branch_locals(program, &settings.from, &settings.to);
    }
    if !matches!(settings.to.as_str(), "javascript" | "typescript") {
        return program;
    }
    let flat = matches!(
        settings.from.as_str(),
        "python" | "ruby" | "php" | "julia" | "r" | "pascal" | "fortran" | "bash" | "matlab"
    ) || super::languages::language_syntax(&settings.from).is_ok_and(|s| s.machine);
    if !flat {
        return program;
    }
    let mut functions = program.node_list("functions");
    for item in &mut functions {
        if let Some(body) = item.node("body").cloned() {
            item.set("body", mark(body));
        }
    }
    program.set("functions", functions);
    if let Some(main) = program.node("main").cloned() {
        program.set("main", mark(main));
    }
    program
}

/// Resolve JS lexical counters before raising any while loops. A loop and
/// a separate declaration with the same spelling need distinct slots.
pub(super) struct CounterBindings {
    conflicts: HashSet<String>,
    reserved: HashSet<String>,
}

impl CounterBindings {
    pub(super) fn new(body: &Node, parameters: &HashSet<String>) -> Option<Self> {
        let mut conflicts = parameters.clone();
        let mut used = parameters.clone();
        let mut counters = HashSet::new();
        walk(body, |item| {
            if item.is("Declaration") {
                conflicts.extend(item.str("name").map(str::to_owned));
            }
            // Sibling loops may reuse their index. Only overlapping
            // counters need distinct names.
            if item.is("CountingLoop")
                && item.node("step").is_none()
                && let Some(id) = item.str("variable")
                && !counters.insert(id.to_owned())
                && let Some(body) = item.node("body")
            {
                walk(body, |inner| {
                    if inner.str("variable") == Some(id) {
                        conflicts.insert(id.to_owned());
                    }
                });
            }
            for key in ["name", "variable", "callee"] {
                if let Some(id) = item.str(key) {
                    used.insert(id.to_owned());
                }
            }
        });
        if conflicts.is_disjoint(&counters) {
            return None;
        }
        let reserved = used.iter().map(|name| neutral_name(name)).collect();
        Some(Self {
            conflicts,
            reserved,
        })
    }

    pub(super) fn separate(&mut self, item: &mut Node) {
        self.separate_as(item, false);
    }

    fn separate_as(&mut self, item: &mut Node, neutral: bool) {
        let Some(id) = item.str("variable") else {
            return;
        };
        if item.node("step").is_some() || !self.conflicts.contains(id) || !can_rename(item, id) {
            return;
        }
        let Some(body) = item.node("body") else {
            return;
        };
        let mut fresh = format!("{id}_counter");
        let mut suffix = 2;
        while !self.reserved.insert(neutral_name(&fresh)) {
            fresh = format!("{id}_counter{suffix}");
            suffix += 1;
        }
        if neutral {
            fresh = neutral_name(&fresh);
        }
        let renamed = rewrite(body.clone(), |mut child| {
            if child.is_name(id) {
                child.set("name", fresh.clone());
            }
            child
        });
        item.set("variable", fresh);
        item.set("body", renamed);
    }
}

// Rename direct reads only. Don't substitute through shadows or captures.
fn can_rename(item: &Node, id: &str) -> bool {
    let mut safe = true;
    for key in ["start", "end"] {
        if let Some(bound) = item.node(key) {
            walk(bound, |child| {
                safe &= child.str("name") != Some(id);
            });
        }
    }
    let member = format!("{id}.");
    if let Some(body) = item.node("body") {
        walk(body, |child| {
            safe &= child.str("variable") != Some(id)
                && !(child.str("name") == Some(id) && !child.is("Name"))
                && !child.str("name").is_some_and(|s| s.starts_with(&member))
                && !child
                    .str("callee")
                    .is_some_and(|s| s == id || s.starts_with(&member))
                && !matches!(
                    child.kind.as_str(),
                    "Lambda" | "BlockLambda" | "Function" | "Closure"
                );
        });
    }
    safe
}

/// Resolve a converted JS lexical loop exactly as on source read-back.
/// Only fresh, bound identifiers change. Unrelated locals stay distinct.
pub(crate) fn lexical_read_back(mut program: Node, to: &str) -> Node {
    let (id, version) = super::versions::split_version(to);
    if version == Some("es5") || !matches!(id, "javascript" | "typescript") {
        return program;
    }
    let separate = |owner: &mut Node, key: &str, parameters: &str| {
        let Some(body) = owner.node(key) else {
            return;
        };
        let known = owner
            .nodes(parameters)
            .into_iter()
            .filter_map(|p| p.str("name").map(str::to_owned))
            .collect();
        if let Some(mut bindings) = CounterBindings::new(body, &known) {
            let result = rewrite(body.clone(), |mut item| {
                if item.is("CountingLoop") {
                    bindings.separate_as(&mut item, true);
                }
                item
            });
            owner.set(key, result);
        }
    };
    separate(&mut program, "main", "mainParameters");
    let mut functions = program.node_list("functions");
    for item in &mut functions {
        separate(item, "body", "parameters");
    }
    program.set("functions", functions);
    program
}

// A range captures its arguments in source order. A classic loop with
// a changing bound was read as While and must keep testing the expression.
fn changing_range(item: &Node, length_methods: &[&str]) -> bool {
    if !item.is("CountingLoop") || item.node("step").is_some() {
        return false;
    }
    let (Some(variable), Some(end), Some(body)) =
        (item.str("variable"), item.node("end"), item.node("body"))
    else {
        return false;
    };
    !end.is("Number")
        && !crate::meta::loop_control::stable_loop_bound(
            variable,
            end,
            body.nodes("statements"),
            length_methods,
        )
}

fn capture_bound(
    value: &Node,
    base: &str,
    used: &mut HashSet<String>,
    statements: &mut Vec<Node>,
) -> Node {
    if value.is("Number") {
        return value.clone();
    }
    let mut id = base.to_owned();
    let mut suffix = 2;
    while !used.insert(neutral_name(&id)) {
        id = format!("{base}{suffix}");
        suffix += 1;
    }
    let mut declaration = Node::new("Declaration")
        .with("name", id.clone())
        .with("value", value.clone());
    declaration.origin = value.origin.clone();
    statements.push(declaration);
    let mut reference = crate::meta::name(id);
    reference.origin = value.origin.clone();
    reference
}

pub(crate) fn capture_range_bounds(program: Node, language: &str) -> Node {
    let length_methods = if language == "rust" {
        crate::meta::ontology::library_spellings("library-array-length", "method", Some(language))
    } else {
        Vec::new()
    };
    let mut needed = false;
    walk(&program, |item| {
        needed = needed || changing_range(item, &length_methods);
    });
    if !needed {
        return program;
    }
    let mut used = super::names::declared_names(&program)
        .iter()
        .map(|name| neutral_name(name))
        .collect::<HashSet<_>>();
    rewrite(program, |mut item| {
        if !item.is("Block") {
            return item;
        }
        let mut statements = Vec::new();
        for mut statement in item.node_list("statements") {
            if changing_range(&statement, &length_methods) {
                // Natural input already uses neutral names.
                let bounds = if language.is_empty() {
                    [("start", "range-start"), ("end", "range-end")]
                } else {
                    [("start", "range_start"), ("end", "range_end")]
                };
                for (field, base) in bounds {
                    if let Some(value) = statement.node(field) {
                        let captured = capture_bound(value, base, &mut used, &mut statements);
                        statement.set(field, captured);
                    }
                }
            }
            statements.push(statement);
        }
        item.set("statements", statements);
        item
    })
}

/// Map the function bodies and the main block of a program.
fn map_bodies(mut program: Node, mut change: impl FnMut(&Node, Node) -> Node) -> Node {
    let functions: Vec<Node> = program
        .node_list("functions")
        .into_iter()
        .map(|mut item| {
            let body = item.node("body").cloned().unwrap_or_else(|| block(vec![]));
            let body = change(&item, body);
            item.set("body", body);
            item
        })
        .collect();
    program.set("functions", functions);
    program
}

fn parameter_names(item: &Node) -> Vec<String> {
    item.nodes("parameters")
        .iter()
        .filter_map(|parameter| parameter.str("name").map(str::to_owned))
        .collect()
}

/// Add the names a tree reads to a set.
fn add_read_names(tree: &Node, names: &mut HashSet<String>) {
    walk(tree, |current| {
        if current.is("Name") {
            names.extend(current.str("name").map(str::to_owned));
        }
    });
}

/// Declares variables in one function body; the scope spans nested blocks.
/// `read` holds the names read so far: a variable read before its first
/// assignment comes from outside and is not declared there.
struct Declarer {
    counters: Option<CounterBindings>,
    fresh_counters: bool,
    block_scoped: bool,
    scope: HashSet<String>,
    read: HashSet<String>,
}

impl Declarer {
    fn new(scope: HashSet<String>, body: &Node, from: &str) -> Self {
        let (id, version) = super::versions::split_version(from);
        let lexical = version != Some("es5") && matches!(id, "javascript" | "typescript");
        let block_scoped = lexical
            || matches!(
                id,
                "go" | "c" | "cpp" | "objc" | "csharp" | "java" | "dart" | "d"
            );
        Declarer {
            // A classic for initializer may become an assignment before a while loop.
            fresh_counters: block_scoped || matches!(id, "python" | "ruby" | "php" | "julia" | "r"),
            block_scoped,
            counters: if lexical {
                CounterBindings::new(body, &scope)
            } else {
                None
            },
            scope,
            read: HashSet::new(),
        }
    }

    fn visit_block(&mut self, mut current: Node) -> Node {
        // A later initializer cannot reuse a declaration from a closed
        // block. Keep existing outer bindings and preceding reads.
        let mut introduced = Vec::new();
        let statements: Vec<Node> = current
            .node_list("statements")
            .into_iter()
            .map(|statement| {
                let local = self.block_scoped
                    && statement.is("Declaration")
                    && statement.flag("functionScoped") != Some(true)
                    && statement.str("name").is_some_and(|name| {
                        !self.scope.contains(name) && !self.read.contains(name)
                    });
                let assignment = statement.is("Assignment");
                let next = self.visit_statement(statement);
                if local || (assignment && next.is("Declaration")) {
                    introduced.extend(next.str("name").map(str::to_owned));
                }
                next
            })
            .collect();
        for name in introduced {
            self.scope.remove(&name);
            self.read.remove(&name);
        }
        current.set("statements", statements);
        current
    }

    fn visit_field(&mut self, statement: &mut Node, field: &str) {
        if let Some(body) = statement.node(field).cloned() {
            let visited = self.visit_block(body);
            statement.set(field, visited);
        }
    }

    fn read_field(&mut self, statement: &Node, field: &str) {
        if let Some(expression) = statement.node(field) {
            add_read_names(expression, &mut self.read);
        }
    }

    fn visit_statement(&mut self, mut statement: Node) -> Node {
        match statement.kind.as_str() {
            "If" => {
                self.read_field(&statement, "condition");
                self.visit_field(&mut statement, "then");
                if let Some(otherwise) = statement.node("otherwise").cloned() {
                    let visited = if otherwise.is("Block") {
                        self.visit_block(otherwise)
                    } else {
                        self.visit_statement(otherwise)
                    };
                    statement.set("otherwise", visited);
                }
                return statement;
            }
            "While" => {
                self.read_field(&statement, "condition");
                self.visit_field(&mut statement, "body");
                return statement;
            }
            "CountingLoop" | "ForEach" => {
                for field in ["start", "end", "step", "array"] {
                    self.read_field(&statement, field);
                }
                // A later simple assignment can introduce a fresh binding
                // after the loop. Keep outer bindings and prior reads.
                let mut fresh = None;
                if let Some(variable) = statement.str("variable") {
                    let introduced = self.scope.insert(variable.to_owned());
                    if introduced && self.fresh_counters && !self.read.contains(variable) {
                        fresh = Some(variable.to_owned());
                    }
                }
                self.visit_field(&mut statement, "body");
                if let Some(variable) = fresh {
                    self.scope.remove(&variable);
                    self.read.remove(&variable);
                }
                if statement.is("CountingLoop")
                    && let Some(counters) = &mut self.counters
                {
                    counters.separate(&mut statement);
                }
                return statement;
            }
            _ => {}
        }
        // The value is read before the variable is assigned.
        add_read_names(&statement, &mut self.read);
        let name = statement.str("name").unwrap_or_default().to_owned();
        if statement.is("Assignment")
            && statement.str("operator") == Some("=")
            && !self.scope.contains(&name)
            && !self.read.contains(&name)
        {
            self.scope.insert(name.clone());
            // A Python hint (`total: int = 0`) gives the declared type.
            return crate::source_origins::inherit(
                Node::new("Declaration")
                    .with("name", name)
                    .with_opt("type", statement.str("type"))
                    .with_opt("value", statement.node("value").cloned())
                    .with("mutable", true),
                &statement,
            );
        }
        if statement.is("Declaration") {
            self.scope.insert(name);
        }
        statement
    }
}

/// Languages without declarations (Python, Ruby, PHP) declare a variable by
/// assigning it for the first time. A variable read before its first
/// assignment (`x = x + 1`, or `if x > 0` above `x = 0`) is not declared
/// there: it comes from outside, as in a statement translated on its own.
pub fn declare_on_first_assignment(program: Node) -> Node {
    declare_bindings(program, "")
}

pub(super) fn declare_bindings(program: Node, from: &str) -> Node {
    let mut program = map_bodies(program, |item, body| {
        Declarer::new(parameter_names(item).into_iter().collect(), &body, from).visit_block(body)
    });
    if let Some(main) = program.node("main").cloned() {
        let scope = program
            .nodes("mainParameters")
            .into_iter()
            .filter_map(|parameter| parameter.str("name").map(str::to_owned))
            .collect();
        let main = Declarer::new(scope, &main, from).visit_block(main);
        program.set("main", main);
    }
    program
}
