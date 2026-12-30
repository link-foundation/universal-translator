//! Specialize closed calls into ordered integer bindings. Static environments
//! and identities select the method, SQLite evaluates every arithmetic step.
use super::{
    Node, binary, block, name, number,
    sqlite_helper::{declare, set},
    sqlite_recurrence::integer_literal,
    walk,
};
use std::{
    collections::{BTreeMap, BTreeSet},
    rc::Rc,
};

type Scope<'a> = BTreeMap<String, Binding<'a>>;
type Table<'a> = BTreeMap<&'a str, &'a Node>;
struct Instance<'a> {
    fields: BTreeMap<&'a str, String>,
    methods: Table<'a>,
}
#[derive(Clone)]
enum Binding<'a> {
    Integer(Node),
    Object(Rc<Instance<'a>>),
    Lambda(&'a Node, Rc<Scope<'a>>),
    Function(&'a Node),
    Array(Vec<Node>),
    Nothing,
}
impl Binding<'_> {
    fn scalar(self) -> Option<Node> {
        match self {
            Self::Integer(n) => Some(n),
            _ => None,
        }
    }
    fn value(self) -> Option<Self> {
        (!matches!(self, Self::Nothing)).then_some(self)
    }
}
fn indexed(nodes: Vec<&Node>) -> Option<Table<'_>> {
    let mut table = BTreeMap::new();
    for n in nodes {
        if table.insert(n.str("name")?, n).is_some() {
            return None;
        }
    }
    Some(table)
}
fn bind<'a>(keys: Vec<String>, args: Vec<Binding<'a>>, mut scope: Scope<'a>) -> Option<Scope<'a>> {
    if keys.len() != args.len() || keys.iter().collect::<BTreeSet<_>>().len() != keys.len() {
        return None;
    }
    scope.extend(keys.into_iter().zip(args));
    Some(scope)
}
struct Compiler<'a> {
    classes: Table<'a>,
    functions: Table<'a>,
    output: Vec<Node>,
    budget: usize,
    count: usize,
    prints: bool,
}
impl<'a> Compiler<'a> {
    fn slot(&mut self) -> Option<String> {
        if self.count >= 32 {
            return None;
        }
        let key = format!("utslot{}", self.count);
        self.count += 1;
        Some(key)
    }
    fn column(&mut self, value: Node) -> Option<Node> {
        let key = self.slot()?;
        self.output.push(declare(&key, value));
        Some(name(key))
    }
    fn construct(&mut self, id: &str, args: Vec<Binding<'a>>) -> Option<Binding<'a>> {
        let def = *self.classes.get(id)?;
        if !def.is("ClassDefinition") || !args.iter().all(|v| matches!(v, Binding::Integer(_))) {
            return None;
        }
        let params = bind(def.texts("parameters"), args, Scope::new())?;
        let mut fields = BTreeMap::new();
        for field in def.nodes("fields") {
            let value = params.get(field.str("parameter")?)?.clone().scalar()?;
            let key = self.column(value)?;
            if fields
                .insert(field.str("name")?, key.str("name")?.to_owned())
                .is_some()
            {
                return None;
            }
        }
        Some(Binding::Object(Rc::new(Instance {
            fields,
            methods: indexed(def.nodes("methods"))?,
        })))
    }
    fn call(&mut self, expr: &'a Node, scope: &Scope<'a>, depth: usize) -> Option<Binding<'a>> {
        let mut receiver = None;
        let callable = match expr.kind.as_str() {
            "Call" => Binding::Function(self.functions.get(expr.str("callee")?).copied()?),
            "MethodCall" => {
                let Binding::Object(object) =
                    self.expression(expr.node("object")?, scope, depth + 1, None)?
                else {
                    return None;
                };
                let method = *object.methods.get(expr.str("property")?)?;
                receiver = Some(object);
                Binding::Function(method)
            }
            "Invoke" => self.expression(expr.node("target")?, scope, depth + 1, None)?,
            "ObjectConstruction" => Binding::Nothing,
            _ => return None,
        };
        let args = expr
            .nodes("arguments")
            .into_iter()
            .map(|v| self.expression(v, scope, depth + 1, None)?.value())
            .collect::<Option<Vec<_>>>()?;
        match callable {
            Binding::Nothing if expr.is("ObjectConstruction") => {
                self.construct(expr.str("className")?, args)
            }
            Binding::Lambda(lambda, captured) => {
                let local = bind(lambda.texts("parameters"), args, (*captured).clone())?;
                self.expression(lambda.node("body")?, &local, depth + 1, None)
            }
            Binding::Function(f) if matches!(f.kind.as_str(), "Function" | "InstanceMethod") => {
                let keys = f
                    .nodes("parameters")
                    .into_iter()
                    .map(|p| p.str("name").map(str::to_owned))
                    .collect::<Option<Vec<_>>>()?;
                let local = bind(keys, args, Scope::new())?;
                self.statements(f.node("body")?, local, depth + 1, receiver.as_deref())
            }
            _ => None,
        }
    }
    fn expression(
        &mut self,
        expr: &'a Node,
        scope: &Scope<'a>,
        depth: usize,
        receiver: Option<&Instance<'a>>,
    ) -> Option<Binding<'a>> {
        self.budget = self.budget.checked_sub(1)?;
        if depth > 16 {
            return None;
        }
        let mut get = |v| self.expression(v, scope, depth + 1, receiver);
        match expr.kind.as_str() {
            "Number" => {
                integer_literal(expr).filter(|v| *v != 0.0 || v.is_sign_positive())?;
                Some(Binding::Integer(expr.clone()))
            }
            "Name" => scope.get(expr.str("name")?).cloned(),
            "FunctionReference" => Some(Binding::Function(
                self.functions.get(expr.str("name")?).copied()?,
            )),
            "Lambda" => Some(Binding::Lambda(expr, Rc::new(scope.clone()))),
            "ObjectFieldRead" if expr.node("object")?.is("ObjectSelf") => {
                // Preserve the read if a subsequent call mutates the receiver.
                let field = receiver?.fields.get(expr.str("property")?)?;
                Some(Binding::Integer(self.column(binary(
                    "add",
                    name(field.as_str()),
                    number(0.0),
                ))?))
            }
            "ArrayLiteral" => {
                let elements = expr.nodes("elements");
                if elements.len() > 16 {
                    return None;
                }
                Some(Binding::Array(
                    elements
                        .into_iter()
                        .map(|v| get(v)?.scalar())
                        .collect::<Option<Vec<_>>>()?,
                ))
            }
            "Index" => {
                let Binding::Array(array) = get(expr.node("array")?)? else {
                    return None;
                };
                let index = integer_literal(&get(expr.node("index")?)?.scalar()?)?;
                if index < 0.0 {
                    return None;
                }
                array.get(index as usize).cloned().map(Binding::Integer)
            }
            "Binary" if matches!(expr.str("operator")?, "multiply" | "add" | "subtract") => {
                let left = get(expr.node("left")?)?.scalar()?;
                let right = get(expr.node("right")?)?.scalar()?;
                Some(Binding::Integer(self.column(binary(
                    expr.str("operator")?,
                    left,
                    right,
                ))?))
            }
            _ => self.call(expr, scope, depth),
        }
    }
    fn statements(
        &mut self,
        body: &'a Node,
        mut scope: Scope<'a>,
        depth: usize,
        receiver: Option<&Instance<'a>>,
    ) -> Option<Binding<'a>> {
        if depth > 16 {
            return None;
        }
        let items = body.nodes("statements");
        for (index, &item) in items.iter().enumerate() {
            self.budget = self.budget.checked_sub(1)?;
            let mut get =
                |field: &str| self.expression(item.node(field)?, &scope, depth + 1, receiver);
            match item.kind.as_str() {
                "Declaration" => {
                    let value = get("value")?.value()?;
                    if scope.insert(item.str("name")?.to_owned(), value).is_some() {
                        return None;
                    }
                }
                "ObjectFieldWrite" if item.node("object")?.is("ObjectSelf") => {
                    let key = receiver?.fields.get(item.str("property")?)?;
                    let value = get("value")?.scalar()?;
                    self.output.push(set(key, value));
                }
                "CountingLoop" if item.get("step").is_none() => {
                    // Bind the callback once and leave the iteration to SQLite.
                    let start = get("start")?.scalar()?;
                    let end = get("end")?.scalar()?;
                    let variable = self.slot()?;
                    let mut local = scope.clone();
                    local.insert(
                        item.str("variable")?.to_owned(),
                        Binding::Integer(name(variable.clone())),
                    );
                    let offset = self.output.len();
                    if !matches!(
                        self.statements(item.node("body")?, local, depth + 1, receiver)?,
                        Binding::Nothing
                    ) {
                        return None;
                    }
                    let body = block(self.output.split_off(offset));
                    self.output.push(
                        Node::new("CountingLoop")
                            .with("variable", variable)
                            .with("start", start)
                            .with("end", end)
                            .with("body", body),
                    );
                }
                "ForEach" => {
                    let Binding::Array(values) = get("array")? else {
                        return None;
                    };
                    for value in values {
                        let mut local = scope.clone();
                        local.insert(item.str("variable")?.to_owned(), Binding::Integer(value));
                        if !matches!(
                            self.statements(item.node("body")?, local, depth + 1, receiver)?,
                            Binding::Nothing
                        ) {
                            return None;
                        }
                    }
                }
                "Evaluate" => {
                    get("expression")?;
                }
                "Print" if item.flag("newline") == Some(true) => {
                    let value = match item.node("value")? {
                        v if v.is("Text") => v.clone(),
                        _ => get("value")?.scalar()?,
                    };
                    self.prints = true;
                    self.output.push(
                        Node::new("Print")
                            .with("value", value)
                            .with("newline", true),
                    );
                }
                "Return" if index + 1 == items.len() => return get("value")?.value(),
                "Blank" | "Comment" => {}
                _ => return None,
            }
        }
        Some(Binding::Nothing)
    }
}

pub(super) fn specialize(program: &Node) -> Option<Node> {
    let main = program.node("main")?;
    if !program.nodes("imports").is_empty()
        || !main.nodes("parameters").is_empty()
        || !program.nodes("mainParameters").is_empty()
    {
        return None;
    }
    let mut needed = false;
    walk(program, |part| {
        needed |= matches!(
            part.kind.as_str(),
            "ObjectConstruction" | "Lambda" | "FunctionReference"
        )
    });
    if !needed {
        return super::sqlite_boolean_calls::boolean_calls(program);
    }
    let mut compiler = Compiler {
        classes: indexed(program.nodes("definitions"))?,
        functions: indexed(program.nodes("functions"))?,
        output: vec![],
        budget: 256,
        count: 0,
        prints: false,
    };
    if !matches!(
        compiler.statements(main, Scope::new(), 0, None)?,
        Binding::Nothing
    ) || compiler.count == 0
        || !compiler.prints
    {
        return None;
    }
    Some(
        program
            .clone()
            .with("definitions", Vec::<Node>::new())
            .with("functions", Vec::<Node>::new())
            .with("main", main.clone().with("statements", compiler.output)),
    )
}
