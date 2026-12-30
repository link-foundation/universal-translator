//! Structural callable signatures and lexical type constraints.
use std::collections::{BTreeMap, HashMap, HashSet};

use super::tree::{Node, Value, block, rewrite, walk};

pub(crate) fn function_type(parameters: &[String], result: &str) -> String {
    format!("function<{};{result}>", parameters.join(","))
}

pub(crate) fn function_signature(kind: &str) -> Option<(Vec<&str>, &str)> {
    let source = kind.strip_prefix("function<")?.strip_suffix('>')?;
    let mut parameters = Vec::new();
    let mut depth = 0;
    let mut start = 0;
    for (index, character) in source.char_indices() {
        match character {
            ';' if depth == 0 => {
                if index > start {
                    parameters.push(&source[start..index]);
                }
                return Some((parameters, &source[index + 1..]));
            }
            ',' if depth == 0 => {
                parameters.push(&source[start..index]);
                start = index + 1;
            }
            '<' => depth += 1,
            '>' => depth -= 1,
            _ => {}
        }
    }
    None
}

fn local_function(item: &Node, lexical: bool) -> Node {
    let parameters = item.nodes("parameters");
    let hints: Vec<String> = parameters
        .iter()
        .map(|parameter| parameter.str("type").unwrap_or_default().into())
        .collect();
    let body = item.node("body").cloned().unwrap_or_else(|| block(vec![]));
    let expression = if item.str("arrow") == Some("expression") {
        body.nodes("statements")
            .first()
            .and_then(|statement| statement.node("value"))
            .cloned()
    } else {
        None
    };
    let value = Node::new(if expression.is_some() {
        "Lambda"
    } else {
        "BlockLambda"
    })
    .with(
        "parameters",
        parameters
            .iter()
            .filter_map(|p| p.str("name").map(str::to_owned))
            .collect::<Vec<_>>(),
    )
    .with_opt(
        "parameterTypes",
        hints.iter().any(|hint| !hint.is_empty()).then_some(hints),
    )
    .with_opt("returnType", item.str("returnType"))
    .with("body", expression.unwrap_or(body));
    let mut declaration = Node::new("Declaration")
        .with("name", item.str("name").unwrap_or_default())
        .with("value", value)
        .with_opt("localFunction", lexical.then_some(true));
    declaration.origin = item.origin.clone();
    declaration
}

/// Direct-call arrows can use the existing named-function form. File
/// captures stay in the entry scope, where their bindings are declared.
pub(crate) fn lexical_arrows(items: Vec<Node>) -> Vec<Node> {
    let values: HashSet<_> = items
        .iter()
        .filter(|item| item.is("Declaration") || item.str("arrow").is_some())
        .filter_map(|item| item.str("name"))
        .collect();
    let mut local: HashSet<_> = items
        .iter()
        .filter(|item| item.str("arrow").is_none())
        .filter_map(|item| item.str("name"))
        .collect();
    loop {
        let before = local.len();
        for item in &items {
            let Some(name) = item.str("name") else {
                continue;
            };
            if item.str("arrow").is_none() || local.contains(name) {
                continue;
            }
            let parameters: HashSet<_> = item
                .nodes("parameters")
                .iter()
                .filter_map(|parameter| parameter.str("name"))
                .collect();
            let mut captures = false;
            if let Some(body) = item.node("body") {
                walk(body, &mut |part: &Node| {
                    let reference = if part.is("Name") {
                        part.str("name")
                    } else {
                        part.str("callee")
                    };
                    captures |= reference.is_some_and(|word| {
                        values.contains(word)
                            && !parameters.contains(word)
                            && (local.contains(word) || part.is("Name"))
                    });
                });
            }
            if captures {
                local.insert(name);
            }
        }
        if before == local.len() {
            break;
        }
    }
    let lexical: HashSet<String> = local.into_iter().map(str::to_owned).collect();
    items
        .into_iter()
        .map(|mut item| {
            if item.str("arrow").is_some()
                && item.str("name").is_some_and(|name| lexical.contains(name))
            {
                local_function(&item, false)
            } else {
                item.remove("arrow");
                item
            }
        })
        .collect()
}

type Slot = usize;
type ScopeId = usize;
type OwnerId = usize;
type BindingId = usize;
type Identity = *const Node;

#[derive(Clone)]
enum Shape {
    Scalar(String),
    Callable(Vec<Slot>, Slot),
}

#[derive(Default)]
struct Variable {
    parent: Option<Slot>,
    shape: Option<Shape>,
}

#[derive(Default)]
struct Scope {
    parent: Option<ScopeId>,
    owner: Option<OwnerId>,
    names: HashMap<String, BindingId>,
}

#[derive(Default)]
struct Owner {
    parent: Option<OwnerId>,
    captures: Option<BTreeMap<String, BindingId>>,
}

struct Binding {
    slot: Slot,
    owner: Option<OwnerId>,
    named: bool,
    mutable: bool,
}

#[derive(Default)]
struct Types {
    slots: Vec<Variable>,
    scopes: Vec<Scope>,
    owners: Vec<Owner>,
    bindings: Vec<Binding>,
    typed: HashMap<Identity, Slot>,
    implicit_calls: bool,
    calls: HashSet<Identity>,
    references: HashSet<Identity>,
    invocations: HashMap<Identity, Option<Slot>>,
    lambdas: HashMap<Identity, OwnerId>,
    operations: Vec<(String, Slot, Slot, Slot)>,
    arrays: Vec<(Vec<Slot>, Slot)>,
    indexes: Vec<(Slot, Slot)>,
}

impl Types {
    fn slot(&mut self, shape: Option<Shape>) -> Slot {
        let index = self.slots.len();
        self.slots.push(Variable {
            shape,
            parent: None,
        });
        index
    }

    fn scalar(&mut self, name: &str) -> Slot {
        self.slot(Some(Shape::Scalar(name.into())))
    }

    fn read_type(&mut self, name: Option<&str>) -> Slot {
        let Some(name) = name.filter(|name| !name.is_empty()) else {
            return self.slot(None);
        };
        if let Some((parameters, result)) = function_signature(name) {
            let parameters = parameters
                .into_iter()
                .map(|part| self.read_type(Some(part)))
                .collect();
            let result = self.read_type(Some(result));
            self.slot(Some(Shape::Callable(parameters, result)))
        } else {
            self.scalar(name)
        }
    }

    fn root(&self, mut index: Slot) -> Slot {
        while let Some(parent) = self.slots[index].parent {
            index = parent;
        }
        index
    }

    fn shape(&self, index: Slot) -> Option<&Shape> {
        self.slots[self.root(index)].shape.as_ref()
    }

    fn contains(&self, index: Slot, sought: Slot, seen: &mut HashSet<Slot>) -> bool {
        let root = self.root(index);
        if root == sought {
            return true;
        }
        if let Some(Shape::Callable(parameters, result)) = self.shape(root)
            && seen.insert(root)
        {
            return parameters
                .iter()
                .chain([result])
                .any(|part| self.contains(*part, sought, seen));
        }
        false
    }

    fn connect(&mut self, left: Slot, right: Slot) {
        let a = self.root(left);
        let b = self.root(right);
        if a == b {
            return;
        }
        let contains = |from, sought| self.contains(from, sought, &mut HashSet::new());
        match (self.shape(a), self.shape(b)) {
            (
                Some(Shape::Callable(left, left_result)),
                Some(Shape::Callable(right, right_result)),
            ) if left.len() == right.len() && !contains(a, b) && !contains(b, a) => {
                let pairs: Vec<_> = left
                    .iter()
                    .zip(right)
                    .chain([(left_result, right_result)])
                    .map(|(&left, &right)| (left, right))
                    .collect();
                self.slots[b].parent = Some(a);
                for (left, right) in pairs {
                    self.connect(left, right);
                }
            }
            (None, _) if !contains(b, a) => self.slots[a].parent = Some(b),
            (_, None) if !contains(a, b) => self.slots[b].parent = Some(a),
            _ => {}
        }
    }

    fn spelling(&self, slot: Slot) -> String {
        match self.shape(slot) {
            Some(Shape::Callable(parameters, result)) => {
                let parameters = parameters
                    .iter()
                    .map(|part| self.spelling(*part))
                    .collect::<Vec<_>>();
                function_type(&parameters, &self.spelling(*result))
            }
            Some(Shape::Scalar(name)) => name.clone(),
            None => "integer".into(),
        }
    }

    fn scope(&mut self, parent: Option<ScopeId>, own: bool, captures: bool) -> ScopeId {
        let outer = parent.and_then(|scope| self.scopes[scope].owner);
        let owner = if own {
            let index = self.owners.len();
            self.owners.push(Owner {
                parent: outer,
                captures: captures.then(BTreeMap::new),
            });
            Some(index)
        } else {
            outer
        };
        let index = self.scopes.len();
        self.scopes.push(Scope {
            parent,
            owner,
            names: HashMap::new(),
        });
        index
    }

    fn bind(&mut self, scope: ScopeId, name: &str, slot: Slot, named: bool) -> BindingId {
        let index = self.bindings.len();
        self.bindings.push(Binding {
            slot,
            owner: self.scopes[scope].owner,
            named,
            mutable: false,
        });
        self.scopes[scope].names.insert(name.into(), index);
        index
    }

    fn lookup(&mut self, scope: ScopeId, name: &str) -> Option<BindingId> {
        let mut current = Some(scope);
        while let Some(index) = current {
            if let Some(&found) = self.scopes[index].names.get(name) {
                let binding = &self.bindings[found];
                let mut owner = self.scopes[scope].owner;
                while let Some(index) = owner.filter(|owner| Some(*owner) != binding.owner) {
                    let active = &mut self.owners[index];
                    if let Some(captures) = active.captures.as_mut().filter(|_| !binding.named) {
                        captures.insert(name.into(), found);
                    }
                    owner = active.parent;
                }
                return Some(found);
            }
            current = self.scopes[index].parent;
        }
        None
    }

    fn value_of(&mut self, expression: Option<&Node>, scope: ScopeId) -> Slot {
        let Some(expression) = expression else {
            return self.scalar("nothing");
        };
        let output = self.expression(expression, scope);
        self.typed.insert(expression, output);
        output
    }

    fn closure(&mut self, expression: &Node, scope: ScopeId) -> Slot {
        let local = self.scope(Some(scope), true, true);
        self.lambdas
            .insert(expression, self.scopes[local].owner.unwrap());
        let signature = expression.str("type").and_then(function_signature);
        let hints = expression.texts("parameterTypes");
        let parameters = expression
            .texts("parameters")
            .iter()
            .enumerate()
            .map(|(index, name)| {
                let hint = hints
                    .get(index)
                    .map(String::as_str)
                    .filter(|kind| !kind.is_empty());
                let slot =
                    self.read_type(hint.or_else(|| signature.as_ref()?.0.get(index).copied()));
                self.bind(local, name, slot, false);
                slot
            })
            .collect();
        let result = self.read_type(
            expression
                .str("returnType")
                .or_else(|| signature.as_ref().map(|signature| signature.1)),
        );
        if expression.is("Lambda") {
            let value = self.value_of(expression.node("body"), local);
            self.connect(result, value);
        } else if !self.body(expression.node("body"), local, result) {
            let nothing = self.scalar("nothing");
            self.connect(result, nothing);
        }
        self.slot(Some(Shape::Callable(parameters, result)))
    }

    fn call(&mut self, expression: &Node, scope: ScopeId) -> Slot {
        let target = expression
            .str("callee")
            .and_then(|callee| self.lookup(scope, callee));
        let parameters = expression
            .nodes("arguments")
            .into_iter()
            .map(|arg| self.value_of(Some(arg), scope))
            .collect();
        let result = self.read_type(expression.str("type"));
        let named = target.map(|index| &self.bindings[index]);
        if expression.is("Invoke") || named.is_some_and(|binding| !binding.named) {
            self.invocations
                .insert(expression, named.map(|binding| binding.slot));
        }
        let callable = named.map(|binding| binding.slot).or_else(|| {
            expression
                .node("target")
                .map(|value| self.value_of(Some(value), scope))
        });
        if let Some(callable) = callable {
            let signature = self.slot(Some(Shape::Callable(parameters, result)));
            self.connect(callable, signature);
        }
        result
    }

    fn expression(&mut self, expression: &Node, scope: ScopeId) -> Slot {
        match expression.kind.as_str() {
            "AssignmentExpression" => {
                let value = self.value_of(expression.node("value"), scope);
                self.assignment(
                    scope,
                    expression.str("name").unwrap_or_default(),
                    Some(value),
                );
                return value;
            }
            "Update" => {
                let operand = expression.node("operand");
                if let Some(name) = operand
                    .filter(|node| node.is("Name"))
                    .and_then(|node| node.str("name"))
                {
                    self.assignment(scope, name, None);
                }
                return self.value_of(operand, scope);
            }
            "Name" | "FunctionReference" => {
                if let Some(found) = expression
                    .str("name")
                    .and_then(|name| self.lookup(scope, name))
                {
                    let binding = &self.bindings[found];
                    if binding.named {
                        // Only a named function can be called implicitly in Ada.
                        if self.implicit_calls
                            && expression.is("Name")
                            && let Some(Shape::Callable(parameters, result)) =
                                self.shape(binding.slot)
                            && parameters.is_empty()
                        {
                            let result = *result;
                            self.calls.insert(expression);
                            return result;
                        }
                        self.references.insert(expression);
                    }
                    return binding.slot;
                }
            }
            "Lambda" | "BlockLambda" => return self.closure(expression, scope),
            "Call" | "Invoke" => return self.call(expression, scope),
            "Question"
                if expression.str("aspect") == Some("documentation")
                    && expression
                        .node("subject")
                        .is_some_and(|subject| subject.is("Name")) =>
            {
                return self.scalar("text");
            }
            "Query" => {
                self.value_of(expression.node("source"), scope);
                let local = self.scope(Some(scope), false, false);
                let object = self.scalar("object");
                self.bind(
                    local,
                    expression.str("variable").unwrap_or_default(),
                    object,
                    false,
                );
                self.value_of(expression.node("condition"), local);
                self.value_of(expression.node("projection"), local);
                return self.read_type(expression.str("type"));
            }
            "Binary" | "Unary" => {
                let left = self.value_of(
                    expression
                        .node("left")
                        .or_else(|| expression.node("operand")),
                    scope,
                );
                let right = self.value_of(expression.node("right"), scope);
                let operator = expression.str("operator").unwrap_or_default();
                if matches!(
                    operator,
                    "equal"
                        | "notEqual"
                        | "less"
                        | "lessOrEqual"
                        | "greater"
                        | "greaterOrEqual"
                        | "and"
                        | "or"
                        | "not"
                ) {
                    return self.scalar("boolean");
                }
                let result = self.slot(None);
                self.operations.push((operator.into(), left, right, result));
                return result;
            }
            _ => {
                for value in expression.fields.values() {
                    each_node(value, &mut |child| {
                        self.value_of(Some(child), scope);
                    });
                }
            }
        }
        let fixed = match expression.kind.as_str() {
            "Number"
                if expression.str("type") == Some("real")
                    || expression
                        .number("value")
                        .is_some_and(|value| value.fract() != 0.0) =>
            {
                Some("real")
            }
            "Number" | "Length" => Some("integer"),
            "Index" => {
                if let Some(&source) = expression
                    .node("array")
                    .and_then(|array| self.typed.get(&(array as Identity)))
                {
                    let result = self.slot(None);
                    self.indexes.push((source, result));
                    return result;
                }
                Some("integer")
            }
            "Text" | "Interpolation" => Some("text"),
            "Boolean" => Some("boolean"),
            "ArrayLiteral" | "NewArray" => {
                let result = self.read_type(expression.str("type").filter(|name| *name != "array"));
                let items = expression
                    .nodes("elements")
                    .into_iter()
                    .chain(expression.node("fill"))
                    .filter_map(|item| self.typed.get(&(item as Identity)).copied())
                    .collect();
                self.arrays.push((items, result));
                return result;
            }
            "ProcessArguments" => Some("array<text>"),
            "Null" => Some("object"),
            "RecordConstruction" => Some("record-type"),
            "SetLiteral" => Some("set<text>"),
            _ => None,
        }
        .map(str::to_owned);
        self.read_type(fixed.as_deref().or_else(|| expression.str("type")))
    }

    fn assignment(&mut self, scope: ScopeId, name: &str, value: Option<Slot>) {
        if let Some(index) = self.lookup(scope, name) {
            self.bindings[index].mutable = true;
            if let Some(value) = value {
                self.connect(self.bindings[index].slot, value);
            }
        }
    }

    fn statement(&mut self, statement: &Node, scope: ScopeId, result: Slot) -> bool {
        let name = statement.str("name").unwrap_or_default();
        match statement.kind.as_str() {
            "Declaration" => {
                let existing = self.scopes[scope].names.get(name).copied();
                let recursive = statement.flag("localFunction") == Some(true);
                let local = if existing.is_none() && recursive {
                    let slot = self.slot(None);
                    Some(self.bind(scope, name, slot, false))
                } else {
                    existing
                };
                let value = self.value_of(statement.node("value"), scope);
                let index = local.unwrap_or_else(|| {
                    let slot = self.read_type(statement.str("type"));
                    self.bind(scope, name, slot, false)
                });
                let declared = self.bindings[index].slot;
                self.connect(declared, value);
                self.typed.insert(statement, declared);
            }
            "Assignment" => {
                let value = self.value_of(statement.node("value"), scope);
                self.assignment(scope, name, Some(value));
            }
            "IndexAssignment" => {
                self.assignment(scope, name, None);
                self.value_of(statement.node("index"), scope);
                self.value_of(statement.node("value"), scope);
            }
            "Return" => {
                let value = self.value_of(statement.node("value"), scope);
                self.connect(result, value);
                return true;
            }
            _ => {
                let local = self.scope(Some(scope), false, false);
                if let Some(variable) = statement.str("variable") {
                    let kind = self.scalar("integer");
                    self.bind(local, variable, kind, false);
                }
                if statement.is("Catch") && !name.is_empty() {
                    let kind = self.read_type(statement.str("type"));
                    self.bind(local, name, kind, false);
                }
                let mut returned = false;
                for value in statement.fields.values() {
                    each_node(value, &mut |child| match child.kind.as_str() {
                        "Block" => returned |= self.body(Some(child), local, result),
                        "If" | "Catch" => {
                            let inner = self.scope(Some(local), false, false);
                            returned |= self.statement(child, inner, result);
                        }
                        _ => {
                            self.value_of(Some(child), scope);
                        }
                    });
                }
                return returned;
            }
        }
        false
    }

    fn body(&mut self, body: Option<&Node>, outer: ScopeId, result: Slot) -> bool {
        let scope = self.scope(Some(outer), false, false);
        let mut returned = false;
        if let Some(body) = body {
            for statement in body.nodes("statements") {
                returned |= self.statement(statement, scope, result);
            }
        }
        returned
    }

    fn prepare(&mut self, program: &Node) {
        let global = self.scope(None, false, false);
        let functions = program.nodes("functions");
        for item in &functions {
            let parameters = item
                .nodes("parameters")
                .into_iter()
                .map(|parameter| self.read_type(parameter.str("type")))
                .collect();
            let result = self.read_type(item.str("returnType"));
            let slot = self.slot(Some(Shape::Callable(parameters, result)));
            self.bind(global, item.str("name").unwrap_or_default(), slot, true);
            self.typed.insert(*item, slot);
        }
        for item in functions {
            let slot = self.typed[&(item as Identity)];
            let Some(Shape::Callable(parameters, result)) = self.shape(slot).cloned() else {
                continue;
            };
            let scope = self.scope(Some(global), true, false);
            for (parameter, slot) in item.nodes("parameters").iter().zip(parameters) {
                self.bind(
                    scope,
                    parameter.str("name").unwrap_or_default(),
                    slot,
                    false,
                );
            }
            if !self.body(item.node("body"), scope, result) {
                let nothing = self.scalar("nothing");
                self.connect(result, nothing);
            }
        }
        let main = self.scope(Some(global), true, false);
        for parameter in program.nodes("mainParameters") {
            let slot = self.read_type(parameter.str("type"));
            self.bind(main, parameter.str("name").unwrap_or_default(), slot, false);
        }
        let unused = self.slot(None);
        self.body(program.node("main"), main, unused);
        self.resolve_operations();
    }

    fn resolve_elements(&mut self, arrays: &[(Vec<Slot>, Slot)], indexes: &[(Slot, Slot)]) -> bool {
        let mut changed = false;
        for (items, result) in arrays {
            if self.shape(*result).is_some() {
                continue;
            }
            let is = |item: &Slot, kind: &str| matches!(self.shape(*item), Some(Shape::Scalar(name)) if name == kind);
            let kind = if items.iter().any(|item| is(item, "real")) {
                "array<real>"
            } else if !items.is_empty() && items.iter().all(|item| is(item, "text")) {
                "array<text>"
            } else {
                continue;
            };
            let inferred = self.scalar(kind);
            self.connect(*result, inferred);
            changed = true;
        }
        for &(array, result) in indexes {
            if self.shape(result).is_some() {
                continue;
            }
            let Some(Shape::Scalar(kind)) = self.shape(array) else {
                continue;
            };
            let element = kind
                .strip_prefix("array<")
                .or_else(|| kind.strip_prefix("sequence<"))
                .and_then(|name| name.strip_suffix('>'))
                .unwrap_or("integer")
                .to_owned();
            let inferred = self.slot(Some(Shape::Scalar(element)));
            self.connect(result, inferred);
            changed = true;
        }
        changed
    }

    fn resolve_operations(&mut self) {
        let operations = std::mem::take(&mut self.operations);
        let arrays = std::mem::take(&mut self.arrays);
        let indexes = std::mem::take(&mut self.indexes);
        let mut defaulted = false;
        loop {
            let mut changed = self.resolve_elements(&arrays, &indexes);
            for (operator, left, right, result) in &operations {
                let (left, right, result) = (*left, *right, *result);
                if self.shape(result).is_some() {
                    continue;
                }
                let a = self.shape(left);
                let b = self.shape(right);
                let is = |shape: Option<&Shape>, type_name: &str| matches!(shape, Some(Shape::Scalar(name)) if name == type_name);
                let kind = if operator == "add" && (is(a, "text") || is(b, "text")) {
                    "text"
                } else if operator == "realDivide" || is(a, "real") || is(b, "real") {
                    "real"
                } else if a.is_some() && b.is_some() {
                    "integer"
                } else {
                    continue;
                };
                let inferred = self.scalar(kind);
                self.connect(result, inferred);
                changed = true;
            }
            if !changed {
                if defaulted {
                    break;
                }
                // Later callers can supply the element type of an empty literal.
                defaulted = true;
                for (_, result) in &arrays {
                    if self.shape(*result).is_none() {
                        let inferred = self.scalar("array");
                        self.connect(*result, inferred);
                    }
                }
            }
        }
    }

    fn annotate(&self, original: &Node) -> Node {
        let identity: Identity = original;
        fn annotate_value(types: &Types, value: &Value) -> Value {
            match value {
                Value::Node(child) => Value::Node(types.annotate(child)),
                Value::List(values) => Value::List(
                    values
                        .iter()
                        .map(|part| annotate_value(types, part))
                        .collect(),
                ),
                item => item.clone(),
            }
        }
        let mut current = Node {
            kind: original.kind.clone(),
            fields: original
                .fields
                .iter()
                .map(|(key, value)| (key.clone(), annotate_value(self, value)))
                .collect(),
            origin: original.origin.clone(),
            syntax: original.syntax.clone(),
        };
        current.remove("localFunction");
        let slot = self.typed.get(&identity).copied();
        if self.calls.contains(&identity) {
            current.kind = "Call".into();
            let name = current.remove("name").unwrap();
            current.set("callee", name);
            current.set("arguments", Vec::<Node>::new());
        }
        if self.references.contains(&identity) {
            current.kind = "FunctionReference".into();
        }
        if let Some(lookup) = self.invocations.get(&identity) {
            let target = if let Some(target) = current
                .remove("target")
                .and_then(|value| value.as_node().cloned())
            {
                target
            } else {
                Node::new("Name")
                    .with("name", current.str("callee").unwrap_or_default())
                    .with_opt("type", lookup.map(|slot| self.spelling(slot)))
            };
            current.kind = "Invoke".into();
            current.remove("callee");
            current.set("target", target);
            if let Some(slot) = slot {
                current.set("type", self.spelling(slot));
            }
        }
        if let Some(owner) = self.lambdas.get(&identity) {
            current.remove("parameterTypes");
            current.remove("returnType");
            let captures = self.owners[*owner].captures.as_ref().unwrap();
            let mutable = captures
                .iter()
                .filter(|(_, binding)| self.bindings[**binding].mutable)
                .map(|(name, _)| name.clone())
                .collect::<Vec<_>>();
            let callables = captures
                .iter()
                .filter(|(_, binding)| {
                    matches!(
                        self.shape(self.bindings[**binding].slot),
                        Some(Shape::Callable(..))
                    )
                })
                .map(|(name, _)| name.clone())
                .collect::<Vec<_>>();
            if !captures.is_empty() {
                current.set("captures", captures.keys().cloned().collect::<Vec<_>>());
                current.set(
                    "captureTypes",
                    captures
                        .values()
                        .map(|binding| self.spelling(self.bindings[*binding].slot))
                        .collect::<Vec<_>>(),
                );
            }
            if !mutable.is_empty() {
                current.set("mutableCaptures", mutable);
            }
            if !callables.is_empty() {
                current.set("callableCaptures", callables);
            }
        }
        if let Some(slot) = slot
            && let Some(Shape::Callable(parameters, result)) = self.shape(slot)
        {
            if !current.is("Function") {
                current.set("type", self.spelling(slot));
            } else if parameters
                .iter()
                .chain([result])
                .any(|part| matches!(self.shape(*part), Some(Shape::Callable(..))))
            {
                if current.str("returnType").is_none() {
                    current.set("returnType", self.spelling(*result));
                }
                let parameters: Vec<_> = current
                    .node_list("parameters")
                    .into_iter()
                    .zip(parameters)
                    .map(|mut pair| {
                        if pair.0.str("type").is_none() {
                            pair.0.set("type", self.spelling(*pair.1));
                        }
                        pair.0
                    })
                    .collect();
                current.set("parameters", parameters);
            }
        }
        current
    }
}

fn each_node(value: &Value, visit: &mut impl FnMut(&Node)) {
    match value {
        Value::Node(node) => visit(node),
        Value::List(values) => {
            for value in values {
                each_node(value, visit);
            }
        }
        _ => {}
    }
}

pub(crate) fn infer_callables(program: Node, implicit_calls: bool) -> Node {
    let names: HashSet<_> = program
        .nodes("functions")
        .iter()
        .filter_map(|item| item.str("name"))
        .collect();
    let typed = |node: &Node, field| node.str(field).and_then(function_signature).is_some();
    let mut needed = false;
    walk(&program, &mut |item: &Node| {
        needed |= matches!(
            item.kind.as_str(),
            "Lambda" | "BlockLambda" | "Invoke" | "FunctionReference"
        ) || typed(item, "type")
            || (item.is("Name") && names.contains(item.str("name").unwrap_or_default()))
            || (item.is("Block")
                && item
                    .nodes("statements")
                    .iter()
                    .any(|item| item.is("Function")))
            || (item.is("Function")
                && (typed(item, "returnType")
                    || item
                        .nodes("parameters")
                        .iter()
                        .any(|item| typed(item, "type"))));
    });
    if !needed {
        return program;
    }
    let prepared = rewrite(program, |mut item| {
        if item.is("Block") {
            let statements = item
                .node_list("statements")
                .into_iter()
                .map(|statement| {
                    if statement.is("Function") {
                        local_function(&statement, true)
                    } else {
                        statement
                    }
                })
                .collect::<Vec<_>>();
            item.set("statements", statements);
        }
        item
    });
    let mut types = Types {
        implicit_calls,
        ..Types::default()
    };
    types.prepare(&prepared);
    types.annotate(&prepared)
}

// An immediately invoked, parameterless choice can stay an expression in
// languages with lazy conditional values. No statements may be lost.
fn returns_value(item: &Node) -> bool {
    match item.kind.as_str() {
        "Block" => {
            matches!(item.nodes("statements").as_slice(), [statement] if returns_value(statement))
        }
        "If" => {
            item.node("condition").is_some()
                && item.node("then").is_some_and(returns_value)
                && item.node("otherwise").is_some_and(returns_value)
        }
        "Return" => item.node("value").is_some_and(|value| !value.is("Lambda")),
        _ => false,
    }
}

pub(crate) fn conditional_body(target: &Node) -> Option<&Node> {
    if !target.is("BlockLambda") || !target.texts("parameters").is_empty() {
        return None;
    }
    let body = target.node("body")?;
    let branch = body.nodes("statements").into_iter().next()?;
    (branch.is("If") && returns_value(body)).then_some(branch)
}

pub(crate) fn conditional_invocation(item: &Node) -> Option<&Node> {
    if !item.is("Invoke") || !item.nodes("arguments").is_empty() {
        return None;
    }
    conditional_body(item.node("target")?)
}

pub(crate) fn only_conditional_closures(program: &Node) -> bool {
    let mut remaining = 0;
    walk(program, |item| {
        if item.is("BlockLambda") {
            remaining += 1;
        } else if conditional_invocation(item).is_some() {
            remaining -= 1;
        }
    });
    remaining == 0
}

// An immediate choice needs no stored function value. A named function
// may itself have a signature, but its parameters and result must be data.
pub(crate) fn only_conditional_values(program: &Node) -> bool {
    let typed = |node: &Node, field| node.str(field).and_then(function_signature).is_some();
    let mut choices = 0;
    let mut other = false;
    walk(program, |item| match item.kind.as_str() {
        "Invoke" => {
            choices += 1;
            other |= conditional_invocation(item).is_none()
                || !matches!(
                    item.str("type"),
                    Some("integer" | "real" | "boolean" | "text")
                );
        }
        "Function" => {
            other |= typed(item, "returnType")
                || item
                    .nodes("parameters")
                    .iter()
                    .any(|item| typed(item, "type"));
        }
        "BlockLambda" => {}
        "Lambda" | "FunctionReference" => other = true,
        _ => other |= typed(item, "type") || typed(item, "castType"),
    });
    choices > 0 && !other && only_conditional_closures(program)
}

/// C, Ada and Pascal can pass named scalar callbacks without an environment.
/// Count direct argument uses to exclude references stored or returned.
pub(crate) fn only_function_arguments(program: &Node, workers_only: bool) -> bool {
    let functions: HashMap<_, _> = program
        .nodes("functions")
        .into_iter()
        .filter_map(|f| Some((f.str("name")?, f)))
        .collect();
    let scalar = |kind: &str| matches!(kind, "integer" | "real" | "boolean");
    let simple = |item: &Node| {
        item.str("type")
            .and_then(function_signature)
            .is_some_and(|(params, result)| {
                (result == "nothing" || scalar(result)) && params.into_iter().all(scalar)
            })
    };
    let typed = |item: &Node| item.str("type").and_then(function_signature).is_some();
    let mut references = 0;
    let mut passed = 0;
    let mut valid = true;
    walk(program, |item| match item.kind.as_str() {
        "Function" => {
            valid &= item
                .str("returnType")
                .and_then(function_signature)
                .is_none()
                && item
                    .nodes("parameters")
                    .iter()
                    .all(|p| !typed(p) || simple(p));
        }
        "ThreadStart"
            if item
                .nodes("arguments")
                .first()
                .is_some_and(|n| n.is("FunctionReference")) =>
        {
            passed += 1;
        }
        "Call" if !workers_only => {
            if let Some(function) = item.str("callee").and_then(|id| functions.get(id)) {
                for (value, param) in item
                    .nodes("arguments")
                    .into_iter()
                    .zip(function.nodes("parameters"))
                {
                    if value.is("FunctionReference") && value.str("type") == param.str("type") {
                        passed += 1;
                    }
                }
            }
        }
        "FunctionReference" => {
            references += 1;
            valid &= simple(item);
        }
        "Invoke" => {
            valid &= item
                .node("target")
                .is_some_and(|target| target.is("Name") && simple(target));
        }
        "Lambda" | "BlockLambda" => valid = false,
        _ => {
            valid &= item.str("castType").and_then(function_signature).is_none()
                && (item.is("Name") || item.is("Parameter") || !typed(item));
        }
    });
    valid && references > 0 && passed == references
}
