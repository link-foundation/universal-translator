//! Give each invocation a fresh set of columns, leaving the loop, guarded
//! returns and subscripts for SQLite. Products of quarter-grid elements
//! are exact on the SQLite fixed-point writer's sixteenth grid.
use super::{
    Node, binary, block, name, number,
    sqlite_fixed::scaled,
    sqlite_helper::{declare, set},
    sqlite_recurrence::executable_statements,
    text,
    tree::MAX_SAFE_INTEGER,
};
use std::collections::{BTreeMap, BTreeSet};

type Scope = BTreeMap<String, Node>;
fn literal(v: &Node, real: bool) -> Option<Node> {
    let n = v.number("value")? * if real { 16.0 } else { 1.0 };
    (v.is("Number")
        && n.fract() == 0.0
        && n.abs() <= MAX_SAFE_INTEGER
        && n.to_bits() != (-0.0_f64).to_bits()
        && (!real || n % 4.0 == 0.0))
        .then(|| number(n))
}
struct Compiler<'a> {
    functions: BTreeMap<&'a str, &'a Node>,
    id: usize,
    budget: usize,
    elements: BTreeSet<String>,
}
impl Compiler<'_> {
    fn fresh(&mut self) -> String {
        let key = format!("utlocal{}", self.id);
        self.id += 1;
        key
    }
    fn bind(&mut self, out: &mut Vec<Node>, value: Node) -> Node {
        let key = self.fresh();
        let mut slot = declare(&key, value);
        if slot.node("value").is_some_and(|n| n.is("ArrayLiteral")) {
            slot.set("type", "array");
            slot.set("mutable", false);
        }
        out.push(slot);
        name(key)
    }
    fn array(
        &mut self,
        v: &Node,
        scope: &Scope,
        out: &mut Vec<Node>,
        depth: usize,
    ) -> Option<Node> {
        let real = match v.str("type")? {
            "array<real>" => true,
            "array" => false,
            _ => return None,
        };
        let mut updates = Vec::new();
        let elements = if v.is("NewArray") {
            if !literal(v.node("length")?, false)?.is_number(0.0) {
                return None;
            }
            literal(v.node("fill")?, real)?;
            vec![]
        } else {
            let values = v.nodes("elements");
            if values.len() > 64 {
                return None;
            }
            values
                .into_iter()
                .enumerate()
                .map(|(index, n)| {
                    if n.is("Number") || real {
                        return literal(n, real);
                    }
                    if n.str("type")? != "integer" {
                        return None;
                    }
                    updates.push((index, n));
                    Some(number(0.0))
                })
                .collect::<Option<Vec<_>>>()?
        };
        // Array initializers are constant. Preserve computed elements as
        // checked assignments in the recursive SQLite program.
        let slot = self.bind(out, Node::new("ArrayLiteral").with("elements", elements));
        if !updates.is_empty() {
            out.last_mut()?.set("elementsAssigned", true);
        }
        for (index, n) in updates {
            let value = self.expr(n, scope, out, depth + 1)?;
            out.push(
                Node::new("IndexAssignment")
                    .with("name", slot.str("name")?)
                    .with("index", number(index as f64))
                    .with("value", value),
            );
        }
        Some(slot)
    }
    fn expr(&mut self, v: &Node, scope: &Scope, out: &mut Vec<Node>, depth: usize) -> Option<Node> {
        self.budget = self.budget.checked_sub(1)?;
        if depth > 24 {
            return None;
        }
        let mut get = |x: &Node| self.expr(x, scope, out, depth + 1);
        let real = |x: &Node| x.str("type") == Some("real");
        match v.kind.as_str() {
            "Name" => scope.get(v.str("name")?).cloned(),
            "Number" => literal(v, real(v)),
            "Text" => Some(v.clone()),
            "Boolean" => Some(text(v.flag("value")?.to_string())),
            "Length" => Some(Node::new("Length").with("array", get(v.node("array")?)?)),
            "Index" => {
                let key = v.node("index")?;
                let index = get(key)?;
                let array = get(v.node("array")?)?;
                let index = if key.is("Binary") {
                    self.bind(out, index)
                } else {
                    index
                };
                Some(Node::new("Index").with("array", array).with("index", index))
            }
            "Binary" => {
                let op = v.str("operator")?;
                let (a, b) = (v.node("left")?, v.node("right")?);
                if !matches!(
                    op,
                    "add" | "subtract" | "equal" | "greater" | "less" | "multiply"
                ) || real(a) != real(b)
                {
                    return None;
                }
                let (left, right) = (get(a)?, get(b)?);
                let element = |x: &Node| {
                    x.is("Index") || x.str("name").is_some_and(|id| self.elements.contains(id))
                };
                if op == "multiply" && real(v) {
                    if !element(&left) || !element(&right) {
                        return None;
                    }
                    Some(binary("divide", binary(op, left, right), number(16.0)))
                } else {
                    Some(binary(op, left, right))
                }
            }
            "Call" => {
                let f = *self.functions.get(v.str("callee")?)?;
                let mut local = Scope::new();
                let params = f.nodes("parameters");
                let args = v.nodes("arguments");
                if !f.is("Function") || params.len() != args.len() {
                    return None;
                }
                for (p, arg) in params.into_iter().zip(args) {
                    let ty = p.str("type")?;
                    if ty != arg.str("type")? {
                        return None;
                    }
                    let term = self.expr(arg, scope, out, depth + 1)?;
                    let slot = if ty.starts_with("array") {
                        term
                    } else {
                        self.bind(out, term)
                    };
                    if local.insert(p.str("name")?.to_owned(), slot).is_some() {
                        return None;
                    }
                }
                self.body(&f.node("body")?.nodes("statements"), local, out, depth + 1)?
            }
            "ArrayLiteral" | "NewArray" => self.array(v, scope, out, depth),
            _ => None,
        }
    }
    fn branch(
        &mut self,
        item: &Node,
        tail: &[&Node],
        scope: &Scope,
        out: &mut Vec<Node>,
        depth: usize,
    ) -> Option<Option<Node>> {
        if item.get("otherwise").is_some() {
            return None;
        }
        let test = self.expr(item.node("condition")?, scope, out, depth + 1)?;
        let mut yes = vec![];
        let guard = Node::new("If").with("condition", test);
        let Some(result) = self.body(
            &item.node("then")?.nodes("statements"),
            scope.clone(),
            &mut yes,
            depth + 1,
        )?
        else {
            out.push(guard.with("then", block(yes)));
            return Some(None);
        };
        let slot = self.bind(out, number(0.0));
        let key = slot.str("name")?;
        yes.push(set(key, result));
        let mut no = vec![];
        let fallback = self.body(tail, scope.clone(), &mut no, depth + 1)??;
        no.push(set(key, fallback));
        out.push(guard.with("then", block(yes)).with("otherwise", block(no)));
        Some(Some(slot))
    }
    fn body(
        &mut self,
        items: &[&Node],
        mut scope: Scope,
        out: &mut Vec<Node>,
        depth: usize,
    ) -> Option<Option<Node>> {
        if depth > 24 {
            return None;
        }
        for (i, &item) in items.iter().enumerate() {
            self.budget = self.budget.checked_sub(1)?;
            let mut get = |x: &Node| self.expr(x, &scope, out, depth + 1);
            match item.kind.as_str() {
                "Declaration" => {
                    let key = item.str("name")?;
                    let v = item.node("value")?;
                    let value = get(v)?;
                    let slot = if matches!(v.kind.as_str(), "Boolean" | "Text")
                        || (value.is("Name")
                            && matches!(v.str("type"), Some("array" | "array<real>")))
                    {
                        value
                    } else {
                        self.bind(out, value)
                    };
                    if v.is("Index") && item.flag("mutable") != Some(true) {
                        self.elements.insert(slot.str("name")?.to_owned());
                    }
                    if scope.insert(key.to_owned(), slot).is_some() {
                        return None;
                    }
                }
                "Assignment" => {
                    let slot = scope.get(item.str("name")?)?;
                    let key = slot.str("name")?;
                    let value = get(item.node("value")?)?;
                    if item.str("operator")? != "="
                        || !slot.is("Name")
                        || self.elements.contains(key)
                    {
                        return None;
                    }
                    out.push(set(key, value));
                }
                "ForEach" | "CountingLoop" => {
                    let key = item.str("variable")?;
                    if item.get("step").is_some() || scope.contains_key(key) {
                        return None;
                    }
                    let variable = self.fresh();
                    let mut local = scope.clone();
                    local.insert(key.to_owned(), name(&variable));
                    let mut row = Node::new(&item.kind).with("variable", variable.clone());
                    if item.is("ForEach") {
                        self.elements.insert(variable);
                        row.set(
                            "array",
                            self.expr(item.node("array")?, &scope, out, depth + 1)?,
                        );
                    } else {
                        for field in ["start", "end"] {
                            row.set(field, self.expr(item.node(field)?, &scope, out, depth + 1)?);
                        }
                    }
                    let mut body = vec![];
                    if self
                        .body(
                            &item.node("body")?.nodes("statements"),
                            local,
                            &mut body,
                            depth + 1,
                        )?
                        .is_some()
                    {
                        return None;
                    }
                    out.push(row.with("body", block(body)));
                }
                "If" => {
                    if let Some(result) = self.branch(item, &items[i + 1..], &scope, out, depth)? {
                        return Some(Some(result));
                    }
                }
                "Return" if i + 1 == items.len() => return Some(Some(get(item.node("value")?)?)),
                "Print" if depth == 0 && item.flag("newline") == Some(true) => {
                    let mut part = |v: &Node| {
                        let value = get(v)?;
                        Some(if v.str("type") == Some("real") {
                            scaled(value)
                        } else {
                            value
                        })
                    };
                    let v = item.node("value")?;
                    let value = if v.is("Interpolation") {
                        let parts = v
                            .nodes("parts")
                            .into_iter()
                            .map(part)
                            .collect::<Option<Vec<_>>>()?;
                        Node::new("Interpolation")
                            .with("parts", parts)
                            .with("type", "text")
                    } else {
                        part(v)?
                    };
                    out.push(
                        Node::new("Print")
                            .with("value", value)
                            .with("newline", true),
                    );
                }
                "Blank" | "Comment" => {}
                _ => return None,
            }
        }
        Some(None)
    }
}
// Preserve the ordered reduction writer's call boundaries and its checks
// on the update expression, exact input grid and aggregate vector size.
fn ordered_reduction(program: &Node) -> bool {
    let functions = program.nodes("functions");
    let [function] = functions.as_slice() else {
        return false;
    };
    let Some(body) = function.node("body") else {
        return false;
    };
    let parameters = function.nodes("parameters");
    let statements = executable_statements(body);
    let ([param], [init, loop_, result]) = (parameters.as_slice(), statements.as_slice()) else {
        return false;
    };
    param.str("type") == Some("array<real>")
        && function.str("returnType") == Some("real")
        && init.is("Declaration")
        && loop_.is("ForEach")
        && result.is("Return")
        && result
            .node("value")
            .is_some_and(|value| value.is("Name") && value.str("name") == init.str("name"))
}
pub(super) fn specialize(program: &Node) -> Option<Node> {
    let main = program.node("main")?;
    if !main.nodes("parameters").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.texts("imports").is_empty()
        || ordered_reduction(program)
    {
        return None;
    }
    let mut functions = BTreeMap::new();
    let mut helpers = false;
    for f in program.nodes("functions") {
        if functions.insert(f.str("name")?, f).is_some() {
            return None;
        }
        helpers |= matches!(f.str("returnType"), Some("array" | "array<real>"))
            || f.nodes("parameters")
                .iter()
                .any(|p| p.str("type").is_some_and(|ty| ty.starts_with("array")));
    }
    let items = main.nodes("statements");
    let mixed = functions.is_empty()
        && items
            .iter()
            .any(|s| s.is("Declaration") && s.str("type") == Some("real"));
    if !helpers && !mixed {
        return None;
    }
    let mut compiler = Compiler {
        functions,
        id: 0,
        budget: 512,
        elements: BTreeSet::new(),
    };
    let mut statements = vec![];
    if compiler
        .body(&items, Scope::new(), &mut statements, 0)?
        .is_some()
        || !statements.iter().any(|n| n.is("Print"))
    {
        return None;
    }
    Some(
        program
            .clone()
            .with("functions", Vec::<Node>::new())
            .with("main", block(statements)),
    )
}
