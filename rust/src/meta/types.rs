//! Type inference for the meta language. Statically typed targets need a
//! type for every variable, parameter and result; untyped sources do not
//! write them down, so the types are derived from literals, operators,
//! declarations and call sites. Meta types: integer, real, text, boolean,
//! nothing, and array (a fixed-length array of integers). A variable that
//! is given a real after an integer start is a real variable.

use std::cell::OnceCell;
use std::collections::{HashMap, HashSet};
use std::rc::Rc;

use super::callables::{function_signature, infer_callables};
use super::collections::{OPERATIONS, receiver_name};
use super::language_id::split_version;
use super::library_members::{LibrarySource, library_source};
use super::tree::{Node, Value, binary, name, number, offset, walk};

#[derive(Clone, Default)]
struct Scope {
    types: HashMap<String, String>,
    native_byte_text: bool,
    member_language: Option<Rc<str>>,
    library_source: Rc<LibrarySource>,
    // Child scopes share the sort of a collection from the enclosing scope.
    elements: HashMap<String, Rc<OnceCell<String>>>,
}

impl Scope {
    fn get(&self, name: &str) -> Option<&String> {
        self.types.get(name)
    }

    fn insert(&mut self, name: String, kind: String) {
        if matches!(kind.as_str(), "map" | "stack" | "queue") {
            self.elements.insert(name.clone(), Rc::default());
        } else {
            self.elements.remove(&name);
        }
        self.types.insert(name, kind);
    }

    fn remove(&mut self, name: &str) {
        self.types.remove(name);
        self.elements.remove(name);
    }

    fn collection_element(&self, expression: &Node) -> Option<&OnceCell<String>> {
        self.elements
            .get(receiver_name(expression)?)
            .map(Rc::as_ref)
    }
}

impl FromIterator<(String, String)> for Scope {
    fn from_iter<T: IntoIterator<Item = (String, String)>>(items: T) -> Self {
        let mut scope = Self::default();
        for (name, kind) in items {
            scope.insert(name, kind);
        }
        scope
    }
}

/// What is known about a function: its parameter types and result type.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
struct Signature {
    parameters: Vec<Option<String>>,
    declared_parameters: Vec<Option<String>>,
    return_type: Option<String>,
    /// The result type the source writes down.
    declared: Option<String>,
}

type Signatures = HashMap<String, Signature>;

fn is_comparison(operator: &str) -> bool {
    matches!(
        operator,
        "equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual" | "and" | "or"
    )
}

fn expression_type(expression: &Node, scope: &Scope, signatures: &Signatures) -> Option<String> {
    if let Some(result) = super::io::result(&expression.kind) {
        return Some(result.into());
    }
    if let Some(operation) = super::runtime_operations::operation(&expression.kind) {
        return Some(operation.result.to_owned());
    }
    match expression.kind.as_str() {
        "Number" => Some(number_type(expression).into()),
        "RecordConstruction" => Some("record-type".into()),
        "RecordFieldRead" => expression.str("type").map(str::to_owned),
        "ObjectConstruction" | "ObjectSelf" => Some("class-instance".into()),
        "ObjectFieldRead" | "MethodCall" => {
            let member = expression.str("property")?;
            let kind = if expression.is("ObjectFieldRead") {
                "field"
            } else {
                "method"
            };
            signatures
                .get(&format!(".{kind}.{member}"))?
                .return_type
                .clone()
        }
        "Text" | "Interpolation" | "CppCharacterConcat" => Some("text".into()),
        "Boolean" | "RegexTest" => Some("boolean".into()),
        "RegexLiteral" => Some("object".into()),
        "Null" | "SqlBinary" | "SqlUnary" | "SqlBetween" | "SqlIn" => Some("object".into()),
        "SqlTruth" => Some("boolean".into()),
        "Question" if matches!(expression.str("aspect"), Some("documentation" | "source")) => {
            Some("text".into())
        }
        "Name" => scope.get(expression.str("name")?).cloned(),
        "AssignmentExpression" | "ExpressionSequence" => expression
            .node("value")
            .and_then(|v| expression_type(v, scope, signatures)),
        "Query" => {
            let local = query_scope(expression, scope, signatures);
            let element = expression
                .node("projection")
                .and_then(|p| expression_type(p, &local, signatures))
                .unwrap_or_else(|| "object".into());
            let container = if expression.flag("eager").unwrap_or(true) {
                "array"
            } else {
                "sequence"
            };
            Some(format!("{container}<{element}>"))
        }
        "Unary" => Some(if expression.str("operator") == Some("not") {
            "boolean".into()
        } else if expression
            .node("operand")
            .and_then(|operand| expression_type(operand, scope, signatures))
            .as_deref()
            == Some("real")
        {
            "real".into()
        } else {
            "integer".into()
        }),
        "Binary" => {
            let operator = expression.str("operator").unwrap_or_default();
            if operator == "concatenate" {
                return Some("text".into());
            }
            if is_comparison(operator) {
                return Some("boolean".into());
            }
            let side = |key: &str| {
                expression
                    .node(key)
                    .and_then(|node| expression_type(node, scope, signatures))
            };
            let (left, right) = (side("left"), side("right"));
            let is_text = |value: &Option<String>| value.as_deref() == Some("text");
            let is_real = |value: &Option<String>| value.as_deref() == Some("real");
            let repeat_count =
                |value: &Option<String>| matches!(value.as_deref(), Some("integer" | "boolean"));
            let repetition = scope
                .member_language
                .as_deref()
                .is_some_and(|language| split_version(language).0 == "python")
                && operator == "multiply"
                && ((is_text(&left) && repeat_count(&right))
                    || (is_text(&right) && repeat_count(&left)));
            if (operator == "add" && (is_text(&left) || is_text(&right))) || repetition {
                Some("text".into())
            } else if operator == "realDivide"
                || is_real(&left)
                || is_real(&right)
                || (operator == "power"
                    && expression.node("right").is_some_and(|right| {
                        !right.is("Number")
                            || right.number("value").is_some_and(|value| value < 0.0)
                            || right
                                .str("value")
                                .is_some_and(|digits| digits.starts_with('-'))
                    }))
            {
                Some("real".into())
            } else {
                Some("integer".into())
            }
        }
        "Invoke" => expression
            .node("target")
            .and_then(|target| target.str("type"))
            .and_then(function_signature)
            .map(|signature| signature.1)
            .or_else(|| expression.str("type"))
            .map(str::to_owned),
        "FunctionReference" | "Lambda" | "BlockLambda" => expression.str("type").map(str::to_owned),
        "AbsoluteValue" => expression
            .nodes("arguments")
            .first()
            .and_then(|value| expression_type(value, scope, signatures)),
        "Call" => signatures
            .get(expression.str("callee")?)
            .and_then(|signature| signature.return_type.clone()),
        "CollectionCall" => {
            let result = &OPERATIONS.get(expression.str("operation")?)?.result;
            if result == "element" {
                scope
                    .collection_element(expression)
                    .and_then(OnceCell::get)
                    .cloned()
                    .or_else(|| expression.str("type").map(str::to_owned))
            } else {
                Some(result.clone())
            }
        }
        "ArrayLiteral" => {
            let elements = expression.nodes("elements");
            let kind = if expression.str("type") == Some("array<real>")
                || elements
                    .iter()
                    .any(|item| expression_type(item, scope, signatures).as_deref() == Some("real"))
            {
                "array<real>"
            } else if expression.str("type") == Some("array<text>")
                || (!elements.is_empty()
                    && elements.iter().all(|item| {
                        expression_type(item, scope, signatures).as_deref() == Some("text")
                    }))
            {
                "array<text>"
            } else {
                "array"
            };
            Some(kind.into())
        }
        "NewArray" => {
            let fill = expression
                .node("fill")
                .and_then(|item| expression_type(item, scope, signatures));
            let kind = match (expression.str("type"), fill.as_deref()) {
                (Some("array<real>"), _) | (_, Some("real")) => "array<real>",
                (Some("array<text>"), _) | (_, Some("text")) => "array<text>",
                _ => "array",
            };
            Some(kind.into())
        }
        "Length" => Some("integer".into()),
        "ProcessArguments" => Some("array<text>".into()),
        "SetLiteral" => Some("set<text>".into()),
        "SetInsert" => expression
            .node("collection")
            .and_then(|c| expression_type(c, scope, signatures)),
        "Update" => expression
            .node("operand")
            .and_then(|o| expression_type(o, scope, signatures))
            .or_else(|| Some("integer".into())),
        "Index" => Some(
            expression
                .node("array")
                .and_then(|a| expression_type(a, scope, signatures))
                .and_then(|kind| {
                    if kind == "text" && !scope.native_byte_text {
                        Some(kind)
                    } else {
                        collection_element(&kind).map(str::to_owned)
                    }
                })
                .unwrap_or_else(|| "integer".into()),
        ),
        _ => None,
    }
}

fn query_scope(expression: &Node, scope: &Scope, signatures: &Signatures) -> Scope {
    let source = expression
        .node("source")
        .and_then(|s| expression_type(s, scope, signatures));
    let element = source
        .as_deref()
        .and_then(|s| {
            s.strip_prefix("array<")
                .or_else(|| s.strip_prefix("sequence<"))
        })
        .and_then(|s| s.strip_suffix('>'));
    let mut local = scope.clone();
    local.insert(
        expression.str("variable").unwrap_or_default().into(),
        element
            .unwrap_or(if source.as_deref() == Some("array") {
                "integer"
            } else {
                "object"
            })
            .into(),
    );
    local
}

pub(super) fn collection_element(kind: &str) -> Option<&str> {
    kind.strip_prefix("array<")
        .or_else(|| kind.strip_prefix("sequence<"))
        .or_else(|| kind.strip_prefix("set<"))
        .and_then(|k| k.strip_suffix('>'))
}

fn number_type(expression: &Node) -> &'static str {
    let value = expression.number("value").unwrap_or(0.0);
    if expression.str("type") == Some("real") || value.fract() != 0.0 {
        "real"
    } else {
        "integer"
    }
}

/// A division with a real operand is a true division (C's `7.0 / 2`).
fn annotate(mut expression: Node, scope: &Scope, signatures: &Signatures) -> Node {
    fn child(value: Value, scope: &Scope, signatures: &Signatures) -> Value {
        match value {
            Value::Node(node) => Value::Node(annotate(node, scope, signatures)),
            Value::List(items) => Value::List(
                items
                    .into_iter()
                    .map(|item| child(item, scope, signatures))
                    .collect(),
            ),
            other => other,
        }
    }
    // Only the call site establishes that this untyped MATLAB parameter is
    // a vector. Its parenthesized argument is a one-based subscript.
    if scope.member_language.as_deref() == Some("matlab")
        && expression.is("Call")
        && let Some(callee) = expression.str("callee")
        && scope
            .get(callee)
            .is_some_and(|kind| kind.starts_with("array"))
        && let [argument] = expression.nodes("arguments").as_slice()
    {
        let mut indexed = Node::new("Index")
            .with("array", name(callee))
            .with("index", offset((*argument).clone(), -1));
        indexed.origin = expression.origin;
        expression = indexed;
    }
    let local = if expression.is("Query") {
        Some(query_scope(&expression, scope, signatures))
    } else if expression.is("Lambda") || expression.is("BlockLambda") {
        let mut local = scope.clone();
        let signature = expression.str("type").and_then(function_signature);
        for (index, parameter) in expression.texts("parameters").into_iter().enumerate() {
            if let Some(kind) = signature
                .as_ref()
                .and_then(|signature| signature.0.get(index))
            {
                local.insert(parameter, (*kind).into());
            } else {
                local.remove(&parameter);
            }
        }
        if expression.is("BlockLambda") {
            let mut returns = Vec::new();
            let mut reals = Reals::default();
            let body = expression
                .node("body")
                .cloned()
                .unwrap_or_else(|| Node::new("Block"));
            let body = Context {
                owner: None,
                signatures,
                returns: &mut returns,
                reals: &mut reals,
            }
            .block(body, &local);
            return expression.with("body", body);
        }
        Some(local)
    } else {
        None
    };
    let local = local.as_ref().unwrap_or(scope);
    expression.fields = std::mem::take(&mut expression.fields)
        .into_iter()
        .map(|(key, value)| {
            let value = child(
                value,
                if key == "source" { scope } else { local },
                signatures,
            );
            (key, value)
        })
        .collect();
    if let Some(language) = &scope.member_language
        && let Some(mut resolved) = super::library_members::resolve_expression(
            &expression,
            language,
            |value| {
                value
                    .str("type")
                    .map(str::to_owned)
                    .or_else(|| expression_type(value, scope, signatures))
            },
            |word| scope.get(word).is_some() || signatures.contains_key(word),
            &scope.library_source,
        )
    {
        resolved.origin = expression.origin;
        expression = resolved;
    }
    if expression.is("Call")
        && let Some(signature) = expression
            .str("callee")
            .and_then(|name| signatures.get(name))
        && signature
            .parameters
            .iter()
            .any(|kind| matches!(kind.as_deref(), Some("array<real>" | "array<text>")))
    {
        let arguments = expression
            .node_list("arguments")
            .into_iter()
            .enumerate()
            .map(|(index, argument)| {
                match signature.parameters.get(index).and_then(Option::as_deref) {
                    Some("array<real>")
                        if matches!(argument.kind.as_str(), "ArrayLiteral" | "NewArray") =>
                    {
                        real_array(argument)
                    }
                    Some("array<text>")
                        if argument.is("ArrayLiteral") && argument.nodes("elements").is_empty() =>
                    {
                        argument.with("type", "array<text>")
                    }
                    _ => argument,
                }
            })
            .collect::<Vec<_>>();
        expression.set("arguments", arguments);
    }
    let slash_division = expression.flag("slashDivision").unwrap_or(false);
    expression.remove("slashDivision");
    let current = expression;
    match expression_type(&current, scope, signatures) {
        Some(kind) => {
            let divides = current.is("Binary")
                && (current.str("operator") == Some("divide")
                    || (current.str("operator") == Some("floorDivide") && slash_division));
            let real = kind == "real";
            let typed = if kind == "array<real>" {
                real_array(current)
            } else {
                current.with("type", kind)
            };
            if divides && real {
                typed.with("operator", "realDivide")
            } else {
                typed
            }
        }
        None => current,
    }
}

fn real_array(mut array: Node) -> Node {
    if array.is("ArrayLiteral") {
        let elements = array
            .node_list("elements")
            .into_iter()
            .map(|item| {
                if item.is("Number") {
                    item.with("type", "real")
                } else {
                    item
                }
            })
            .collect::<Vec<_>>();
        array.set("elements", elements);
    } else if array.is("NewArray") {
        promote_literal(&mut array, "fill");
    }
    array.with("type", "array<real>")
}

fn promote_literal(statement: &mut Node, field: &str) {
    if statement
        .node(field)
        .is_some_and(|value| value.is("Number"))
        && let Some(Value::Node(value)) = statement.fields.remove(field)
    {
        statement.set(field, value.with("type", "real"));
    }
}

/// An integer literal stored in a real variable is a real literal (0 is 0.0).
fn stored(statement: &mut Node, kind: Option<&str>) {
    if kind == Some("real") {
        promote_literal(statement, "value");
    } else if kind == Some("array<text>")
        && statement
            .node("value")
            .is_some_and(|value| value.is("ArrayLiteral") && value.nodes("elements").is_empty())
        && let Some(Value::Node(value)) = statement.fields.remove("value")
    {
        statement.set("value", value.with("type", "array<text>"));
    } else if kind == Some("array<real>")
        && statement
            .node("value")
            .is_some_and(|value| matches!(value.kind.as_str(), "ArrayLiteral" | "NewArray"))
        && let Some(Value::Node(value)) = statement.fields.remove("value")
    {
        statement.set("value", real_array(value));
    }
}

/// Explicit and shadowed names cannot be promoted by name across the body.
fn declared_names(body: &Node) -> HashSet<String> {
    let mut names = HashSet::new();
    let mut seen = HashSet::new();
    walk(body, |current| {
        if current.is("Declaration")
            && let Some(name) = current.str("name")
            && (!seen.insert(name.to_owned()) || current.str("type").is_some())
        {
            names.insert(name.to_owned());
        }
    });
    names
}

/// The result type of a function: the declared one, otherwise the type of
/// its returned values, a real where one of them is real.
fn return_type(signature: &Signature, returns: Vec<String>) -> Option<String> {
    if signature.declared.is_some() {
        return signature.declared.clone();
    }
    let values: Vec<String> = returns
        .into_iter()
        .filter(|kind| kind != "nothing")
        .collect();
    if values.iter().any(|kind| kind == "real") {
        return Some("real".into());
    }
    values
        .into_iter()
        .next()
        .or_else(|| signature.return_type.clone())
}

/// The variables of a function (or of main) that are given a real, and the
/// ones whose type the source writes down.
#[derive(Default)]
struct Reals {
    promoted: HashMap<String, &'static str>,
    declared: HashSet<String>,
}

fn known(kind: Option<&str>) -> Option<String> {
    kind.map(str::to_owned)
}

// Empty literals carry no element evidence. Feed a consistent append
// sort back into the next inference pass, including writes inside loops.
fn infer_appends(body: &Node, typed: &[Node], reals: &mut Reals) {
    let mut candidates = HashMap::new();
    for declaration in body.nodes("statements") {
        if declaration.is("Declaration")
            && declaration.str("type").is_none()
            && declaration
                .node("value")
                .is_some_and(|v| v.is("ArrayLiteral") && v.nodes("elements").is_empty())
            && let Some(name) = declaration.str("name")
            && !reals.declared.contains(name)
        {
            candidates.insert(name, HashSet::new());
        }
    }
    if candidates.is_empty() {
        return;
    }
    for statement in typed {
        walk(statement, |item| {
            if item.is("Assignment")
                && let Some(name) = item.str("name")
            {
                candidates.remove(name);
            }
            if item.is("ArrayAppend")
                && let Some(name) = item
                    .node("array")
                    .filter(|a| a.is("Name"))
                    .and_then(|a| a.str("name"))
                && let Some(types) = candidates.get_mut(name)
            {
                // Reading the same list only repeats the provisional type.
                if item.node("value").is_some_and(|v| {
                    v.is("Index")
                        && v.node("array")
                            .is_some_and(|a| a.is("Name") && a.str("name") == Some(name))
                }) {
                    return;
                }
                types.insert(
                    item.node("value")
                        .and_then(|v| v.str("type"))
                        .unwrap_or_default()
                        .to_owned(),
                );
            }
        });
    }
    for (name, types) in candidates {
        if types.len() == 1 && types.contains("text") {
            reals.promoted.insert(name.to_owned(), "array<text>");
        } else if types.contains("real")
            && types
                .iter()
                .all(|t| matches!(t.as_str(), "integer" | "real"))
        {
            reals.promoted.insert(name.to_owned(), "array<real>");
        }
    }
}

struct Context<'a> {
    owner: Option<&'a str>,
    signatures: &'a Signatures,
    returns: &'a mut Vec<String>,
    reals: &'a mut Reals,
}

// In a for loop a copied numeric slice iterator yields values in the
// same order as `for &item in &values`. Keep other uses of iterators lazy.
fn copied_iteration(value: &Node, scope: &Scope) -> Option<Node> {
    if !value.is("Call")
        || value.str("callee") != Some(".copied")
        || split_version(scope.member_language.as_deref()?).0 != "rust"
    {
        return None;
    }
    let args = value.nodes("arguments");
    let [iter] = args.as_slice() else {
        return None;
    };
    if !iter.is("Call") || !iter.nodes("arguments").is_empty() {
        return None;
    }
    let receiver = iter.str("callee")?.strip_suffix(".iter")?;
    if !matches!(scope.get(receiver)?.as_str(), "array" | "array<real>") {
        return None;
    }
    let mut array = name(receiver);
    array.origin.clone_from(&value.origin);
    Some(array)
}

// A caller can supply a real start or bound after parsing. Reinstate the
// comparison and unit update before assigning a type to the loop variable.
fn real_counter(statement: &Node, scope: &Scope, signatures: &Signatures) -> Option<[Node; 2]> {
    if !statement.is("CountingLoop") || statement.node("step").is_some() {
        return None;
    }
    let start = statement.node("start")?;
    let end = statement.node("end")?;
    if ![start, end]
        .iter()
        .any(|bound| expression_type(bound, scope, signatures).as_deref() == Some("real"))
    {
        return None;
    }
    let variable = statement.str("variable")?;
    let update = Node::new("Assignment")
        .with("name", variable)
        .with("operator", "=")
        .with("value", binary("add", name(variable), number(1.0)));
    let mut body = statement.node("body")?.clone();
    super::loop_control::update_before_continue(&mut body, &update);
    let mut statements = body.node_list("statements");
    if !statements.last().is_some_and(|last| last.is("LoopControl")) {
        statements.push(update);
    }
    let condition = if statement.flag("inclusive") == Some(true) {
        binary("lessOrEqual", name(variable), offset(end.clone(), -1))
    } else {
        binary("less", name(variable), end.clone())
    };
    let mut init = Node::new("Declaration")
        .with("name", variable)
        .with("value", start.clone())
        .with("mutable", true);
    let mut looped = Node::new("While")
        .with("condition", condition)
        .with("body", body.with("statements", statements));
    init.origin.clone_from(&statement.origin);
    looped.origin.clone_from(&statement.origin);
    Some([init, looped])
}

impl Context<'_> {
    fn typed(&self, node: &mut Node, key: &str, scope: &Scope) {
        if let Some(Value::Node(expression)) = node.fields.remove(key) {
            node.set(key, annotate(expression, scope, self.signatures));
        }
    }

    fn block(&mut self, body: Node, scope: &Scope) -> Node {
        let mut local = scope.clone();
        let mut statements = Vec::new();
        for statement in body.node_list("statements") {
            if let Some(parts) = real_counter(&statement, &local, self.signatures) {
                for part in parts {
                    statements.push(self.statement(part, &mut local));
                }
            } else {
                statements.push(self.statement(statement, &mut local));
            }
        }
        infer_appends(&body, &statements, self.reals);
        body.with("statements", statements)
    }

    fn block_field(&mut self, node: &mut Node, key: &str, scope: &Scope) {
        if let Some(Value::Node(body)) = node.fields.remove(key) {
            let typed = self.block(body, scope);
            node.set(key, typed);
        }
    }

    fn statement(&mut self, mut statement: Node, scope: &mut Scope) -> Node {
        match statement.kind.as_str() {
            "Declaration" => {
                self.typed(&mut statement, "value", scope);
                let value_type = statement.node("value").and_then(|value| value.str("type"));
                let declared = statement.str("type");
                let kind = if declared == Some("array")
                    && matches!(value_type, Some("array<real>" | "array<text>"))
                {
                    known(value_type)
                } else {
                    known(declared).or_else(|| known(value_type))
                }
                .unwrap_or_else(|| "integer".into());
                let name = statement.str("name").unwrap_or_default().to_owned();
                let kind = self
                    .reals
                    .promoted
                    .get(&name)
                    .filter(|_| !self.reals.declared.contains(&name))
                    .map_or(kind, |promoted| (*promoted).into());
                stored(&mut statement, Some(&kind));
                if statement.str("name").is_some() {
                    scope.insert(name, kind.clone());
                }
                statement.with("type", kind)
            }
            "Assignment" => {
                self.typed(&mut statement, "value", scope);
                let name = statement.str("name").unwrap_or_default().to_owned();
                let stored_type = scope.get(&name).map(String::as_str);
                let value_type = statement.node("value").and_then(|value| value.str("type"));
                match (stored_type, value_type) {
                    (Some("integer"), Some("real")) => {
                        self.reals.promoted.insert(name, "real");
                    }
                    (Some("array"), Some("array<real>")) => {
                        self.reals.promoted.insert(name, "array<real>");
                    }
                    _ => {}
                }
                stored(&mut statement, stored_type);
                statement
            }
            "Print" | "PrintError" | "Throw" => {
                self.typed(&mut statement, "value", scope);
                statement
            }
            "IndexAssignment" => {
                self.typed(&mut statement, "index", scope);
                self.typed(&mut statement, "value", scope);
                let kind = statement
                    .str("name")
                    .and_then(|name| scope.get(name))
                    .map(String::as_str);
                if kind == Some("array<text>") {
                    statement.set("type", "text");
                } else if kind == Some("array<real>") {
                    statement.set("type", "real");
                    promote_literal(&mut statement, "value");
                } else if kind == Some("array")
                    && statement.node("value").and_then(|value| value.str("type")) == Some("real")
                    && let Some(name) = statement.str("name")
                {
                    self.reals.promoted.insert(name.to_owned(), "array<real>");
                }
                statement
            }
            "ArrayAppend" | "RecordFieldWrite" | "ObjectFieldWrite" => {
                let target = if statement.is("ArrayAppend") {
                    "array"
                } else {
                    "object"
                };
                self.typed(&mut statement, target, scope);
                self.typed(&mut statement, "value", scope);
                statement
            }
            "Evaluate" => {
                self.typed(&mut statement, "expression", scope);
                if let Some(expression) = statement
                    .node("expression")
                    .filter(|expr| expr.is("CollectionCall"))
                    && let Some(binding) = scope.collection_element(expression)
                    && let Some(op) = expression
                        .str("operation")
                        .and_then(|op| OPERATIONS.get(op))
                    && let Some(kind) = op.stores.and_then(|index| {
                        expression
                            .nodes("arguments")
                            .get(index)
                            .and_then(|value| value.str("type"))
                    })
                {
                    binding.get_or_init(|| kind.to_owned());
                }
                statement
            }
            "Return" => {
                self.typed(&mut statement, "value", scope);
                // A direct self-call would feed the previous round's provisional
                // result back into inference before reading the base case.
                let value = statement.node("value");
                if !value.is_some_and(|item| item.is("Call") && item.str("callee") == self.owner) {
                    let kind = value.and_then(|item| item.str("type")).unwrap_or("nothing");
                    self.returns.push(kind.to_owned());
                }
                statement
            }
            "If" => {
                self.typed(&mut statement, "condition", scope);
                self.block_field(&mut statement, "then", scope);
                match statement.fields.remove("otherwise") {
                    Some(Value::Node(otherwise)) if otherwise.is("If") => {
                        let typed = self.statement(otherwise, scope);
                        statement.set("otherwise", typed);
                    }
                    Some(Value::Node(otherwise)) => {
                        let typed = self.block(otherwise, scope);
                        statement.set("otherwise", typed);
                    }
                    Some(other) => {
                        statement.fields.insert("otherwise".into(), other);
                    }
                    None => {}
                }
                statement
            }
            "Try" => {
                self.block_field(&mut statement, "body", scope);
                let handlers: Vec<Node> = statement
                    .node_list("handlers")
                    .into_iter()
                    .map(|mut handler| {
                        let mut inner = scope.clone();
                        if let Some(name) = handler.str("name") {
                            inner.insert(
                                name.to_owned(),
                                handler.str("type").unwrap_or("integer").to_owned(),
                            );
                        }
                        self.block_field(&mut handler, "body", &inner);
                        handler
                    })
                    .collect();
                statement.set("handlers", handlers);
                self.block_field(&mut statement, "success", scope);
                self.block_field(&mut statement, "finalizer", scope);
                statement
            }
            "While" => {
                self.typed(&mut statement, "condition", scope);
                self.block_field(&mut statement, "body", scope);
                statement
            }
            "CountingLoop" => {
                statement.fields.remove("inclusive");
                let mut inner = scope.clone();
                if let Some(variable) = statement.str("variable") {
                    inner.insert(variable.to_owned(), "integer".into());
                }
                self.typed(&mut statement, "start", scope);
                self.typed(&mut statement, "end", scope);
                self.typed(&mut statement, "step", scope);
                self.block_field(&mut statement, "body", &inner);
                statement
            }
            "ForEach" => {
                let mut inner = scope.clone();
                if let Some(array) = statement
                    .node("array")
                    .and_then(|value| copied_iteration(value, scope))
                {
                    statement.set("array", array);
                }
                self.typed(&mut statement, "array", scope);
                if !scope.native_byte_text
                    && let Some(array) = statement.node("array")
                    && array.str("type") == Some("text")
                    && let Some(chars) = super::runtime_operations::operation("TextCharacters")
                        .and_then(|op| op.expression(vec![array.clone()]))
                {
                    statement.set("array", chars);
                }
                let kind = statement
                    .node("array")
                    .and_then(|a| a.str("type"))
                    .and_then(collection_element)
                    .unwrap_or("integer")
                    .to_owned();
                if let Some(variable) = statement.str("variable") {
                    inner.insert(variable.to_owned(), kind.clone());
                }
                statement.set("type", kind);
                self.block_field(&mut statement, "body", &inner);
                statement
            }
            _ => statement,
        }
    }
}

/// The node fields of each kind, in the order the parser creates them; the
/// first call site that tells a parameter type wins, so the order matters.
fn child_order(kind: &str) -> &'static [&'static str] {
    match kind {
        "Program" => &["functions", "main"],
        "Function" => &["parameters", "body"],
        "If" => &["condition", "then", "otherwise"],
        "CountingLoop" => &["start", "end", "step", "body"],
        "ForEach" => &["array", "body"],
        "Declaration" | "Assignment" | "Return" | "Print" | "PrintError" => &["value"],
        "Evaluate" => &["expression"],
        "Question" => &["subject"],
        "Query" => &["source", "condition", "projection"],
        "Lambda" => &["body"],
        "PropertyAssignment" | "RecordFieldWrite" => &["object", "value"],
        "ArrayAppend" => &["array", "value"],
        "While" => &["condition", "body"],
        "Binary" | "SqlBinary" | "CppCharacterConcat" => &["left", "right"],
        "Unary" | "SqlUnary" | "SqlTruth" => &["operand"],
        "SqlBetween" => &["value", "lower", "upper"],
        "SqlIn" => &["value", "choices"],
        "Call" | "CollectionCall" | "RegexTest" => &["arguments"],
        "IndexAssignment" => &["index", "value"],
        "ArrayLiteral" => &["elements"],
        "NewArray" => &["length", "fill"],
        "Index" => &["array", "index"],
        "Length" => &["array"],
        "Interpolation" => &["parts"],
        "Block" => &["statements"],
        _ => &[],
    }
}

fn ordered_walk(node: &Node, visit: &mut dyn FnMut(&Node)) {
    fn value(item: &Value, visit: &mut dyn FnMut(&Node)) {
        match item {
            Value::Node(node) => ordered_walk(node, visit),
            Value::List(items) => items.iter().for_each(|item| value(item, visit)),
            _ => {}
        }
    }
    let order = child_order(&node.kind);
    for key in order {
        if let Some(item) = node.get(key) {
            value(item, visit);
        }
    }
    for (key, item) in &node.fields {
        if !order.contains(&key.as_str()) {
            value(item, visit);
        }
    }
    visit(node);
}

/// A wrapper can forward provisional integer parameters before its own
/// caller supplies a boolean, text, a real, an array or a system handle.
fn merge_argument_type(slot: &mut Option<String>, next: Option<&str>) {
    if slot.is_none()
        || (slot.as_deref() == Some("array") && matches!(next, Some("array<real>" | "array<text>")))
        || (slot.as_deref() == Some("integer")
            && next.is_some_and(|kind| {
                matches!(
                    kind,
                    "real" | "boolean" | "text" | "array" | "array<real>" | "array<text>"
                ) || super::io::rust_type(kind).is_some()
            }))
    {
        *slot = known(next);
    }
}

fn call_site_types(
    program: &Node,
    signatures: &Signatures,
) -> HashMap<String, Vec<Option<String>>> {
    let mut found: HashMap<String, Vec<Option<String>>> = HashMap::new();
    ordered_walk(program, &mut |current| {
        // A named callback may be invoked only through a parameter.
        // Its inferred signature supplies the missing argument types.
        let callee = match current.kind.as_str() {
            "Call" => current.str("callee"),
            "FunctionReference" => current.str("name"),
            _ => None,
        };
        let Some(callee) = callee else {
            return;
        };
        if !signatures.contains_key(callee) {
            return;
        }
        let types = found.entry(callee.to_owned()).or_default();
        let mut record = |index: usize, argument: Option<&str>| {
            if types.len() <= index {
                types.resize(index + 1, None);
            }
            merge_argument_type(&mut types[index], argument);
        };
        if current.is("Call") {
            for (index, argument) in current.nodes("arguments").into_iter().enumerate() {
                record(index, argument.str("type"));
            }
        } else if let Some((parameters, _)) = current.str("type").and_then(function_signature) {
            for (index, kind) in parameters.into_iter().enumerate() {
                record(index, Some(kind));
            }
        }
    });
    found
}

fn observe_member(types: &mut HashMap<String, String>, name: &str, kind: &str) {
    let observed = types
        .entry(name.to_owned())
        .or_insert_with(|| kind.to_owned());
    if observed != kind {
        *observed = "object".into();
    }
}

fn type_classes(
    program: &Node,
    current: &mut Node,
    signatures: &mut Signatures,
    reals: &mut HashMap<String, Reals>,
) {
    let classes: HashMap<_, _> = program
        .nodes("definitions")
        .into_iter()
        .filter(|item| item.is("ClassDefinition"))
        .filter_map(|item| Some((item.str("name")?, item)))
        .collect();
    if classes.is_empty() {
        return;
    }
    let mut fields = HashMap::new();
    walk(current, |item| {
        if item.is("ObjectConstruction")
            && let Some(class) = item.str("className").and_then(|name| classes.get(name))
        {
            let parameters = class.texts("parameters");
            let arguments = item.nodes("arguments");
            for field in class.nodes("fields") {
                let argument = parameters
                    .iter()
                    .position(|param| Some(param.as_str()) == field.str("parameter"))
                    .and_then(|index| arguments.get(index));
                if let (Some(name), Some(argument)) = (field.str("name"), argument)
                    && let Some(kind) = known(argument.str("type"))
                        .or_else(|| expression_type(argument, &Scope::default(), signatures))
                {
                    observe_member(&mut fields, name, &kind);
                }
            }
        }
        if item.is("ObjectFieldWrite")
            && let (Some(name), Some(kind)) = (
                item.str("property"),
                item.node("value").and_then(|value| value.str("type")),
            )
        {
            observe_member(&mut fields, name, kind);
        }
    });
    for (name, kind) in fields {
        signatures.insert(
            format!(".field.{name}"),
            Signature {
                return_type: Some(kind),
                ..Signature::default()
            },
        );
    }
    let mut methods = HashMap::new();
    let definitions: Vec<_> = program
        .node_list("definitions")
        .into_iter()
        .map(|definition| {
            if !definition.is("ClassDefinition") {
                return definition;
            }
            let typed: Vec<_> = definition
                .node_list("methods")
                .into_iter()
                .map(|method| {
                    let name = method.str("name").unwrap_or_default();
                    let scope = method
                        .nodes("parameters")
                        .into_iter()
                        .filter_map(|parameter| {
                            Some((
                                parameter.str("name")?.to_owned(),
                                parameter.str("type").unwrap_or("integer").to_owned(),
                            ))
                        })
                        .collect();
                    let body = method
                        .node("body")
                        .cloned()
                        .unwrap_or_else(|| Node::new("Block"));
                    let owner = reals
                        .entry(format!(
                            "method {}.{name}",
                            definition.str("name").unwrap_or_default()
                        ))
                        .or_insert_with(|| Reals {
                            declared: declared_names(&body),
                            ..Reals::default()
                        });
                    let mut returns = Vec::new();
                    let body = Context {
                        owner: None,
                        signatures,
                        returns: &mut returns,
                        reals: owner,
                    }
                    .block(body, &scope);
                    if returns.is_empty() {
                        returns.push("nothing".into());
                    }
                    for kind in returns {
                        observe_member(&mut methods, name, &kind);
                    }
                    method.with("body", body)
                })
                .collect();
            definition.with("methods", typed)
        })
        .collect();
    for (name, kind) in methods {
        signatures.insert(
            format!(".method.{name}"),
            Signature {
                return_type: Some(kind),
                ..Signature::default()
            },
        );
    }
    current.set("definitions", definitions);
}

// An isolated function has no callers to provide argument types.
fn infer_operand_parameters(program: &Node, signatures: &mut Signatures) {
    for function in program.nodes("functions") {
        let name = function.str("name").unwrap_or_default();
        let Some(signature) = signatures.get(name) else {
            continue;
        };
        if !signature
            .parameters
            .iter()
            .zip(&signature.declared_parameters)
            .any(|(ty, declared)| {
                declared.is_none() && matches!(ty.as_deref(), None | Some("integer"))
            })
        {
            continue;
        }
        let Some(body) = function.node("body") else {
            continue;
        };
        // Forwarding parameters initially have a provisional integer type.
        // Propagate the array constraint back through direct calls.
        let mut inferred = HashMap::<String, String>::new();
        let mut subjects = HashSet::new();
        walk(body, |item| {
            if item.is("RegexTest")
                && let Some(subject) = item.nodes("arguments").get(1)
                && subject.is("Name")
                && let Some(id) = subject.str("name")
            {
                subjects.insert(id.to_owned());
            } else if item.is("IndexAssignment")
                && let Some(target) = item.str("name")
            {
                let element = item.node("value").and_then(|v| v.str("type"));
                inferred.insert(
                    target.to_owned(),
                    match element {
                        Some(t @ ("text" | "real")) => format!("array<{t}>"),
                        _ => "array".into(),
                    },
                );
            } else if item.is("Call")
                && let Some(callee) = item.str("callee").and_then(|key| signatures.get(key))
            {
                for (arg, ty) in item.nodes("arguments").iter().zip(&callee.parameters) {
                    if arg.is("Name")
                        && let Some(target) = arg.str("name")
                        && let Some(array) = ty.as_ref().filter(|ty| ty.starts_with("array"))
                    {
                        inferred.insert(target.to_owned(), array.clone());
                    }
                }
            }
        });
        if inferred.is_empty() && subjects.is_empty() {
            continue;
        }
        let locals = declared_names(body);
        let Some(signature) = signatures.get_mut(name) else {
            continue;
        };
        for (i, parameter) in function.nodes("parameters").iter().enumerate() {
            if signature.declared_parameters[i].is_none()
                && let Some(target) = parameter.str("name")
                && !locals.contains(target)
            {
                if let Some(ty) = inferred.get(target) {
                    merge_argument_type(&mut signature.parameters[i], Some(ty));
                } else if subjects.contains(target) && signature.parameters[i].is_none() {
                    signature.parameters[i] = Some("text".into());
                }
            }
        }
    }
}

/// Annotate expressions, declarations, parameters and function results with
/// meta types.
pub fn infer_types(mut program: Node) -> Node {
    let native_byte_text = matches!(program.remove("nativeByteText"), Some(Value::Bool(true)));
    let member_language: Option<Rc<str>> = program
        .remove("memberLanguage")
        .and_then(|value| value.as_str().map(Rc::from));
    // Preserve native Rattle function items and pointer coercions.
    let program = if matches!(program.remove("nativeRattle"), Some(Value::Bool(true))) {
        program
    } else {
        infer_callables(program, member_language.as_deref() == Some("ada"))
    };
    let mut signatures: Signatures = program
        .nodes("functions")
        .iter()
        .map(|item| {
            let parameters: Vec<_> = item
                .nodes("parameters")
                .iter()
                .map(|parameter| known(parameter.str("type")))
                .collect();
            let signature = Signature {
                declared_parameters: parameters.clone(),
                parameters,
                return_type: known(item.str("returnType")),
                declared: known(item.str("returnType")),
            };
            (item.str("name").unwrap_or_default().to_owned(), signature)
        })
        .collect();
    // The variables of each function that are given a real.
    let mut reals: HashMap<String, Reals> = program
        .nodes("functions")
        .iter()
        .map(|item| {
            let body = item
                .node("body")
                .cloned()
                .unwrap_or_else(|| Node::new("Block"));
            (
                format!("function {}", item.str("name").unwrap_or_default()),
                Reals {
                    promoted: HashMap::new(),
                    declared: declared_names(&body),
                },
            )
        })
        .collect();
    let mut main_reals = Reals {
        promoted: HashMap::new(),
        declared: program.node("main").map(declared_names).unwrap_or_default(),
    };
    let mut main_scope: Scope = program
        .nodes("mainParameters")
        .into_iter()
        .filter_map(|parameter| {
            Some((
                parameter.str("name")?.to_owned(),
                parameter.str("type")?.to_owned(),
            ))
        })
        .collect();
    main_scope.native_byte_text = native_byte_text;
    main_scope.member_language = member_language.clone();
    main_scope.library_source = Rc::new(library_source(&program, member_language.as_deref()));
    let mut current = program.clone();
    // Arguments propagate down the call chain and results can propagate
    // back one edge per pass. Bound recursive types that keep growing.
    let classes = program
        .nodes("definitions")
        .into_iter()
        .filter(|item| item.is("ClassDefinition"))
        .count();
    let limit = 4
        + 2 * classes
        + signatures
            .values()
            .map(|signature| 2 + 3 * signature.parameters.len())
            .sum::<usize>();
    let mut previous = None;
    let mut stable = false;
    for _ in 0..limit {
        type_classes(&program, &mut current, &mut signatures, &mut reals);
        let mut functions = Vec::new();
        for item in program.node_list("functions") {
            let name = item.str("name").unwrap_or_default().to_owned();
            let signature = signatures.get(&name).cloned().unwrap_or_default();
            let mut scope: Scope = item
                .nodes("parameters")
                .iter()
                .enumerate()
                .map(|(index, parameter)| {
                    let kind = signature
                        .parameters
                        .get(index)
                        .cloned()
                        .flatten()
                        .unwrap_or_else(|| "integer".into());
                    (parameter.str("name").unwrap_or_default().to_owned(), kind)
                })
                .collect();
            scope.native_byte_text = native_byte_text;
            scope.member_language = member_language.clone();
            scope.library_source = Rc::clone(&main_scope.library_source);
            let mut returns = Vec::new();
            let body = item
                .node("body")
                .cloned()
                .unwrap_or_else(|| Node::new("Block"));
            let owner = reals.entry(format!("function {name}")).or_default();
            let body = Context {
                owner: Some(&name),
                signatures: &signatures,
                returns: &mut returns,
                reals: owner,
            }
            .block(body, &scope);
            if let Some(signature) = signatures.get_mut(&name) {
                signature.return_type = return_type(signature, returns);
            }
            functions.push(item.with("body", body));
        }
        let main = program
            .node("main")
            .cloned()
            .unwrap_or_else(|| Node::new("Block"));
        let mut ignored = Vec::new();
        let main = Context {
            owner: None,
            signatures: &signatures,
            returns: &mut ignored,
            reals: &mut main_reals,
        }
        .block(main, &main_scope);
        current.set("functions", functions);
        current.set("main", main);
        for (callee, types) in call_site_types(&current, &signatures) {
            if let Some(signature) = signatures.get_mut(&callee) {
                for (index, slot) in signature.parameters.iter_mut().enumerate() {
                    if signature.declared_parameters[index].is_none() {
                        merge_argument_type(slot, types.get(index).and_then(Option::as_deref));
                    }
                }
            }
        }
        infer_operand_parameters(&current, &mut signatures);
        // Field inference also reads expressions from the preceding typed body.
        let promoted = reals
            .iter()
            .map(|(key, owner)| (key.clone(), owner.promoted.clone()))
            .collect::<HashMap<_, _>>();
        let state = (signatures.clone(), promoted, main_reals.promoted.clone());
        let unchanged = previous.as_ref() == Some(&state);
        if unchanged && (classes == 0 || stable) {
            break;
        }
        stable = unchanged;
        previous = Some(state);
    }
    let functions: Vec<Node> = current
        .node_list("functions")
        .into_iter()
        .map(|item| {
            let signature = signatures
                .get(item.str("name").unwrap_or_default())
                .cloned()
                .unwrap_or_default();
            let parameters: Vec<Node> = item
                .node_list("parameters")
                .into_iter()
                .enumerate()
                .map(|(index, parameter)| {
                    let kind = signature
                        .parameters
                        .get(index)
                        .cloned()
                        .flatten()
                        .unwrap_or_else(|| "integer".into());
                    parameter.with("type", kind)
                })
                .collect();
            item.with(
                "returnType",
                signature.return_type.unwrap_or_else(|| "nothing".into()),
            )
            .with("parameters", parameters)
        })
        .collect();
    current.with("functions", functions)
}
