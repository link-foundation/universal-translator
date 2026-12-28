//! Validate a typed stream query. Each recursive row advances one statement.
//! A scalar subquery reads one line and stops at the helper's first return.
use super::{
    Node, binary, name, number,
    sqlite_flow::{FLOW_LIMIT, Flow, Step},
};
use std::collections::{BTreeMap, BTreeSet};

pub(crate) const OPERATORS: &[(&str, &str)] = &[
    ("and", "AND"),
    ("or", "OR"),
    ("add", "+"),
    ("subtract", "-"),
    ("multiply", "*"),
    ("remainder", "%"),
    ("equal", "="),
    ("notEqual", "<>"),
    ("less", "<"),
    ("greater", ">"),
    ("lessOrEqual", "<="),
    ("greaterOrEqual", ">="),
];
pub(crate) const OPERATIONS: &[(&str, &str, &str, &[&str])] = &[
    ("TextItem", "ut_scalar_at", "text", &["text", "integer"]),
    (
        "TextSlice",
        "ut_scalar_slice",
        "text",
        &["text", "integer", "integer"],
    ),
    ("TextLength", "ut_scalar_length", "integer", &["text"]),
    ("TextUtf16Length", "ut_utf16_length", "integer", &["text"]),
    ("TextCompare", "ut_compare", "integer", &["text", "text"]),
];

#[derive(Default, PartialEq)]
pub(crate) struct Query {
    pub(crate) flow: Flow,
    pub(crate) types: BTreeMap<String, String>,
    pub(crate) correlated: bool,
    pub(crate) input: Option<String>,
    pub(crate) signature: Option<(String, String)>,
}

pub(crate) struct Program {
    pub(crate) main: Query,
    pub(crate) helper: Option<Query>,
}

pub(crate) fn identifier(key: &str) -> bool {
    key.as_bytes().first().is_some_and(u8::is_ascii_lowercase)
        && key.split('_').all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        })
}

type Scope = BTreeMap<String, String>;
fn scalar<'a>(expr: &Node, scope: &'a Scope, depth: usize) -> Option<&'a str> {
    if depth > 32 {
        return None;
    }
    let recurse = |child| scalar(child, scope, depth + 1);
    match expr.kind.as_str() {
        "Name" => Some(scope.get(expr.str("name")?)?),
        "Text" => {
            let s = expr.str("value")?;
            (s.len() == 1 || !s.contains(['\0', '\r', '\n'])).then_some("text")
        }
        "Number" => {
            let n = expr.number("value")?;
            (n.abs() <= 9_007_199_254_740_991.0 && n.fract() == 0.0).then_some("integer")
        }
        "Binary" => {
            let op = expr.str("operator")?;
            let operand = if matches!(op, "and" | "or") {
                "boolean"
            } else {
                "integer"
            };
            if op == "remainder"
                && (!expr.node("right")?.is("Number") || expr.node("right")?.is_number(0.0))
            {
                return None;
            }
            if !OPERATORS.iter().any(|(key, _)| *key == op)
                || recurse(expr.node("left")?)? != operand
                || recurse(expr.node("right")?)? != operand
            {
                return None;
            }
            Some(
                if matches!(op, "add" | "subtract" | "multiply" | "remainder") {
                    "integer"
                } else {
                    "boolean"
                },
            )
        }
        kind => {
            let (_, _, ty, params) = OPERATIONS.iter().find(|(key, ..)| *key == kind)?;
            let args = expr.nodes("arguments");
            (args.len() == params.len()
                && args
                    .into_iter()
                    .zip(*params)
                    .all(|(value, expected)| recurse(value) == Some(*expected)))
            .then_some(*ty)
        }
    }
}

fn read(value: &Node) -> bool {
    (value.is("ReadLine") || value.is("ReadCharacter")) && value.nodes("arguments").is_empty()
}

// Each pass must consume another input or advance the bounded cursor.
fn scan(item: &Node, scope: &Scope) -> Option<()> {
    let guard = item.node("condition")?;
    let body = item.node("body")?.nodes("statements");
    if guard.str("operator")? == "notEqual" && guard.node("left")?.is("TextCompare") {
        let args = guard.node("left")?.nodes("arguments");
        let [line, stop] = args.as_slice() else {
            return None;
        };
        let last = body.last()?;
        return (line.is_name(last.str("name")?)
            && stop.is("Text")
            && stop.str("value")?.is_empty()
            && guard.node("right")?.is_number(0.0)
            && last.is("Assignment")
            && read(last.node("value")?))
        .then_some(());
    }
    let bound = if guard.str("operator") == Some("and") {
        guard.node("left")?
    } else {
        guard
    };
    let [step] = body.as_slice() else { return None };
    let key = step.str("name")?;
    let value = step.node("value")?;
    let limit = bound.node("right")?;
    (bound.is("Binary")
        && bound.str("operator")? == "less"
        && bound.node("left")?.is_name(key)
        && limit.is("Number")
        && limit.number("value")? <= 4096.0
        && step.is("Assignment")
        && value.is("Binary")
        && value.str("operator")? == "add"
        && value.node("left")?.is_name(key)
        && value.node("right")?.is_number(1.0)
        && scope.contains_key(key))
    .then_some(())
}

#[derive(Default)]
struct Builder<'a> {
    query: Query,
    helper: Option<&'a mut Query>,
    counters: BTreeSet<String>,
    reads: bool,
    calls: bool,
}

impl Builder<'_> {
    fn declare(&mut self, scope: &mut Scope, key: &str, ty: &str) -> Option<()> {
        if !identifier(key)
            || self.query.types.len() >= 16
            || self
                .query
                .types
                .insert(key.to_owned(), ty.to_owned())
                .is_some()
        {
            return None;
        }
        self.query.flow.names.push(key.to_owned());
        scope.insert(key.to_owned(), ty.to_owned());
        Some(())
    }
    fn add(&mut self, step: Step) -> Option<()> {
        let steps = &mut self.query.flow.steps;
        if steps.len() >= FLOW_LIMIT {
            return None;
        }
        steps.push(Step {
            next: if step.next == 0 {
                steps.len() + 1
            } else {
                step.next
            },
            ..step
        });
        Some(())
    }
    fn control(&mut self, item: &Node, mut scope: Scope, depth: usize) -> Option<()> {
        let counted = item.is("CountingLoop");
        let guard = if counted {
            let key = item.str("variable")?;
            let start = item.node("start")?;
            let end = item.node("end")?;
            if item.node("step").is_some()
                || scalar(start, &scope, 0)? != "integer"
                || scalar(end, &scope, 0)? != "integer"
            {
                return None;
            }
            self.declare(&mut scope, key, "integer")?;
            self.counters.insert(key.to_owned());
            self.add(Step {
                key: Some(key.to_owned()),
                value: Some(start.clone()),
                ..Step::default()
            })?;
            binary("less", name(key), end.clone())
        } else {
            let guard = item.node("condition")?;
            if item.is("If")
                && guard.is("Binary")
                && guard.str("operator")? == "equal"
                && guard.node("left")?.is("Call")
            {
                let call = guard.node("left")?;
                if !call.nodes("arguments").first()?.is("Name")
                    || self.result(call, &scope, depth)? != "integer"
                    || scalar(guard.node("right")?, &scope, 0)? != "integer"
                {
                    return None;
                }
            } else if scalar(guard, &scope, 0)? != "boolean" {
                return None;
            }
            guard.clone()
        };
        let start = self.query.flow.steps.len();
        self.add(Step {
            guard: Some(guard),
            ..Step::default()
        })?;
        self.visit(
            item.node(if item.is("If") { "then" } else { "body" })?,
            scope.clone(),
            depth + 1,
        )?;
        if self.query.flow.steps.len() <= start + 1 {
            return None;
        }
        if let Some(arm) = item.node("otherwise") {
            if !item.is("If") || depth >= 16 {
                return None;
            }
            let jump = self.query.flow.steps.len();
            self.add(Step::default())?;
            self.query.flow.steps[start].next = jump + 1;
            if arm.is("If") {
                self.control(arm, scope, depth + 1)?;
            } else {
                self.visit(arm, scope, depth + 1)?;
            }
            let end = self.query.flow.steps.len();
            if end <= jump + 1 {
                return None;
            }
            self.query.flow.steps[jump].next = end;
            return Some(());
        }
        if item.is("While") {
            scan(item, &scope)?;
            self.add(Step::default())?;
            self.query.flow.steps.last_mut()?.next = start;
        }
        if counted {
            let key = item.str("variable")?;
            self.add(Step {
                next: start,
                key: Some(key.to_owned()),
                value: Some(binary("add", name(key), number(1.0))),
                ..Step::default()
            })?;
        }
        self.query.flow.steps[start].next = self.query.flow.steps.len();
        Some(())
    }
    fn result(&mut self, value: &Node, scope: &Scope, depth: usize) -> Option<String> {
        if self.query.signature.is_none() && read(value) {
            self.reads = true;
            return Some("text".to_owned());
        }
        if self.query.signature.is_none() && value.is("Call") {
            // Prevent SQLite from reusing the first read across loop iterations.
            let helper = self.helper.as_deref_mut()?;
            let (key, ty) = helper.signature.as_ref()?;
            let args = value.nodes("arguments");
            let [arg] = args.as_slice() else { return None };
            // A direct nested read always seeds a line query.
            let input = if arg.is("ReadLine") && read(arg) {
                None
            } else if arg.is("Name") && scope.get(arg.str("name")?)? == "text" {
                Some(arg.str("name")?.to_owned())
            } else {
                return None;
            };
            if value.str("callee")? != key || (self.calls && helper.input != input) {
                return None;
            }
            helper.correlated |= depth != 0 && input.is_none();
            helper.input = input;
            self.calls = true;
            return Some(ty.clone());
        }
        Some(scalar(value, scope, 0)?.to_owned())
    }
    fn visit(&mut self, body: &Node, mut scope: Scope, depth: usize) -> Option<()> {
        if depth > 16 {
            return None;
        }
        for item in body.nodes("statements") {
            match item.kind.as_str() {
                "CountingLoop" | "If" | "While" => self.control(item, scope.clone(), depth)?,
                "Assignment" | "Declaration" => {
                    let key = item.str("name")?;
                    let value = item.node("value")?;
                    let ty = self.result(value, &scope, depth)?;
                    if ty == "boolean" || value.is_name(key) {
                        return None;
                    }
                    if item.is("Declaration") {
                        if item.str("type")? != ty {
                            return None;
                        }
                        self.declare(&mut scope, key, &ty)?;
                    } else if item.str("operator")? != "="
                        || scope.get(key)? != &ty
                        || self.counters.contains(key)
                        || (self.query.signature.is_some() && self.query.flow.names.first()? == key)
                    {
                        return None;
                    }
                    self.add(Step {
                        key: Some(key.to_owned()),
                        value: Some(value.clone()),
                        ..Step::default()
                    })?;
                }
                "Return" | "Print" => {
                    let value = item.node("value")?;
                    if item.is("Return") {
                        if scalar(value, &scope, 0)? != self.query.signature.as_ref()?.1 {
                            return None;
                        }
                    } else if self.query.signature.is_some()
                        || self.result(value, &scope, depth)? == "boolean"
                    {
                        return None;
                    }
                    self.add(Step {
                        fragment: item.is("Print") && item.flag("newline") == Some(false),
                        value: Some(value.clone()),
                        ..Step::default()
                    })?;
                }
                "Blank" | "Comment" => (),
                _ => return None,
            }
        }
        Some(())
    }
}

fn helper_query(function: &Node) -> Option<Query> {
    let params = function.nodes("parameters");
    let [param] = params.as_slice() else {
        return None;
    };
    let key = function.str("name")?;
    let ty = function.str("returnType")?;
    let body = function.node("body")?;
    if !identifier(&key.replace('-', "_"))
        || param.str("type")? != "text"
        || !matches!(ty, "text" | "integer")
        || !body.nodes("statements").last()?.is("Return")
    {
        return None;
    }
    let mut builder = Builder::default();
    let mut scope = Scope::new();
    builder.query.signature = Some((key.to_owned(), ty.to_owned()));
    builder.declare(&mut scope, param.str("name")?, "text")?;
    builder.visit(body, scope, 0)?;
    let end = builder.query.flow.steps.len();
    for step in &mut builder.query.flow.steps {
        if step.key.is_none() && step.value.is_some() {
            step.next = end;
        }
    }
    Some(builder.query)
}

pub(crate) fn plan(program: &Node) -> Option<Program> {
    let body = program.node("main")?;
    if ["definitions", "imports", "mainParameters"]
        .iter()
        .any(|field| !program.nodes(field).is_empty())
        || !program.texts("imports").is_empty()
        || !body.nodes("parameters").is_empty()
    {
        return None;
    }
    let mut helper = match program.nodes("functions").as_slice() {
        [] => None,
        [function] => Some(helper_query(function)?),
        _ => return None,
    };
    let mut builder = Builder {
        helper: helper.as_mut(),
        ..Builder::default()
    };
    builder.visit(body, Scope::new(), 0)?;
    if !(if builder.helper.is_some() {
        builder.calls && (builder.reads || builder.helper.as_ref()?.input.is_none())
    } else {
        builder.reads
    }) {
        return None;
    }
    Some(Program {
        main: builder.query,
        helper,
    })
}
