//! Keep the distinction between calling a function and calling a variable
//! while the lexer still exposes sigils and the original source spans.
use super::{Parsed, Parser, TokenType};
use crate::meta::{GrammarError, Node, callables::function_type, name, rewrite, walk};
use std::collections::{HashMap, HashSet};

impl Parser {
    fn php_bindings(&mut self) -> Parsed<Vec<String>> {
        let mut ids = Vec::new();
        self.expect("(")?;
        while !self.is(")") {
            if !self.current().sigiled() || ids.contains(&self.current().value) {
                return Err(GrammarError::syntax(
                    "Expected distinct PHP variables",
                    self.current().line,
                ));
            }
            ids.push(self.expect_name()?);
            if !self.accept(",") {
                break;
            }
        }
        self.expect(")")?;
        Ok(ids)
    }

    // Only read lexical captures by value and require the complete use list.
    pub(super) fn php_lambda(&mut self) -> Parsed {
        let line = self.current().line;
        let params = self.php_bindings()?;
        let captures = if self.accept("use") {
            self.php_bindings()?
        } else {
            Vec::new()
        };
        let parameters: Vec<_> = params
            .iter()
            .map(|id| Node::new("Parameter").with("name", id.clone()))
            .collect();
        let result = self.lambda_block(&parameters, None)?;
        let mut free = HashSet::new();
        walk(&result, |part| {
            if part.is("Name")
                && let Some(id) = part.str("name")
                && !params.iter().any(|param| param == id)
            {
                free.insert(id.to_owned());
            }
        });
        if !result.is("Lambda") || free != captures.into_iter().collect() {
            return Err(GrammarError::syntax(
                "Expected PHP value captures to match the closure body",
                line,
            ));
        }
        Ok(result)
    }

    pub(super) fn callback_primary(&mut self) -> Parsed<Option<Node>> {
        match self.syntax.id {
            "java" => self.java_reference(),
            "perl"
                if self.is("\\")
                    && self.is_at("&", 1)
                    && self.kind(2) == TokenType::Name
                    && !self.peek(2).sigiled() =>
            {
                self.position += 2;
                Ok(Some(
                    Node::new("FunctionReference").with("name", self.next_value()?),
                ))
            }
            "ruby"
                if self.is("method")
                    && self.is_at("(", 1)
                    && self.is_at(":", 2)
                    && self.kind(3) == TokenType::Name
                    && self.is_at(")", 4) =>
            {
                let method = self.value(3).to_owned();
                self.position += 5;
                Ok(Some(Node::new("FunctionReference").with("name", method)))
            }
            id @ ("perl" | "php") if self.current().sigiled() => {
                let arrow = id == "perl" && self.is_at("->", 1) && self.is_at("(", 2);
                if arrow || (id == "php" && self.is_at("(", 1)) {
                    let target = name(self.next_value()?);
                    if arrow {
                        self.position += 1;
                    }
                    Ok(Some(
                        Node::new("Invoke")
                            .with("target", target)
                            .with("arguments", self.call_arguments()?),
                    ))
                } else {
                    Ok(None)
                }
            }
            _ => Ok(None),
        }
    }
}

// Only convert a single binding if every read in this scope invokes it.
#[derive(Default)]
struct PhpUses {
    reads: usize,
    calls: usize,
    writes: usize,
}

fn php_stored(
    body: &Node,
    functions: &HashSet<String>,
    invoked: &HashMap<String, Vec<bool>>,
) -> Node {
    let mut usage: HashMap<String, PhpUses> = HashMap::new();
    walk(body, |part| {
        if part.is("Name") || part.is("Assignment") {
            let item = usage
                .entry(part.str("name").unwrap_or_default().to_owned())
                .or_default();
            if part.is("Name") {
                item.reads += 1;
            } else {
                item.writes += 1;
            }
        } else if part.is("Invoke")
            && let Some(id) = part
                .node("target")
                .filter(|target| target.is("Name"))
                .and_then(|target| target.str("name"))
        {
            usage.entry(id.to_owned()).or_default().calls += 1;
        } else if part.is("Call")
            && let Some(positions) = part.str("callee").and_then(|id| invoked.get(id))
        {
            for (arg, &called) in part.nodes("arguments").into_iter().zip(positions) {
                if called
                    && arg.is("Name")
                    && let Some(id) = arg.str("name")
                {
                    usage.entry(id.to_owned()).or_default().calls += 1;
                }
            }
        }
    });
    let mut statements = body.node_list("statements");
    for statement in &mut statements {
        if statement.is("Assignment")
            && statement.str("operator") == Some("=")
            && let Some(item) = statement.str("name").and_then(|id| usage.get(id))
            && item.writes == 1
            && item.calls > 0
            && item.calls == item.reads
            && let Some(value) = statement.node("value").filter(|v| v.is("Text"))
            && let Some(id) = value.str("value").filter(|id| functions.contains(*id))
        {
            let mut reference = Node::new("FunctionReference").with("name", id);
            reference.origin = value.origin.clone();
            statement.set("value", reference);
        }
    }
    body.clone().with("statements", statements)
}

// A string argument is a named callback only in a position invoked as
// $parameter(...), with an actual definition in this program.
fn php_callbacks(program: Node) -> Node {
    let mut invoked = HashMap::new();
    let mut functions = HashSet::new();
    for function in program.nodes("functions") {
        let Some(id) = function.str("name") else {
            continue;
        };
        functions.insert(id.to_owned());
        let Some(body) = function.node("body") else {
            continue;
        };
        let mut targets = HashSet::new();
        walk(body, |item| {
            if item.is("Invoke")
                && let Some(target) = item
                    .node("target")
                    .filter(|target| target.is("Name"))
                    .and_then(|target| target.str("name"))
            {
                targets.insert(target.to_owned());
            }
        });
        if !targets.is_empty() {
            let positions: Vec<_> = function
                .nodes("parameters")
                .into_iter()
                .map(|p| p.str("name").is_some_and(|id| targets.contains(id)))
                .collect();
            invoked.insert(id.to_owned(), positions);
        }
    }
    if functions.is_empty() {
        return program;
    }
    rewrite(program, |mut item| {
        let field = if item.is("Program") { "main" } else { "body" };
        if (item.is("Function") || item.is("Program"))
            && let Some(body) = item.node(field)
        {
            item.set(field, php_stored(body, &functions, &invoked));
        }
        if item.is("Call")
            && let Some(positions) = item.str("callee").and_then(|id| invoked.get(id))
        {
            let mut args = item.node_list("arguments");
            for (arg, &called) in args.iter_mut().zip(positions) {
                if called
                    && arg.is("Text")
                    && let Some(id) = arg.str("value").filter(|id| functions.contains(*id))
                {
                    let mut reference = Node::new("FunctionReference").with("name", id);
                    reference.origin = arg.origin.clone();
                    *arg = reference;
                }
            }
            return item.with("arguments", args);
        }
        item
    })
}

// A .call or .invoke method is an invocation only for a known callback.
struct CallbackMethods<'a> {
    functions: HashMap<&'a str, &'a Node>,
    factories: HashSet<String>,
}

impl CallbackMethods<'_> {
    fn callable(&self, value: &Node, locals: &HashSet<String>) -> bool {
        match value.kind.as_str() {
            "Lambda" | "BlockLambda" => true,
            "FunctionReference" => value
                .str("name")
                .is_some_and(|id| self.functions.contains_key(id)),
            "Name" => value.str("name").is_some_and(|id| locals.contains(id)),
            "Call" => value
                .str("callee")
                .is_some_and(|id| self.factories.contains(id)),
            _ => false,
        }
    }

    fn stored(&self, body: &Node) -> HashSet<String> {
        let mut locals = HashSet::new();
        for part in body.nodes("statements") {
            if (part.is("Assignment") || part.is("Declaration"))
                && let Some(id) = part.str("name")
            {
                if part
                    .node("value")
                    .is_some_and(|v| self.callable(v, &locals))
                {
                    locals.insert(id.to_owned());
                } else {
                    locals.remove(id);
                }
            }
        }
        locals
    }

    fn receivers(&mut self, program: &Node) -> HashMap<String, HashSet<String>> {
        let mut scopes = Vec::new();
        for function in program.nodes("functions") {
            if let (Some(id), Some(body)) = (function.str("name"), function.node("body")) {
                scopes.push((id, body));
                if let Some(last) = body.nodes("statements").last()
                    && last.is("Return")
                    && let Some(value) = last.node("value")
                    && self.callable(value, &self.stored(body))
                {
                    self.factories.insert(id.to_owned());
                }
            }
        }
        if let Some(main) = program.node("main") {
            scopes.push(("", main));
        }
        let mut receivers: HashMap<_, _> = scopes
            .iter()
            .map(|(id, body)| ((*id).to_owned(), self.stored(body)))
            .collect();
        for (scope, body) in scopes {
            walk(body, |part| {
                if part.is("Call")
                    && let Some(id) = part.str("callee")
                    && let Some(function) = self.functions.get(id)
                {
                    for (value, param) in part
                        .nodes("arguments")
                        .into_iter()
                        .zip(function.nodes("parameters"))
                    {
                        if self.callable(value, &receivers[scope])
                            && let Some(parameter) = param.str("name")
                        {
                            receivers
                                .entry(id.to_owned())
                                .or_default()
                                .insert(parameter.to_owned());
                        }
                    }
                }
            });
        }
        receivers
    }
}

fn raise_invocations(
    body: &Node,
    suffix: &str,
    ids: &HashSet<String>,
    factories: &HashSet<String>,
) -> Node {
    rewrite(body.clone(), |item| {
        if item.is("Call")
            && let Some(target) = item.str("callee").and_then(|s| s.strip_suffix(suffix))
        {
            if ids.contains(target) {
                return Node::new("Invoke")
                    .with("target", name(target))
                    .with("arguments", item.node_list("arguments"));
            }
            if target.is_empty()
                && let Some(receiver) = item.nodes("arguments").first()
                && receiver.is("Call")
                && receiver
                    .str("callee")
                    .is_some_and(|id| factories.contains(id))
            {
                let mut args = item.node_list("arguments");
                return Node::new("Invoke")
                    .with("target", args.remove(0))
                    .with("arguments", args);
            }
        }
        item
    })
}

pub(crate) fn read_callbacks(program: Node, language: Option<&str>) -> Node {
    let suffix = match language {
        Some("php") => return php_callbacks(program),
        Some("ruby") => ".call",
        Some("java") => ".invoke",
        _ => return program,
    };
    let mut methods = CallbackMethods {
        functions: program
            .nodes("functions")
            .into_iter()
            .filter_map(|f| Some((f.str("name")?, f)))
            .collect(),
        factories: HashSet::new(),
    };
    let receivers = methods.receivers(&program);
    let factories = methods.factories;
    if factories.is_empty() && receivers.values().all(HashSet::is_empty) {
        return program;
    }
    rewrite(program, |mut part| {
        let (field, id) = match part.kind.as_str() {
            "Function" => ("body", part.str("name").unwrap_or_default()),
            "Program" => ("main", ""),
            _ => return part,
        };
        if let Some(ids) = receivers.get(id)
            && let Some(body) = part.node(field)
        {
            part.set(field, raise_invocations(body, suffix, ids, &factories));
        }
        part
    })
}

// A Java anonymous class can stand for a function reference only when
// invoke forwards every parameter exactly once, in declaration order.
impl Parser {
    fn java_callback_type(&mut self) -> Parsed<String> {
        self.expect("Callable")?;
        self.expect("$")?;
        let index = self.next()?;
        if index.kind != TokenType::Number || !index.value.bytes().all(|byte| byte.is_ascii_digit())
        {
            return Err(GrammarError::syntax(
                "Expected a callback interface number",
                index.line,
            ));
        }
        Ok(format!("source:Callable $ {}", index.value))
    }

    fn java_signature(&mut self) -> Parsed<(String, Vec<String>, bool)> {
        let returns = super::source_type(&self.expect_name()?).unwrap_or_default();
        self.expect("invoke")?;
        let params = self.parameter_list()?;
        let mut names = Vec::new();
        let mut types = Vec::new();
        let scalar = |kind: &str| matches!(kind, "integer" | "real" | "boolean" | "text");
        for param in params {
            let id = param.str("name").unwrap_or_default().to_owned();
            let kind = param.str("type").unwrap_or_default();
            if names.contains(&id) || !scalar(kind) {
                return Err(GrammarError::syntax(
                    "Unsupported callback signature",
                    self.current().line,
                ));
            }
            names.push(id);
            types.push(kind.to_owned());
        }
        if returns != "nothing" && !scalar(&returns) {
            return Err(GrammarError::syntax(
                "Unsupported callback signature",
                self.current().line,
            ));
        }
        Ok((function_type(&types, &returns), names, returns == "nothing"))
    }

    pub(super) fn java_interface(&mut self) -> Parsed<Option<Node>> {
        if self.syntax.id != "java"
            || self.class_depth == 0
            || !self.is("private")
            || !self.is_at("interface", 1)
            || !self.is_at("Callable", 2)
            || !self.is_at("$", 3)
        {
            return Ok(None);
        }
        self.position += 2;
        let kind = self.java_callback_type()?;
        self.expect("{")?;
        let (signature, _, _) = self.java_signature()?;
        self.expect(";")?;
        self.expect("}")?;
        Ok(Some(
            Node::new("JavaCallbackInterface")
                .with("type", kind)
                .with("signature", signature),
        ))
    }

    fn java_reference(&mut self) -> Parsed<Option<Node>> {
        if self.class_depth == 0
            || !self.is("new")
            || !self.is_at("Callable", 1)
            || !self.is_at("$", 2)
        {
            return Ok(None);
        }
        self.position += 1;
        let kind = self.java_callback_type()?;
        self.expect("(")?;
        self.expect(")")?;
        self.expect("{")?;
        self.expect("public")?;
        let (signature, names, procedure) = self.java_signature()?;
        self.expect("{")?;
        if !procedure {
            self.expect("return")?;
        }
        let owner = self.expect_name()?;
        self.expect(".")?;
        let target = self.expect_name()?;
        self.expect("(")?;
        for (i, id) in names.iter().enumerate() {
            if i > 0 {
                self.expect(",")?;
            }
            self.expect(id)?;
        }
        self.expect(")")?;
        self.expect(";")?;
        self.expect("}")?;
        self.expect("}")?;
        Ok(Some(
            Node::new("JavaCallback")
                .with("type", kind)
                .with("name", target)
                .with("owner", owner)
                .with("signature", signature),
        ))
    }
}

fn method_signature(item: &Node) -> String {
    let params: Vec<_> = item
        .nodes("parameters")
        .into_iter()
        .map(|p| p.str("type").unwrap_or_default().to_owned())
        .collect();
    function_type(&params, item.str("returnType").unwrap_or_default())
}

pub(super) fn java_class_items(items: Vec<Node>, owner: &str) -> Parsed<Vec<Node>> {
    let mut interfaces = HashMap::new();
    let mut methods = HashMap::new();
    for item in &items {
        if item.is("JavaCallbackInterface") {
            interfaces.insert(
                item.str("type").unwrap_or_default(),
                item.str("signature").unwrap_or_default(),
            );
        } else if item.is("Function") {
            methods.insert(item.str("name").unwrap_or_default(), item);
        }
    }
    if interfaces.is_empty() {
        return checked_items(items);
    }
    let mut result = Vec::new();
    for item in &items {
        if item.is("JavaCallbackInterface") {
            continue;
        }
        let value = rewrite(item.clone(), |mut part| {
            if part.is("Call")
                && let Some(method) = part.str("callee").and_then(|id| methods.get(id))
            {
                let mut args = part.node_list("arguments");
                for (value, param) in args.iter_mut().zip(method.nodes("parameters")) {
                    if value.is("JavaCallback")
                        && value.str("owner") == Some(owner)
                        && let Some(kind) = value.str("type")
                        && param.str("type") == Some(kind)
                        && let Some(signature) = value.str("signature")
                        && interfaces.get(kind) == Some(&signature)
                        && let Some(id) = value.str("name")
                        && let Some(target) = methods.get(id)
                        && method_signature(target) == signature
                    {
                        let mut reference = Node::new("FunctionReference").with("name", id);
                        reference.origin = value.origin.clone();
                        *value = reference;
                    }
                }
                part.set("arguments", args);
            } else if part.is("Function") {
                let mut params = part.node_list("parameters");
                for p in &mut params {
                    if let Some(signature) = p.str("type").and_then(|kind| interfaces.get(kind)) {
                        p.set("type", *signature);
                    }
                }
                part.set("parameters", params);
            }
            part
        });
        result.push(value);
    }
    checked_items(result)
}

fn checked_items(items: Vec<Node>) -> Parsed<Vec<Node>> {
    for value in &items {
        let mut unmatched = false;
        walk(value, |part| unmatched |= part.is("JavaCallback"));
        if unmatched {
            return Err(GrammarError::new("Mismatched Java callback"));
        }
    }
    Ok(items)
}
