//! Lower a repeated ASCII atom to a predicate using portable text operations.
use crate::meta::regex_pattern::{RegexPattern, parse_regex_pattern};
use crate::meta::{GrammarError, Node, Value, binary, block, name, number, text, walk};
use std::collections::{HashMap, HashSet};

fn integer(n: u32) -> Node {
    number(f64::from(n)).with("type", "integer")
}

fn variable(id: &str) -> Node {
    name(id).with("type", "integer")
}

fn predicate(op: &str, left: Node, right: Node) -> Node {
    binary(op, left, right).with("type", "boolean")
}

fn comparison(op: &str, code: u32) -> Node {
    let symbol = name("symbol").with("type", "text");
    let bound = text(char::from_u32(code).expect("ASCII bound").to_string()).with("type", "text");
    let order = Node::new("TextCompare")
        .with("arguments", vec![symbol, bound])
        .with("type", "integer");
    predicate(op, order, integer(0))
}

fn matches_atom(pattern: &RegexPattern) -> Node {
    pattern
        .ranges
        .iter()
        .map(|&(lo, hi)| {
            if lo == hi {
                comparison("equal", lo)
            } else {
                predicate(
                    "and",
                    comparison("greaterOrEqual", lo),
                    comparison("lessOrEqual", hi),
                )
            }
        })
        .reduce(|a, b| predicate("or", a, b))
        .expect("nonempty regex atom")
}

fn declare(id: &str, value: Node, mutable: bool) -> Node {
    Node::new("Declaration")
        .with("name", id)
        .with("type", value.str("type").expect("typed initializer"))
        .with("value", value)
        .with("mutable", mutable)
}

fn assign(id: &str, value: Node) -> Node {
    Node::new("Assignment")
        .with("name", id)
        .with("operator", "=")
        .with("value", value)
}

fn definition(id: &str, pattern: &RegexPattern) -> Node {
    let subject = name("subject").with("type", "text");
    let size = Node::new("TextLength")
        .with("arguments", vec![subject.clone()])
        .with("type", "integer");
    let symbol = Node::new("TextItem")
        .with("arguments", vec![subject, variable("cursor")])
        .with("type", "text");
    let mut statements = vec![
        declare("size", size, false),
        declare("run", integer(0), true),
    ];
    // A prefix match stops growing at the first gap. Otherwise run measures
    // the matching suffix, and an unanchored test needs the longest such run.
    let prefix = pattern.start && !pattern.end;
    let anywhere = !pattern.start && !pattern.end;
    let mut condition = matches_atom(pattern);
    if prefix {
        condition = predicate(
            "and",
            condition,
            predicate("equal", variable("run"), variable("cursor")),
        );
    }
    let increment = binary("add", variable("run"), integer(1)).with("type", "integer");
    let mut update = Node::new("If")
        .with("condition", condition)
        .with("then", block(vec![assign("run", increment)]));
    if !prefix {
        update.set("otherwise", block(vec![assign("run", integer(0))]));
    }
    let mut body = vec![declare("symbol", symbol, false), update];
    if anywhere {
        statements.push(declare("longest", integer(0), true));
        body.push(
            Node::new("If")
                .with(
                    "condition",
                    predicate("greater", variable("run"), variable("longest")),
                )
                .with("then", block(vec![assign("longest", variable("run"))])),
        );
    }
    statements.push(
        Node::new("CountingLoop")
            .with("variable", "cursor")
            .with("start", integer(0))
            .with("end", variable("size"))
            .with("body", block(body)),
    );
    let length = variable(if anywhere { "longest" } else { "run" });
    let mut result = predicate("greaterOrEqual", length, integer(pattern.min));
    if pattern.start && pattern.end {
        result = predicate(
            "and",
            result,
            predicate("equal", variable("run"), variable("size")),
        );
        if let Some(max) = pattern.max {
            result = predicate(
                "and",
                result,
                predicate("lessOrEqual", variable("size"), integer(max)),
            );
        }
    }
    statements.push(Node::new("Return").with("value", result));
    Node::new("Function")
        .with("name", id)
        .with(
            "parameters",
            vec![
                Node::new("Parameter")
                    .with("name", "subject")
                    .with("type", "text"),
            ],
        )
        .with("returnType", "boolean")
        .with("comments", Vec::<String>::new())
        .with("body", block(statements))
}

#[derive(Clone)]
enum Binding {
    Helper(String),
    Choice(String),
}

type Bindings = HashMap<String, Binding>;

// A module constant captured by a function is already inlined by the reader.
// Elixir's main/0 would otherwise contain an unused second copy.
fn remove_captured(program: &mut Node, inlined: &HashSet<String>) {
    // A second declaration or inline test can have the same spelling.
    let position = |v: &Node| v.origin.as_ref()?.spans.first().map(|span| span.0);
    let mut names = HashSet::new();
    let mut captures = HashSet::new();
    // After inlining, names in functions belong to their own scopes.
    let Some(main) = program.node("main") else {
        return;
    };
    walk(main, |item| {
        if item.is("Name")
            && let Some(id) = item.str("name")
        {
            names.insert(id.to_owned());
        }
    });
    for function in program.nodes("functions") {
        walk(function, |expr| {
            if expr.is("RegexTest")
                && let Some(receiver) = expr.nodes("arguments").first()
                && receiver.is("RegexLiteral")
                && let Some(start) = position(receiver)
            {
                captures.insert(start);
            }
        });
    }
    if let Some(Value::Node(main)) = program.fields.get_mut("main")
        && let Some(Value::List(items)) = main.fields.get_mut("statements")
    {
        items.retain(|value| {
            let Some(item) = value.as_node() else {
                return true;
            };
            let captured = item.is("Declaration")
                && item.flag("mutable") != Some(true)
                && item.str("name").is_some_and(|id| !names.contains(id))
                && item.node("value").is_some_and(|v| {
                    v.is("RegexLiteral")
                        && (item.str("name").is_some_and(|id| inlined.contains(id))
                            || position(v).is_some_and(|start| captures.contains(&start)))
                });
            !captured
        });
    }
}

fn normalized(id: &str) -> String {
    id.replace('_', "").to_ascii_lowercase()
}

// The running program stores a predicate index for a reassigned binding.
// Passing the subject once also preserves calls with side effects.
fn dispatcher(id: &str, choices: &[String]) -> Node {
    let mut statements = Vec::new();
    for (index, helper) in (0..).zip(choices) {
        let call = Node::new("Call")
            .with("callee", helper.as_str())
            .with("arguments", vec![name("subject").with("type", "text")])
            .with("type", "boolean");
        statements.push(
            Node::new("If")
                .with(
                    "condition",
                    predicate("equal", variable("choice"), integer(index)),
                )
                .with("then", block(vec![Node::new("Return").with("value", call)])),
        );
    }
    let fallback = Node::new("Boolean")
        .with("value", false)
        .with("type", "boolean");
    statements.push(Node::new("Return").with("value", fallback));
    Node::new("Function")
        .with("name", id)
        .with(
            "parameters",
            vec![
                Node::new("Parameter")
                    .with("name", "choice")
                    .with("type", "integer"),
                Node::new("Parameter")
                    .with("name", "subject")
                    .with("type", "text"),
            ],
        )
        .with("returnType", "boolean")
        .with("comments", Vec::<String>::new())
        .with("body", block(statements))
}

#[derive(Default)]
struct Lowering {
    used: HashSet<String>,
    assigned: HashSet<String>,
    dispatch: String,
    choices: Vec<String>,
    indices: HashMap<String, u32>,
    helpers: HashMap<String, String>,
    functions: Vec<Node>,
    serial: usize,
    standalone: bool,
}

impl Lowering {
    fn helper(&mut self, literal: &Node, declared: Option<&str>) -> Result<String, GrammarError> {
        let raw = literal.str("value").unwrap_or_default();
        if let Some(id) = self.helpers.get(raw) {
            return Ok(id.clone());
        }
        let pattern = parse_regex_pattern(raw).map_err(GrammarError::new)?;
        let id = declared
            .filter(|_| self.standalone)
            .map(str::to_owned)
            .unwrap_or_else(|| {
                loop {
                    self.serial += 1;
                    let candidate = format!("regexMatch{}", self.serial);
                    if !self.used.contains(&normalized(&candidate)) {
                        break candidate;
                    }
                }
            });
        self.functions.push(crate::source_origins::inherit(
            definition(&id, &pattern),
            literal,
        ));
        self.helpers.insert(raw.to_owned(), id.clone());
        Ok(id)
    }

    fn statements(
        &mut self,
        items: &mut Vec<Value>,
        mut scope: Bindings,
    ) -> Result<(), GrammarError> {
        for mut item in std::mem::take(items) {
            if let Value::Node(stmt) = &mut item {
                if matches!(stmt.kind.as_str(), "Declaration" | "Assignment")
                    && let Some(id) = stmt.str("name")
                {
                    if let Some(literal) = stmt.node("value").filter(|v| v.is("RegexLiteral")) {
                        let helper = self.helper(literal, Some(id))?;
                        if self.assigned.contains(id) {
                            let index = *self.indices.entry(helper.clone()).or_insert_with(|| {
                                let index =
                                    u32::try_from(self.choices.len()).expect("predicate index");
                                self.choices.push(helper);
                                index
                            });
                            // Python blocks share their enclosing function's local variables.
                            let choice = match scope.get(id) {
                                Some(_) if stmt.is("Declaration") => {
                                    let mut candidate = "regexChoice".to_owned();
                                    while !self.used.insert(normalized(&candidate)) {
                                        candidate.push('X');
                                    }
                                    candidate
                                }
                                Some(Binding::Choice(choice)) => choice.clone(),
                                _ => id.to_owned(),
                            };
                            scope.insert(id.to_owned(), Binding::Choice(choice.clone()));
                            let binding = if stmt.is("Declaration") {
                                declare(&choice, integer(index), true)
                            } else {
                                assign(&choice, integer(index))
                            };
                            items.push(Value::Node(crate::source_origins::inherit(binding, stmt)));
                        } else {
                            scope.insert(id.to_owned(), Binding::Helper(helper));
                        }
                        continue;
                    }
                    scope.remove(id);
                }
                self.replace(stmt, &scope)?;
            }
            items.push(item);
        }
        Ok(())
    }

    fn replace(&mut self, node: &mut Node, scope: &Bindings) -> Result<(), GrammarError> {
        if node.is("Block")
            && let Some(Value::List(items)) = node.fields.get_mut("statements")
        {
            return self.statements(items, scope.clone());
        }
        if node.is("RegexTest") {
            let args = node.nodes("arguments");
            let [receiver, subject] = args.as_slice() else {
                return Err(GrammarError::new("RegexTest expects a pattern and a value"));
            };
            let binding = if receiver.is("RegexLiteral") {
                Binding::Helper(self.helper(receiver, None)?)
            } else {
                receiver
                    .str("name")
                    .and_then(|id| scope.get(id))
                    .cloned()
                    .ok_or_else(|| GrammarError::new("Expected a statically bound regex literal"))?
            };
            let mut value = (*subject).clone();
            self.replace(&mut value, scope)?;
            let (helper, arguments) = match binding {
                Binding::Choice(choice) => (self.dispatch.clone(), vec![variable(&choice), value]),
                Binding::Helper(helper) => (helper, vec![value]),
            };
            node.kind = "Call".into();
            node.set("callee", helper);
            node.set("arguments", arguments);
            node.set("type", "boolean");
            return Ok(());
        }
        if node.is("RegexLiteral")
            || (node.is("Name") && node.str("name").is_some_and(|id| scope.contains_key(id)))
        {
            return Err(GrammarError::new(
                "Unsupported regex value outside a boolean test",
            ));
        }
        for value in node.fields.values_mut() {
            match value {
                Value::Node(child) => self.replace(child, scope)?,
                Value::List(items) => {
                    for item in items {
                        if let Value::Node(child) = item {
                            self.replace(child, scope)?;
                        }
                    }
                }
                _ => {}
            }
        }
        Ok(())
    }
}

pub(crate) fn lower(mut program: Node, target: &str) -> Result<Node, GrammarError> {
    if matches!(target, "javascript" | "typescript") || !program.is("Program") {
        return Ok(program);
    }
    let mut has_regex = false;
    walk(&program, |item| {
        has_regex |= item.is("RegexLiteral") || item.is("RegexTest")
    });
    if !has_regex {
        return Ok(program);
    }
    let inlined = super::regex_operations::check_regex_calls(&mut program, target)?;
    if target == "sql" {
        return Ok(program);
    }
    if target == "elixir" {
        remove_captured(&mut program, &inlined);
        return Ok(program);
    }
    let mut lowering = Lowering {
        dispatch: "regexSelect".into(),
        standalone: program.nodes("functions").is_empty()
            && program
                .node("main")
                .is_some_and(|main| main.nodes("statements").len() == 1),
        ..Lowering::default()
    };
    walk(&program, |item| {
        if item.is("Assignment") && item.node("value").is_some_and(|v| v.is("RegexLiteral")) {
            lowering
                .assigned
                .extend(item.str("name").map(str::to_owned));
        }
        for key in ["name", "callee", "variable"] {
            lowering.used.extend(item.str(key).map(normalized));
        }
    });
    while lowering.used.contains(&normalized(&lowering.dispatch)) {
        lowering.dispatch.push('X');
    }
    let scope = Bindings::new();
    for key in ["functions", "main"] {
        match program.fields.get_mut(key) {
            Some(Value::List(items)) => {
                for item in items {
                    if let Value::Node(function) = item {
                        lowering.replace(function, &scope)?;
                    }
                }
            }
            Some(Value::Node(main)) => lowering.replace(main, &scope)?,
            _ => {}
        }
    }
    if !lowering.choices.is_empty() {
        lowering
            .functions
            .push(dispatcher(&lowering.dispatch, &lowering.choices));
    }
    if let Some(Value::List(items)) = program.fields.get_mut("functions") {
        items.splice(..0, lowering.functions.into_iter().map(Value::Node));
    } else {
        program.set("functions", lowering.functions);
    }
    Ok(program)
}
