//! Validate a typed stream query. Each recursive row advances one statement.
//! A scalar subquery reads one line and stops at the helper's first return.
use super::{
    Node, binary, name, number,
    sqlite_flow::{FLOW_LIMIT, Flow, Step},
};
use std::collections::{BTreeMap, BTreeSet};

pub(crate) const OPERATORS: &[(&str, &str)] = &[
    ("add", "+"),
    ("subtract", "-"),
    ("multiply", "*"),
    ("equal", "="),
    ("notEqual", "<>"),
    ("less", "<"),
    ("greater", ">"),
    ("lessOrEqual", "<="),
    ("greaterOrEqual", ">="),
];
pub(crate) const OPERATIONS: &[(&str, &str, &str, &[&str])] = &[
    ("TextItem", "ut_scalar_at", "text", &["text", "integer"]),
    ("TextLength", "ut_scalar_length", "integer", &["text"]),
    ("TextUtf16Length", "ut_utf16_length", "integer", &["text"]),
    ("TextCompare", "ut_compare", "integer", &["text", "text"]),
];

#[derive(Default, PartialEq)]
pub(crate) struct Query {
    pub(crate) flow: Flow,
    pub(crate) types: BTreeMap<String, String>,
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
        "Text" => (!expr.str("value")?.contains(['\0', '\r', '\n'])).then_some("text"),
        "Number" => {
            let n = expr.number("value")?;
            (n.abs() <= 9_007_199_254_740_991.0 && n.fract() == 0.0).then_some("integer")
        }
        "Binary" => {
            let op = expr.str("operator")?;
            if !OPERATORS.iter().any(|(key, _)| *key == op)
                || recurse(expr.node("left")?)? != "integer"
                || recurse(expr.node("right")?)? != "integer"
            {
                return None;
            }
            Some(if matches!(op, "add" | "subtract" | "multiply") {
                "integer"
            } else {
                "boolean"
            })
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
    value.is("ReadLine") && value.nodes("arguments").is_empty()
}

#[derive(Default)]
struct Builder<'a> {
    query: Query,
    helper: Option<&'a Query>,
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
            if item.node("otherwise").is_some() || scalar(guard, &scope, 0)? != "boolean" {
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
            item.node(if counted { "body" } else { "then" })?,
            scope,
            depth + 1,
        )?;
        if self.query.flow.steps.len() <= start + 1 {
            return None;
        }
        if counted {
            let key = item.str("variable")?;
            self.add(Step {
                next: start,
                key: Some(key.to_owned()),
                value: Some(binary("add", name(key), number(1.0))),
                guard: None,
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
            // SQLite caches an uncorrelated subquery at a call site. Only
            // allow sites visited once, at the top level.
            let (key, ty) = self.helper?.signature.as_ref()?;
            if depth != 0
                || value.str("callee")? != key
                || !matches!(value.nodes("arguments").as_slice(), [arg] if read(arg))
            {
                return None;
            }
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
                "CountingLoop" | "If" => self.control(item, scope.clone(), depth)?,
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
                        || item.flag("newline") == Some(false)
                        || self.result(value, &scope, depth)? == "boolean"
                    {
                        return None;
                    }
                    self.add(Step {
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
    if !identifier(key)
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
    let helper = match program.nodes("functions").as_slice() {
        [] => None,
        [function] => Some(helper_query(function)?),
        _ => return None,
    };
    let mut builder = Builder {
        helper: helper.as_ref(),
        ..Builder::default()
    };
    builder.visit(body, Scope::new(), 0)?;
    if !(if helper.is_some() {
        builder.calls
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
