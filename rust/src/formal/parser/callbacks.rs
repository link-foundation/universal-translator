//! Keep the distinction between calling a function and calling a variable
//! while the lexer still exposes sigils and the original source spans.
use super::{Parsed, Parser, TokenType};
use crate::meta::{GrammarError, Node, callables::function_type, name, rewrite, walk};
use std::collections::{HashMap, HashSet};

struct CrystalReference {
    target: String,
    types: Vec<String>,
    line: usize,
}

struct DReference {
    target: String,
    params: Vec<Node>,
    returns: bool,
    line: usize,
}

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

    pub(super) fn qualified_callback_type(&self) -> bool {
        match self.syntax.id {
            "groovy" => {
                self.is("groovy")
                    && self.is_at(".", 1)
                    && self.is_at("lang", 2)
                    && self.is_at(".", 3)
                    && self.is_at("Closure", 4)
            }
            "csharp" => {
                self.is("System")
                    && self.is_at(".", 1)
                    && matches!(self.value(2), "Func" | "Action")
            }
            _ => false,
        }
    }

    pub(super) fn callback_primary(&mut self) -> Parsed<Option<Node>> {
        match self.syntax.id {
            "crystal" if self.is("->") && self.kind(1) == TokenType::Name => {
                self.crystal_reference().map(Some)
            }
            "d" if self.is("delegate") => self.d_delegate().map(Some),
            "java" => self.java_reference(),
            "kotlin" if self.is("::") && self.kind(1) == TokenType::Name => {
                self.position += 1;
                Ok(Some(
                    Node::new("FunctionReference").with("name", self.next_value()?),
                ))
            }
            "scala" if self.kind(0) == TokenType::Name && self.is_at("_", 1) => {
                let method = self.next_value()?;
                self.position += 1;
                Ok(Some(Node::new("FunctionReference").with("name", method)))
            }
            "groovy"
                if self.is("this")
                    && self.is_at(".", 1)
                    && self.is_at("&", 2)
                    && self.kind(3) == TokenType::Name =>
            {
                self.position += 3;
                Ok(Some(
                    Node::new("FunctionReference").with("name", self.next_value()?),
                ))
            }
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
    rewrite(program, |mut item| {
        if item.is("Call")
            && item.str("callee") == Some("call_user_func")
            && !functions.contains("call_user_func")
            && let Some((target, args)) = item.node_list("arguments").split_first()
            && matches!(
                target.kind.as_str(),
                "Call" | "Invoke" | "Lambda" | "BlockLambda"
            )
        {
            let mut invocation = Node::new("Invoke")
                .with("target", target.clone())
                .with("arguments", args.to_vec());
            invocation.origin = item.origin;
            return invocation;
        }
        let field = if item.is("Program") { "main" } else { "body" };
        if !functions.is_empty()
            && (item.is("Function") || item.is("Program"))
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
        for (id, method) in &self.functions {
            if let Some(locals) = receivers.get_mut(*id) {
                for parameter in method.nodes("parameters") {
                    if parameter
                        .str("type")
                        .is_some_and(|t| t.starts_with("function<"))
                        && let Some(name) = parameter.str("name")
                    {
                        locals.insert(name.to_owned());
                    }
                }
            }
        }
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
            && let Some(target) = item.str("callee").and_then(|s| {
                if suffix == ".Invoke" {
                    let (receiver, method) = s.rsplit_once('.')?;
                    method.eq_ignore_ascii_case("invoke").then_some(receiver)
                } else {
                    s.strip_suffix(suffix)
                }
            })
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

// R uses the same assigned function syntax for named functions and local lambdas.
// Keep a single returned expression consistent with an inline callback.
fn r_callback(mut item: Node) -> Node {
    if item.is("Block") && item.nodes("statements").iter().any(|n| n.is("Function")) {
        let mut statements = item.node_list("statements");
        for function in statements.iter_mut().filter(|f| f.is("Function")) {
            if let Some(body) = function.node("body")
                && let [only] = body.nodes("statements").as_slice()
                && only.is("Return")
                && only.node("value").is_some()
            {
                function.set("arrow", "expression");
            }
        }
        item.set("statements", statements);
    }
    item
}

fn matlab_callback(item: Node) -> Node {
    if item.is("Call")
        && item.str("callee") == Some("feval")
        && item
            .nodes("arguments")
            .first()
            .is_some_and(|target| !target.is("Text"))
    {
        let mut args = item.node_list("arguments");
        return Node::new("Invoke")
            .with("target", args.remove(0))
            .with("arguments", args);
    }
    item
}

pub(crate) fn read_callbacks(program: Node, language: Option<&str>) -> Node {
    let suffix = match language {
        Some("r") => return rewrite(program, r_callback),
        Some("matlab")
            if !program
                .nodes("functions")
                .iter()
                .any(|f| f.str("name") == Some("feval")) =>
        {
            return rewrite(program, matlab_callback);
        }
        Some("php") => return php_callbacks(program),
        Some("ruby" | "groovy" | "crystal") => ".call",
        Some("java") => ".invoke",
        Some("vb") => ".Invoke",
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

fn generated_name(name: &str, prefix: &str) -> bool {
    name.strip_prefix(prefix)
        .is_some_and(|index| !index.is_empty() && index.bytes().all(|byte| byte.is_ascii_digit()))
}

struct JavaSignature {
    signature: String,
    parameters: Vec<Node>,
    returns: String,
}

// A Java anonymous class can stand for a function reference only when
// invoke forwards every parameter exactly once, in declaration order.
impl Parser {
    fn java_callback_type(&mut self) -> Parsed<String> {
        Ok(format!("source:{}", self.expect_name()?))
    }

    fn java_signature(&mut self) -> Parsed<JavaSignature> {
        let returns = super::source_type(&self.expect_name()?).unwrap_or_default();
        self.expect("invoke")?;
        let params = self.parameter_list()?;
        let mut names = Vec::new();
        let mut types = Vec::new();
        let scalar = |kind: &str| matches!(kind, "integer" | "real" | "boolean" | "text");
        for param in &params {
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
        Ok(JavaSignature {
            signature: function_type(&types, &returns),
            parameters: params,
            returns,
        })
    }

    fn java_factory(&mut self) -> Parsed {
        self.position += 2;
        let kind = self.java_callback_type()?;
        let id = self.expect_name()?;
        self.expect("(")?;
        let mut captures = Vec::new();
        while !self.is(")") {
            self.expect("final")?;
            let ty = super::source_type(&self.expect_name()?);
            captures.push(
                Node::new("Parameter")
                    .with("name", self.expect_name()?)
                    .with_opt("type", ty),
            );
            if !self.accept(",") {
                break;
            }
        }
        self.expect(")")?;
        self.expect("{")?;
        self.skip_newlines();
        self.expect("return")?;
        self.expect("new")?;
        self.expect(kind.trim_start_matches("source:"))?;
        self.expect("(")?;
        self.expect(")")?;
        self.expect("{")?;
        self.skip_newlines();
        self.expect("public")?;
        let method = self.java_signature()?;
        let value = self.lambda_block(&method.parameters, Some(method.returns))?;
        self.skip_newlines();
        self.expect("}")?;
        self.expect(";")?;
        self.skip_newlines();
        self.expect("}")?;
        Ok(Node::new("JavaFactory")
            .with("name", id)
            .with("type", kind)
            .with("signature", method.signature)
            .with("captures", captures)
            .with("value", value))
    }

    pub(super) fn java_interface(&mut self) -> Parsed<Option<Node>> {
        if self.syntax.id != "java"
            || self.class_depth == 0
            || !self.is("private")
            || !generated_name(self.value(2), "Callable$")
        {
            return Ok(None);
        }
        if self.is_at("static", 1) && generated_name(self.value(3), "closure$") {
            return self.java_factory().map(Some);
        }
        if !self.is_at("interface", 1) {
            return Ok(None);
        }
        self.position += 2;
        let kind = self.java_callback_type()?;
        self.expect("{")?;
        let signature = self.java_signature()?.signature;
        self.expect(";")?;
        self.expect("}")?;
        Ok(Some(
            Node::new("JavaCallbackInterface")
                .with("type", kind)
                .with("signature", signature),
        ))
    }

    // The leading dot selects a module function, even if a parameter
    // shadows it. Leave calls to captured or local values in the lambda.
    fn crystal_reference(&mut self) -> Parsed {
        let line = self.current().line;
        self.expect("->")?;
        let target = self.expect_name()?;
        let mut types = Vec::new();
        if self.accept("(") {
            loop {
                let spelling = self.expect_name()?;
                let ty = if spelling == "Int64" {
                    "integer".to_owned()
                } else {
                    super::source_type(&spelling)
                        .ok_or_else(|| GrammarError::syntax("Expected Crystal proc type", line))?
                };
                types.push(ty);
                if !self.accept(",") {
                    break;
                }
            }
            self.expect(")")?;
        }
        self.state::<Vec<CrystalReference>>()
            .push(CrystalReference {
                target: target.clone(),
                types,
                line,
            });
        Ok(Node::new("FunctionReference").with("name", target))
    }

    // Method references can precede the declarations that they specialize.
    pub(super) fn bind_crystal_references(&self, tree: &mut Node) -> Parsed<()> {
        let Some(references) = self.state.get::<Vec<CrystalReference>>() else {
            return Ok(());
        };
        let mut items = tree.node_list("items");
        for reference in references {
            let mismatch =
                || GrammarError::syntax("Mismatched Crystal proc target", reference.line);
            let mut methods = items
                .iter_mut()
                .filter(|f| f.is("Function") && f.str("name") == Some(reference.target.as_str()));
            let method = methods.next().ok_or_else(mismatch)?;
            let mut params = method.node_list("parameters");
            if methods.next().is_some() || params.len() != reference.types.len() {
                return Err(mismatch());
            }
            for (param, ty) in params.iter_mut().zip(&reference.types) {
                if param.str("type").is_some_and(|given| given != ty) {
                    return Err(mismatch());
                }
                param.set("type", ty.clone());
            }
            method.set("parameters", params);
        }
        tree.set("items", items);
        Ok(())
    }

    fn d_delegate(&mut self) -> Parsed {
        self.expect("delegate")?;
        let line = self.current().line;
        let params = self.parameter_list()?;
        if !self.is("{") || !self.is_at(".", if self.is_at("return", 1) { 2 } else { 1 }) {
            return self.lambda_block(&params, None);
        }
        self.expect("{")?;
        let returns = self.accept("return");
        let target = self.forwarding_target(&params)?;
        self.state::<Vec<DReference>>().push(DReference {
            target: target.clone(),
            params,
            returns,
            line,
        });
        Ok(Node::new("FunctionReference").with("name", target))
    }

    pub(super) fn validate_d_references(&self, tree: &Node) -> Parsed<()> {
        let Some(references) = self.state.get::<Vec<DReference>>() else {
            return Ok(());
        };
        let items = tree.nodes("items");
        for reference in references {
            let valid = items
                .iter()
                .find(|f| f.is("Function") && f.str("name") == Some(reference.target.as_str()))
                .is_some_and(|f| {
                    let params = f.nodes("parameters");
                    let mut names = HashSet::new();
                    (f.str("returnType") != Some("nothing")) == reference.returns
                        && params.len() == reference.params.len()
                        && reference.params.iter().zip(params).all(|(p, q)| {
                            names.insert(p.str("name"))
                                && p.str("type").is_some()
                                && p.str("type") == q.str("type")
                        })
                });
            if !valid {
                return Err(GrammarError::syntax(
                    "Mismatched D delegate target",
                    reference.line,
                ));
            }
        }
        Ok(())
    }

    fn java_reference(&mut self) -> Parsed<Option<Node>> {
        if self.class_depth == 0
            || !self.is("new")
            || (!generated_name(self.value(1), "Callable$")
                && !matches!(self.value(1), "UtWorker" | "UtWideWorker"))
        {
            return Ok(None);
        }
        self.position += 1;
        let kind = self.java_callback_type()?;
        self.expect("(")?;
        self.expect(")")?;
        self.expect("{")?;
        self.expect("public")?;
        let method = self.java_signature()?;
        self.expect("{")?;
        if method.returns != "nothing" {
            self.expect("return")?;
        }
        let owner = self.expect_name()?;
        let target = self.forwarding_target(&method.parameters)?;
        self.expect("}")?;
        Ok(Some(
            Node::new("JavaCallback")
                .with("type", kind)
                .with("name", target)
                .with("owner", owner)
                .with("signature", method.signature),
        ))
    }

    fn forwarding_target(&mut self, parameters: &[Node]) -> Parsed<String> {
        self.expect(".")?;
        let target = self.expect_name()?;
        self.expect("(")?;
        for (i, param) in parameters.iter().enumerate() {
            if i > 0 {
                self.expect(",")?;
            }
            self.expect(param.str("name").unwrap_or_default())?;
        }
        self.expect(")")?;
        self.expect(";")?;
        self.expect("}")?;
        Ok(target)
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

struct JavaClass<'a> {
    owner: &'a str,
    methods: HashMap<&'a str, &'a Node>,
    interfaces: HashMap<&'a str, &'a str>,
    factories: HashMap<&'a str, &'a Node>,
}

fn valid_captures(factory: &Node, args: Vec<&Node>, scope: &HashMap<String, String>) -> bool {
    let Some(value) = factory.node("value") else {
        return false;
    };
    let mut used = HashSet::new();
    walk(value, |part| {
        if part.is("Name")
            && let Some(id) = part.str("name")
        {
            used.insert(id.to_owned());
        } else if part.is("Call")
            && let Some(id) = part.str("callee").and_then(|id| id.strip_suffix(".invoke"))
        {
            used.insert(id.to_owned());
        }
    });
    for param in value.texts("parameters") {
        used.remove(&param);
    }
    let captures = factory.nodes("captures");
    captures.len() == args.len()
        && captures.into_iter().zip(args).all(|(param, arg)| {
            let id = param.str("name").unwrap_or_default();
            arg.is_name(id)
                && used.remove(id)
                && scope.get(id).map(String::as_str) == param.str("type")
        })
        && used.is_empty()
}

impl JavaClass<'_> {
    fn value(&mut self, value: &Node, kind: Option<&str>, scope: &HashMap<String, String>) -> Node {
        if value.is("Call")
            && let Some(id) = value.str("callee")
            && let Some(factory) = self.factories.get(id).copied()
            && let Some(ty) = kind
            && factory.str("type") == Some(ty)
            && self.interfaces.get(ty).copied() == factory.str("signature")
            && valid_captures(factory, value.nodes("arguments"), scope)
            && let Some(body) = factory.node("value")
        {
            self.factories.remove(id);
            let mut closure = body.clone();
            closure.origin = value.origin.clone();
            return closure;
        }
        if value.is("JavaCallback")
            && value.str("owner") == Some(self.owner)
            && let Some(ty) = kind
            && value.str("type") == Some(ty)
            && let Some(signature) = value.str("signature")
            && self.interfaces.get(ty) == Some(&signature)
            && let Some(id) = value.str("name")
            && let Some(target) = self.methods.get(id)
            && method_signature(target) == signature
        {
            let mut reference = Node::new("FunctionReference").with("name", id);
            reference.origin = value.origin.clone();
            return reference;
        }
        value.clone()
    }

    fn body(&mut self, item: &Node) -> Node {
        let mut scope: HashMap<_, _> = item
            .nodes("parameters")
            .into_iter()
            .filter_map(|p| Some((p.str("name")?.to_owned(), p.str("type")?.to_owned())))
            .collect();
        let body = rewrite(item.clone(), |mut part| {
            if part.is("Call") && part.str("callee") == Some("CommonLibrary.threadStart") {
                let mut args = part.node_list("arguments");
                if let [value] = args.as_mut_slice()
                    && matches!(
                        value.str("type"),
                        Some("source:UtWorker" | "source:UtWideWorker")
                    )
                {
                    *value = self.value(value, value.str("type"), &scope);
                }
                part.set("arguments", args);
            } else if part.is("Call")
                && let Some(method) = part
                    .str("callee")
                    .and_then(|id| self.methods.get(id))
                    .copied()
            {
                let mut args = part.node_list("arguments");
                for (value, param) in args.iter_mut().zip(method.nodes("parameters")) {
                    *value = self.value(value, param.str("type"), &scope);
                }
                part.set("arguments", args);
            } else if part.is("Declaration") || part.is("Return") {
                if let Some(value) = part.node("value") {
                    let ty = if part.is("Return") {
                        item.str("returnType")
                    } else {
                        part.str("type")
                    };
                    let value = self.value(value, ty, &scope);
                    part.set("value", value);
                }
                if part.is("Declaration")
                    && let (Some(id), Some(ty)) = (part.str("name"), part.str("type"))
                {
                    scope.insert(id.to_owned(), ty.to_owned());
                }
            }
            part
        });
        // rewrite visits arguments before the call. Keep the nominal Java
        // interface until the caller has checked each forwarding method.
        rewrite(body, |mut part| {
            for field in ["type", "returnType"] {
                if let Some(signature) = part.str(field).and_then(|kind| self.interfaces.get(kind))
                {
                    part.set(field, *signature);
                }
            }
            part
        })
    }
}

pub(super) fn java_class_items(items: Vec<Node>, owner: &str) -> Parsed<Vec<Node>> {
    let mut class = JavaClass {
        owner,
        methods: HashMap::new(),
        interfaces: HashMap::new(),
        factories: HashMap::new(),
    };
    for item in &items {
        let id = item.str("name").unwrap_or_default();
        if item.is("JavaCallbackInterface") {
            class.interfaces.insert(
                item.str("type").unwrap_or_default(),
                item.str("signature").unwrap_or_default(),
            );
        } else if item.is("Function") {
            class.methods.insert(id, item);
        } else if item.is("JavaFactory") && class.factories.insert(id, item).is_some() {
            return Err(GrammarError::new("Duplicate Java factory"));
        }
    }
    for worker in ["source:UtWorker", "source:UtWideWorker"] {
        class.interfaces.insert(worker, "function<;integer>");
    }
    let result = items
        .iter()
        .filter(|item| !item.is("JavaCallbackInterface") && !item.is("JavaFactory"))
        .map(|item| class.body(item))
        .collect();
    if !class.factories.is_empty() {
        return Err(GrammarError::new(
            "Expected a matching Java closure factory call",
        ));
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
