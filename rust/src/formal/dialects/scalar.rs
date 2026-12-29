//! Scalar function forms share the existing expression, name and layout rules.
use super::{Emitter, EmitterDialect, Parsed, Parser, ParserDialect, Result};
use crate::formal::emitter::{Format, field};
use crate::formal::lexer::TokenType;
use crate::meta::{GrammarError, Node, Value};

mod borrows;
mod counters;
mod elixir_callbacks;
mod handles;
mod io;
mod workers;
pub(super) struct Scalar;

// Native use trees bind names in executable code. Keep them separate
// from AnTT imports, including aliases inside multiline groups.
fn use_path(p: &mut Parser, depth: usize) -> Parsed<String> {
    if depth > 64 {
        return Err(GrammarError::syntax(
            "Import group nesting too deep",
            p.current().line,
        ));
    }
    p.skip_newlines();
    let mut path = String::new();
    if p.accept("::") {
        path.push_str("::");
    }
    loop {
        p.skip_newlines();
        if p.accept("*") {
            path.push('*');
            return Ok(path);
        }
        if p.accept("{") {
            let mut members = Vec::new();
            p.skip_newlines();
            while !p.is("}") {
                members.push(use_path(p, depth + 1)?);
                p.skip_newlines();
                if !p.accept(",") {
                    break;
                }
                p.skip_newlines();
            }
            p.expect("}")?;
            path.push('{');
            path.push_str(&members.join(", "));
            path.push('}');
            return Ok(path);
        }
        path.push_str(&p.expect_name()?);
        p.skip_newlines();
        if !p.accept("::") {
            if p.accept("as") {
                p.skip_newlines();
                path.push_str(" as ");
                path.push_str(&p.expect_name()?);
            }
            return Ok(path);
        }
        path.push_str("::");
    }
}

impl ParserDialect for Scalar {
    fn item(&self, p: &mut Parser) -> Parsed {
        let offset = usize::from(p.is("pub"));
        if p.syntax.id != "rattle" || !(p.is_at("use", offset) || p.is_at("mod", offset)) {
            return p.base_item();
        }
        let prefix = if p.accept("pub") { "pub " } else { "" };
        let text = if p.accept("mod") {
            p.skip_newlines();
            format!("{prefix}mod {}", p.expect_name()?)
        } else {
            p.expect("use")?;
            p.skip_newlines();
            format!("{prefix}use {}", use_path(p, 0)?)
        };
        p.skip_newlines();
        p.expect(";")?;
        Ok(Node::new("Import").with("text", text))
    }

    fn items(&self, p: &mut Parser, done: &dyn Fn(&Parser) -> bool) -> Parsed<Vec<Node>> {
        let items = p.base_items(done)?;
        Ok(if p.syntax.id == "kova" {
            counters::name_counters(p, items)
        } else {
            items
        })
    }

    fn program(&self, p: &mut Parser) -> Parsed {
        let program = p.base_program()?;
        if p.syntax.id != "kova" {
            return Ok(program);
        }
        let program = crate::formal::scalar::reader::attached_calls(program, p.current().line)?;
        let mut items = program.node_list("items");
        let count = items.len();
        items.retain(|item| !(item.is("Import") && item.str("text") == Some("import std::math")));
        if count == items.len() {
            let mut power = false;
            crate::meta::walk(&program, |item| {
                power |= item.is("Call") && item.str("callee") == Some("math::pow")
            });
            if power {
                return Err(GrammarError::syntax(
                    "Expected import std::math for math::pow",
                    p.current().line,
                ));
            }
            return Ok(program);
        }
        Ok(program.with("items", items))
    }

    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.syntax.preserve_borrows
            && let Some(attributes) = crate::formal::rattle_contracts::outer_attributes(p)?
        {
            let mut value = p.statement()?;
            if value.is("Evaluate") && unterminated(p, p.position) {
                value.kind = "RattleYield".to_owned();
            }
            return Ok(Node::new("RattleAttributed")
                .with("attributes", attributes)
                .with("value", value));
        }
        if p.kind(0) == TokenType::RattleClause && p.value(0).starts_with("prove!") {
            return crate::formal::rattle_contracts::proof_statement(p);
        }
        if p.kind(0) == TokenType::LocalItem {
            return crate::formal::rattle_contracts::read_local(&p.next_value()?);
        }
        if p.syntax.preserve_borrows && pattern_assignment(p) {
            let pattern = crate::formal::rattle_contracts::read_pattern(p, 0)?;
            p.expect("=")?;
            let value = p.expression()?;
            p.expect(";")?;
            return Ok(Node::new("RattlePatternStore")
                .with("pattern", pattern)
                .with("value", value));
        }
        if p.syntax.preserve_borrows {
            if (p.is("break") && !matches!(p.value(1), ";" | "}"))
                || (p.is("continue") && p.kind(1) == TokenType::Name && p.value(1).starts_with("'"))
            {
                let jump = match_operand(p)?;
                p.end_statement()?;
                return Ok(jump);
            }
            if crate::formal::rattle_contracts::labelled(p) && matches!(p.value(2), "for" | "while")
            {
                let label = p.next_value()?;
                p.expect(":")?;
                if p.is("while") {
                    return Ok(p.while_statement()?.with("label", &label[1..]));
                }
                p.expect("for")?;
                return Ok(native_for(p)?.with("label", &label[1..]));
            }
            if p.accept("for") {
                return native_for(p);
            }
        }
        if p.syntax.preserve_borrows
            && p.is("let")
            && (matches!(p.value(1), "(" | "[" | "&" | "ref" | "_")
                || special_binding(p)
                || (p.is_at("pin", 1) && p.kind(2) == TokenType::Name)
                || (p.kind(1) == TokenType::Name
                    && matches!(p.value(2), "(" | "::" | "{" | ";" | ":" | "@"))
                || (p.is_at("mut", 1)
                    && p.kind(2) == TokenType::Name
                    && matches!(p.value(3), ";" | ":" | "@")))
        {
            p.position += 1;
            let discard = p.is("_") && p.is_at("=", 1);
            let mut binding = local_pattern(crate::formal::rattle_contracts::read_pattern(p, 0)?);
            if p.accept(":") {
                binding.set(
                    "annotation",
                    crate::formal::rattle_contracts::type_annotation(p, "binding")?,
                );
            }
            if p.accept("=") {
                p.skip_newlines();
                let value = p.expression()?;
                p.skip_newlines();
                if discard && !p.is("else") {
                    p.end_statement()?;
                    return Ok(Node::new("RattleDiscard").with("value", value));
                }
                binding.set("value", value);
                if p.accept("else") {
                    if !p.is("{") {
                        return Err(GrammarError::syntax(
                            "Expected block after let else",
                            p.current().line,
                        ));
                    }
                    binding.set("otherwise", value_branch(p)?);
                }
            }
            p.expect(";")?;
            return Ok(binding);
        }
        // A tail fn expression would otherwise be read as a command call.
        if p.syntax.id == "elixir" && p.is("fn") {
            let expression = p.expression()?;
            p.end_statement()?;
            return Ok(Node::new("Evaluate").with("expression", expression));
        }
        p.base_statement()
    }

    // Rattle combines scalar tail expressions with Rust borrowing syntax.
    fn primary(&self, p: &mut Parser) -> Parsed {
        if p.syntax.id == "rattle" {
            if p.syntax.preserve_borrows
                && p.is("let")
                && p.position > 0
                && matches!(
                    p.tokens[p.position - 1].value.as_str(),
                    "if" | "while" | "&&"
                )
            {
                p.position += 1;
                let pattern = crate::formal::rattle_contracts::read_pattern(p, 0)?;
                p.expect("=")?;
                // Leave && to the condition so the binding scopes the next test.
                return Ok(Node::new("RattleLet")
                    .with("pattern", pattern)
                    .with("value", p.binary(2)?));
            }
            if p.syntax.preserve_borrows
                && let Some(mut value) = crate::formal::rattle_contracts::qualified_block(p)
            {
                if value.flag("async") == Some(true) {
                    let conditions = crate::formal::rattle_contracts::closure_conditions(p)?;
                    if !conditions.is_empty() {
                        value.set("conditions", conditions);
                    }
                }
                return Ok(value.with("body", value_branch(p)?));
            }
            if p.syntax.preserve_borrows && record_start(p) {
                return record_value(p);
            }
            if p.syntax.preserve_borrows && p.accept("matches!") {
                return matches_value(p);
            }
            if p.syntax.preserve_borrows && p.accept("match") {
                return match_value(p);
            }
            if p.syntax.preserve_borrows
                && p.kind(0) == TokenType::Name
                && matches!(p.value(0), "return" | "break" | "continue")
            {
                return match_operand(p);
            }
            if p.syntax.preserve_borrows && p.accept("if") {
                return if_value(p);
            }
            if p.syntax.preserve_borrows && ["move", "||", "|"].iter().any(|word| p.is(word)) {
                return read_closure(p);
            }
            super::rust::Rust.primary(p)
        } else if p.syntax.id == "elixir" {
            elixir_callbacks::primary(p)
        } else {
            p.base_primary()
        }
    }

    fn postfix(&self, p: &mut Parser) -> Parsed {
        let target = p.base_postfix()?;
        if p.syntax.id == "elixir" {
            elixir_callbacks::invocation(p, target)
        } else {
            Ok(target)
        }
    }

    fn function_definition(&self, p: &mut Parser) -> Parsed {
        let mut method = p.base_function_definition()?;
        if (method.str("name") != Some("main") || p.syntax.id == "rattle")
            && (p.syntax.id == "elixir" || method.str("returnType").is_some())
            && matches!(p.syntax.id, "blood" | "elixir" | "rattle")
            && let Some(Value::Node(body)) = method.fields.get_mut("body")
        {
            let mut procedure = false;
            crate::meta::walk(body, |item| {
                procedure |= item.is("Return") && item.node("value").is_none()
            });
            if !procedure {
                implicit_result(body);
            }
        }
        if matches!(p.syntax.id, "blood" | "kova")
            && let Some(Value::Node(body)) = method.remove("body")
        {
            method.set("body", borrows::borrowed_values(&method, body, true));
        }
        Ok(method)
    }
}

fn implicit_result(body: &mut Node) {
    if body.is("If") {
        if body.node("otherwise").is_some() {
            for arm in ["then", "otherwise"] {
                if let Some(Value::Node(branch)) = body.fields.get_mut(arm) {
                    implicit_result(branch);
                }
            }
        }
        return;
    }
    if let Some(Value::List(statements)) = body.fields.get_mut("statements")
        && let Some(Value::Node(tail)) = statements.iter_mut().rfind(|item| {
            item.as_node()
                .is_some_and(|s| !matches!(s.kind.as_str(), "Comment" | "Blank"))
        })
    {
        if tail.is("If") {
            implicit_result(tail);
        } else if tail.is("Evaluate")
            && !matches!(
                tail.node("expression").and_then(|x| x.str("callee")),
                Some(
                    "puts"
                        | "print"
                        | "IO.puts"
                        | "IO.write"
                        | "println!"
                        | "print!"
                        | "std.sys.Stdio.write_out"
                        | "std.sys.Stdio.write_err_bytes"
                        | "eprint!"
                        | "eprintln!"
                )
            )
            && let Some(result) = tail.remove("expression")
        {
            tail.kind = "Return".to_owned();
            tail.set("value", result);
        }
    }
}

fn unsupported(e: &Emitter, kind: &str) -> GrammarError {
    GrammarError::new(format!("Unsupported {} scalar construct: {kind}", e.id()))
}

fn scalar_type(e: &Emitter, ty: &str) -> Result<&'static str> {
    let types = e.syntax.types.ok_or_else(|| unsupported(e, ty))?;
    match ty {
        "integer" => Ok(types.integer),
        "map" => Ok("UtCollection"),
        "array<text>" if e.id() == "kova" => Ok("List<String>"),
        "array<text>" if e.id() == "blood" => Ok("Vec<str>"),
        "array<real>" if e.id() == "kova" => Ok("List<f64>"),
        "array<real>" if e.id() == "blood" => Ok("Vec<f64>"),
        "array" if e.id() == "kova" => Ok("List<i64>"),
        "array" if e.id() == "blood" => Ok("Vec<i64>"),
        "thread-handle" if e.id() == "blood" => Ok("std.sys.Thread<i64>"),
        "thread-handle" if e.id() == "kova" => Ok("UtThreadHandle"),
        "tcp-listener" | "tcp-stream" if e.id() == "blood" => Ok("std.os.Fd"),
        "tcp-listener" if e.id() == "kova" => Ok("net::Listener"),
        "tcp-stream" if e.id() == "kova" => Ok("net::Connection"),
        "real" if matches!(e.id(), "kova" | "blood") => Ok("f64"),
        "boolean" => Ok(types.boolean),
        "text" => Ok(types.text),
        "nothing" => Ok(types.nothing),
        _ => Err(unsupported(e, ty)),
    }
}

fn agda_value(e: &mut Emitter, v: &Node) -> Result<String> {
    match v.kind.as_str() {
        "Call" => {
            let mut pieces = vec![v.str("callee").unwrap_or_default().to_owned()];
            for arg in v.nodes("arguments") {
                pieces.push(format!("({})", agda_value(e, arg)?));
            }
            Ok(pieces.join(" "))
        }
        "Binary" => {
            let op = match v.str("operator") {
                Some("add") => "+",
                Some("divide") => "/",
                Some("remainder") => "%",
                Some("multiply") => "*",
                Some("less") => "<ᵇ",
                Some("lessOrEqual") => "≤ᵇ",
                Some("and") => "∧",
                Some("or") => "∨",
                Some("equal") => "≡ᵇ",
                _ => return Err(unsupported(e, &v.kind)),
            };
            Ok(format!(
                "({}) {op} ({})",
                agda_value(e, field(v, "left")?)?,
                agda_value(e, field(v, "right")?)?
            ))
        }
        "Name" | "Number" | "Text" | "Boolean"
            if v.number("value").is_none_or(|x| x >= 0.0) && v.str("type") != Some("real") =>
        {
            e.expression(v)
        }
        _ => Err(unsupported(e, &v.kind)),
    }
}

fn output_string(e: &mut Emitter, v: &Node, newline: bool) -> Result<String> {
    let sigil = if e.id() == "elixir" { "#" } else { "$" };
    let parts = if v.is("Interpolation") {
        v.nodes("parts")
    } else {
        vec![v]
    };
    let mut result = String::from("\"");
    for part in parts {
        if part.is("Text") {
            result.push_str(&e.escape(part.str("value").unwrap_or_default(), Format::None));
        } else {
            result.push_str(sigil);
            result.push('{');
            let expression = if matches!(e.id(), "kova" | "blood") && part.is("Binary") {
                let typed = crate::meta::rewrite(part.clone(), |mut item| {
                    if item.is("Number") {
                        item.set("fieldLiteral", true);
                    }
                    item
                });
                e.expression(&typed)?
            } else {
                e.expression(part)?
            };
            if matches!(e.id(), "kova" | "blood") && part.is("Number") {
                let ty = scalar_type(e, part.str("type").unwrap_or_default())?;
                if e.id() == "kova" {
                    result.push_str(&format!("{ty}({expression})"));
                } else {
                    result.push_str(&expression);
                    result.push_str(ty);
                }
            } else {
                result.push_str(&expression);
            }
            result.push('}');
        }
    }
    if newline {
        result.push_str("\\n");
    }
    result.push('"');
    Ok(result)
}

fn value(e: &mut Emitter, v: &Node) -> Result<String> {
    if e.id() == "agda" {
        agda_value(e, v)
    } else if v.is("Interpolation") {
        output_string(e, v, false)
    } else {
        e.expression(v)
    }
}

// Indexed text is borrowed. A stored or returned value needs its own copy.
fn owned_value(e: &mut Emitter, v: &Node) -> Result<String> {
    let code = value(e, v)?;
    if matches!(e.id(), "blood" | "kova") && v.is("Index") && v.str("type") == Some("text") {
        return Ok(format!("{code}.clone()"));
    }
    Ok(code)
}

fn agda_function(e: &mut Emitter, f: &Node) -> Result<()> {
    let statements = field(f, "body")?.nodes("statements");
    let mut actions = statements
        .iter()
        .filter(|s| !matches!(s.kind.as_str(), "Comment" | "Blank"));
    if !actions.next().is_some_and(|s| s.is("Return")) || actions.next().is_some() {
        return Err(unsupported(e, "non-expression function"));
    }
    let name = f.str("name").unwrap_or_default();
    let mut names = vec![name];
    let mut types = Vec::new();
    for arg in f.nodes("parameters") {
        names.push(arg.str("name").unwrap_or_default());
        types.push(scalar_type(e, arg.str("type").unwrap_or_default())?);
    }
    types.push(scalar_type(e, f.str("returnType").unwrap_or_default())?);
    e.line(&format!("{name} : {}", types.join(" → ")));
    for s in statements {
        if s.is("Return") {
            let rhs = agda_value(e, field(s, "value")?)?;
            e.line(&format!("{} = {rhs}", names.join(" ")));
        } else {
            e.statement(s)?;
        }
    }
    Ok(())
}

// A status-only Kova main has no I/O capability or error union.
fn kova_status(body: &Node) -> bool {
    body.str("returnType") == Some("integer")
        && matches!(body.nodes("statements").as_slice(), [exit] if exit.is("Return") && exit.node("value").is_some_and(|n| n.is("Number")))
}

fn agda_action(e: &mut Emitter, s: &Node) -> Result<String> {
    match s.kind.as_str() {
        "Block" => match s.nodes("statements").as_slice() {
            [one] => agda_action(e, one),
            _ => Err(unsupported(e, "action sequence")),
        },
        "Print" => Scalar.print(e, s),
        "If" => {
            let test = agda_value(e, field(s, "condition")?)?;
            let yes = agda_action(e, field(s, "then")?)?;
            let no = agda_action(e, field(s, "otherwise")?)?;
            Ok(format!("if ({test}) then ({yes}) else ({no})"))
        }
        "CountingLoop" => {
            let var = s.str("variable").unwrap_or_default();
            let start = agda_value(e, field(s, "start")?)?;
            let end = agda_value(e, field(s, "end")?)?;
            let action = agda_action(e, field(s, "body")?)?;
            Ok(format!(
                "flip visit (drop ({start}) (upTo ({end}))) (λ {var} → {action})"
            ))
        }
        _ => Err(unsupported(e, &s.kind)),
    }
}

fn state_tuple(node: &Node) -> String {
    fn visit(node: &Node, locals: &mut Vec<String>, names: &mut Vec<String>) {
        match node.kind.as_str() {
            "Block" => {
                let mut scope = locals.clone();
                for item in node.nodes("statements") {
                    visit(item, &mut scope, names);
                }
            }
            "Declaration" => locals.push(node.str("name").unwrap_or_default().into()),
            "Assignment" | "IndexAssignment" | "ArrayAppend" => {
                let binding = node.node("array").unwrap_or(node);
                let name = binding.str("name").unwrap_or_default().to_owned();
                if !locals.contains(&name) && !names.contains(&name) {
                    names.push(name);
                }
            }
            "If" | "While" | "CountingLoop" | "ForEach" => {
                for field in ["then", "otherwise", "body"] {
                    if let Some(child) = node.node(field) {
                        visit(child, locals, names);
                    }
                }
            }
            _ => {}
        }
    }
    let mut names = vec![];
    visit(node, &mut vec![], &mut names);
    format!("{{{}}}", names.join(", "))
}

// Each reduction catches only transfers of its own accumulator. A tagged
// function return still propagates through every surrounding reduction.
fn controlled_loop(e: &mut Emitter, s: &Node, items: Option<&str>) -> Result<bool> {
    use crate::meta::loop_control::current_loop_control;
    let body = field(s, "body")?;
    if current_loop_control(body, "break").is_none()
        && current_loop_control(body, "continue").is_none()
    {
        return Ok(false);
    }
    let tuple = state_tuple(s);
    let var = s.str("variable").unwrap_or("_");
    let sequence = items.map_or_else(
        || "Stream.cycle([nil])".to_string(),
        |items| format!("({items})"),
    );
    e.open_block(&format!(
        "{tuple} = Enum.reduce_while {sequence}, {tuple}, fn {var}, {tuple} ->"
    ));
    e.open_block("try do");
    if items.is_none() {
        let test = e.condition(field(s, "condition")?)?;
        e.open_block(&format!("if {test} do"));
    }
    let controlled = crate::meta::rewrite(body.clone(), |mut node| {
        if node.is("LoopControl") {
            node.set("loopState", tuple.clone());
        }
        node
    });
    e.body(&controlled)?;
    e.line(&format!("{{:cont, {tuple}}}"));
    if items.is_none() {
        e.depth -= 1;
        e.line("else");
        e.depth += 1;
        e.line(&format!("{{:halt, {tuple}}}"));
        e.close_block();
    }
    e.depth -= 1;
    e.line("catch");
    e.depth += 1;
    e.line("{:ut_loop, result} -> result");
    e.close_block();
    e.close_block();
    Ok(true)
}

fn comprehension(e: &mut Emitter, s: &Node, items: &str) -> Result<()> {
    if controlled_loop(e, s, Some(items))? {
        return Ok(());
    }
    let tuple = state_tuple(s);
    let var = s.str("variable").unwrap_or_default();
    let header = format!("for {var} <- {items}");
    if tuple == "{}" {
        e.open_block(&format!("{header} do"));
        e.body(field(s, "body")?)?;
    } else {
        e.open_block(&format!("{tuple} = {header}, reduce: {tuple} do"));
        e.open_block(&format!("{tuple} ->"));
        e.body(field(s, "body")?)?;
        e.line(&tuple);
        e.depth -= 1;
    }
    e.close_block();
    Ok(())
}

impl EmitterDialect for Scalar {
    fn expression_in(&self, e: &mut Emitter, item: &Node, parent: f64) -> Result<String> {
        if matches!(e.id(), "kova" | "blood" | "elixir") && item.is("Interpolation") {
            return output_string(e, item, false);
        }
        io::call(e, item, parent)
    }
    fn binary(&self, e: &mut Emitter, expr: &Node, parent: f64) -> Result<String> {
        if e.id() == "elixir"
            && let Some(op @ ("divide" | "remainder")) = expr.str("operator")
        {
            let fun = if op == "divide" { "div" } else { "rem" };
            let lhs = e.expression(field(expr, "left")?)?;
            let rhs = e.expression(field(expr, "right")?)?;
            return Ok(format!("{fun}({lhs}, {rhs})"));
        }
        e.base_binary(expr, parent)
    }

    fn print(&self, e: &mut Emitter, s: &Node) -> Result<String> {
        let v = field(s, "value")?;
        let newline = s.flag("newline").unwrap_or(false);
        match e.id() {
            "agda" => {
                let arg = value(e, v)?;
                let text = if v.str("type") == Some("text") {
                    arg
                } else if v.str("type") == Some("boolean") {
                    format!("showBool ({arg})")
                } else {
                    format!("show ({arg})")
                };
                let call = if newline { "putStrLn" } else { "putStr" };
                Ok(format!("{call} ({text})"))
            }
            "elixir" => {
                let call = if newline { "puts" } else { "write" };
                Ok(format!("IO.{call}({})", value(e, v)?))
            }
            "kova" => Ok(format!(
                "try stdout::print({}, io)",
                output_string(e, v, newline)?
            )),
            _ => Ok(format!(
                "std.sys.Stdio.write_out({})?",
                output_string(e, v, newline)?
            )),
        }
    }

    fn terminator(&self, _: &Emitter) -> &'static str {
        ""
    }

    fn if_statement(&self, e: &mut Emitter, s: &Node) -> Result<()> {
        if e.id() == "agda" {
            let action = agda_action(e, s)?;
            e.line(&action);
            return Ok(());
        }
        if e.id() != "elixir" {
            return e.base_if_statement(s);
        }
        let test = e.condition(field(s, "condition")?)?;
        let tuple = state_tuple(s);
        let state = tuple != "{}";
        let prefix = if state {
            format!("{tuple} = ")
        } else {
            String::new()
        };
        e.open_block(&format!("{prefix}if {test} do"));
        e.body(field(s, "then")?)?;
        if state {
            e.line(&tuple);
        }
        if state || s.node("otherwise").is_some() {
            e.depth -= 1;
            e.line("else");
            e.depth += 1;
            if let Some(otherwise) = s.node("otherwise") {
                if otherwise.is("If") {
                    e.statement(otherwise)?;
                } else {
                    e.body(otherwise)?;
                }
            }
            if state {
                e.line(&tuple);
            }
        }
        e.close_block();
        Ok(())
    }

    fn counting_loop(&self, e: &mut Emitter, s: &Node) -> Result<()> {
        let start = field(s, "start")?;
        let end = field(s, "end")?;
        match e.id() {
            "agda" => {
                let action = agda_action(e, s)?;
                e.line(&action);
            }
            "elixir" => {
                let from = e.expression(start)?;
                let to = e.expression_in(end, 5.0)?;
                return comprehension(e, s, &format!("{from}..({to} - 1)//1"));
            }
            "kova" => {
                if let Some(note) = counters::counter_note(s) {
                    e.line(&note);
                    return e.base_counting_loop(&s.clone().with("variable", "_"));
                }
                return e.base_counting_loop(s);
            }
            _ => return e.base_counting_loop(s),
        }
        Ok(())
    }

    fn statement(&self, e: &mut Emitter, s: &Node) -> Result<()> {
        // Restrict the suffix to simple text that cannot borrow the receiver.
        if e.id() == "kova"
            && s.is("Assignment")
            && let Some(name) = s.str("name")
            && let Some(item) = s.node("value")
            && item.is("Interpolation")
            && let [first, suffix] = item.nodes("parts").as_slice()
            && first.is("Name")
            && first.str("name") == Some(name)
            && first.str("type") == Some("text")
            && (suffix.is("Text")
                || (suffix.is("Name")
                    && suffix.str("type") == Some("text")
                    && suffix.str("name") != Some(name)))
        {
            let argument = value(e, suffix)?;
            e.line(&format!("{name}->append({argument})"));
            return Ok(());
        }
        if e.id() == "elixir" && s.is("ForEach") {
            let items = e.expression(field(s, "array")?)?;
            return comprehension(e, s, &items);
        }
        if e.id() == "elixir"
            && s.is("LoopControl")
            && let Some(tuple) = s.str("loopState")
        {
            let tag = if s.str("action") == Some("break") {
                "halt"
            } else {
                "cont"
            };
            e.line(&format!("throw({{:ut_loop, {{:{tag}, {tuple}}}}})"));
            return Ok(());
        }
        if e.id() == "elixir" && s.is("While") {
            if controlled_loop(e, s, None)? {
                return Ok(());
            }
            let tuple = state_tuple(s);
            let test = e.condition(field(s, "condition")?)?;
            e.open_block(&format!(
                "{tuple} = Enum.reduce_while Stream.cycle([nil]), {tuple}, fn _, {tuple} ->"
            ));
            e.open_block(&format!("if {test} do"));
            e.body(field(s, "body")?)?;
            e.line(&format!("{{:cont, {tuple}}}"));
            e.depth -= 1;
            e.line("else");
            e.depth += 1;
            e.line(&format!("{{:halt, {tuple}}}"));
            e.close_block();
            e.close_block();
            return Ok(());
        }
        let line = match s.kind.as_str() {
            "Comment" | "Blank" | "Print" | "PrintError" | "If" | "While" | "LoopControl"
            | "CountingLoop" | "IndexAssignment" | "ArrayAppend" | "ForEach" => {
                return e.base_statement(s);
            }
            "Return" if s.node("value").is_none() => {
                if e.id() == "elixir" {
                    "throw({:ut_return, nil})".to_owned()
                } else {
                    "return".to_owned()
                }
            }
            "Return" if e.id() == "elixir" && e.depth > 2 => {
                format!("throw({{:ut_return, {}}})", value(e, field(s, "value")?)?)
            }
            "Return" => {
                let prefix = if matches!(e.id(), "kova" | "blood") {
                    "return "
                } else {
                    ""
                };
                format!("{prefix}{}", owned_value(e, field(s, "value")?)?)
            }
            "Evaluate" => value(e, field(s, "expression")?)?,
            "Declaration" | "Assignment" => {
                let mutable = s.flag("mutable") == Some(true);
                let prefix = if e.id() == "agda" {
                    "let "
                } else if s.is("Assignment") || e.id() == "elixir" {
                    ""
                } else if e.id() == "kova" && (mutable || s.flag("elementsAssigned") == Some(true))
                {
                    "var "
                } else {
                    "let "
                };
                let item = field(s, "value")?;
                let annotation = if s.is("Declaration")
                    && ((matches!(e.id(), "kova" | "blood")
                        && (s.flag("copySource") == Some(true)
                            || item.is("Number")
                            || (item.is("Binary")
                                && matches!(s.str("type"), Some("integer" | "real")))))
                        || (e.id() == "blood" && (item.is("NewArray") || item.is("ArrayLiteral"))))
                {
                    format!(": {}", scalar_type(e, s.str("type").unwrap_or_default())?)
                } else {
                    String::new()
                };
                format!(
                    "{prefix}{}{annotation} = {}",
                    s.str("name").unwrap_or_default(),
                    owned_value(e, item)?
                )
            }
            _ => return Err(unsupported(e, &s.kind)),
        };
        e.line(&line);
        Ok(())
    }

    fn function_definition(&self, e: &mut Emitter, f: &Node) -> Result<()> {
        e.comments(f, "comments");
        if e.id() == "agda" {
            return agda_function(e, f);
        }
        let elixir = e.id() == "elixir";
        let name = f.str("name").unwrap_or_default();
        let mut args = Vec::new();
        for p in f.nodes("parameters") {
            let arg = p.str("name").unwrap_or_default();
            args.push(if elixir {
                arg.to_owned()
            } else if let Some(mode) = p.str("handleMode") {
                let ty = scalar_type(e, p.str("type").unwrap_or_default())?;
                if e.id() == "blood" {
                    format!("{mode} {arg}: {ty}")
                } else {
                    format!("{arg}: {mode} {ty}")
                }
            } else if p.flag("writable") == Some(true) {
                if e.id() == "blood" {
                    format!("mut {arg}: UtCollection")
                } else {
                    format!("{arg}: mut UtCollection")
                }
            } else {
                format!(
                    "{arg}: {}",
                    scalar_type(e, p.str("type").unwrap_or_default())?
                )
            });
        }
        if elixir {
            let params = args.join(", ");
            e.line(&format!("def {name}({params}) do"));
        } else {
            let ty = f.str("returnType").unwrap_or("nothing");
            let mut result = String::new();
            if ty != "nothing" {
                result.push_str(if e.id() == "kova" { " " } else { " -> " });
                result.push_str(scalar_type(e, ty)?);
            }
            e.line(&io::signature(e.id(), f, args, result));
        }
        e.depth += 1;
        e.body(field(f, "body")?)?;
        e.depth -= 1;
        if elixir {
            let mut nested = false;
            for statement in field(f, "body")?.nodes("statements") {
                if !statement.is("Return") || statement.node("value").is_none() {
                    crate::meta::walk(statement, |node| nested |= node.is("Return"));
                }
            }
            if nested {
                e.line("catch");
                e.depth += 1;
                e.line("{:ut_return, value} -> value");
                e.depth -= 1;
            }
        }
        e.line(if elixir { "end" } else { "}" });
        Ok(())
    }

    fn program(&self, e: &mut Emitter, p: &Node) -> Result<String> {
        let prepared = matches!(e.id(), "blood" | "kova").then(|| {
            borrows::prepare(
                handles::prepare(io::prepare(p.clone(), e.id()), e.id()),
                e.id(),
            )
        });
        let p = prepared.as_ref().unwrap_or(p);
        e.comments(p, "comments");
        let body = field(p, "main")?;
        let functions = p.nodes("functions");
        let main = !body.nodes("statements").is_empty()
            || (functions.is_empty() && matches!(e.id(), "blood" | "kova"));
        let helpers = crate::formal::runtime_operations::definitions(e);
        let mut math = false;
        if e.id() == "kova" {
            if helpers.iter().any(|line| line.contains("utf8::")) {
                e.line("import std::utf8");
            }
            crate::meta::walk(p, |item| {
                math |= item.is("Binary")
                    && item.str("operator") == Some("power")
                    && item.str("type") == Some("real")
            });
        }
        let wrapped = e.id() == "elixir" && (!functions.is_empty() || !helpers.is_empty());
        match e.id() {
            "agda" => {
                for line in [
                    "{-# OPTIONS --guardedness #-}",
                    "module Main where",
                    "open import Data.Nat.Base using (ℕ; _+_; _*_; _<ᵇ_; _≤ᵇ_; _≡ᵇ_)",
                    "open import Data.List.Base using (drop; upTo)",
                    "open import Agda.Builtin.String renaming (primShowNat to show)",
                    "open import Agda.Builtin.String using (String)",
                    "open import Data.Bool.Base using (Bool; _∧_; _∨_; true; false; if_then_else_)",
                    "open import Data.Bool.Show renaming (show to showBool)",
                    "open import IO using (Main; run; putStr; putStrLn; _>>_)",
                    "open import Function.Base using (flip)",
                    "open IO.List renaming (mapM′ to visit)",
                ] {
                    e.line(line);
                }
                if functions.is_empty() && !main {
                    e.line("open import IO using (return)");
                    e.line("open import Data.Unit.Polymorphic.Base using (tt)");
                    e.line("main : Main");
                    e.line("main = run (return tt)");
                }
                let mut division = false;
                crate::meta::walk(p, |node| {
                    division |= matches!(node.str("operator"), Some("divide" | "remainder"))
                });
                if division {
                    e.line("open import Data.Nat.DivMod using (_/_; _%_)");
                }
            }
            "blood" => e.line("namespace main"),
            "kova"
                if math
                    || (main && !kova_status(body))
                    || p.nodes("functions").iter().any(|f| {
                        f.flag("stdio") == Some(true)
                            || f.flag("fs") == Some(true)
                            || f.flag("net") == Some(true)
                    }) =>
            {
                e.line("import std");
                if math {
                    e.line("import std::math");
                }
                if e.runtime_operations
                    .iter()
                    .any(|(k, _)| *k == "RandomBelow")
                {
                    e.line("import std::random");
                }
                if e.runtime_operations
                    .iter()
                    .any(|(k, _)| k.starts_with("Tcp"))
                {
                    e.line("import std::net");
                }
                if e.runtime_operations.iter().any(|(k, _)| *k == "TcpReceive") {
                    e.line("import std::stream");
                }
                let mut prints = false;
                let mut errors = false;
                crate::meta::walk(p, |item| {
                    prints |= item.is("Print");
                    errors |= item.is("PrintError");
                });
                if errors {
                    e.line("import std::stderr");
                }
                if prints {
                    e.line("import std::stdout");
                }
                if e.runtime_operations.iter().any(|(k, _)| {
                    matches!(*k, "ReadLine" | "ReadCharacter" | "ReadByte" | "WriteByte")
                        || crate::formal::runtime_operations::is_path_operation(k)
                }) {
                    e.line("import std::fs");
                }
                if e.runtime_operations
                    .iter()
                    .any(|(k, _)| *k == "MakeDirectory")
                {
                    e.line("import std::path");
                }
            }
            "elixir" if wrapped => {
                e.line("defmodule Main do");
                e.depth += 1;
            }
            _ => {}
        }
        for line in helpers {
            e.line(&line);
        }
        for f in functions {
            if !e.lines.is_empty() {
                e.blank(1);
            }
            e.function_definition(f)?;
        }
        if main {
            if !e.lines.is_empty() {
                e.blank(1);
            }
            e.comments(p, "mainComments");
            match e.id() {
                "agda" => {
                    e.line("main : Main");
                    e.line("main = run do");
                    e.depth += 1;
                }
                "blood" => {
                    let malformed = if e.runtime_operations.iter().any(|(k, _)| {
                        matches!(
                            *k,
                            "ReadLine"
                                | "ReadCharacter"
                                | "ReadFile"
                                | "ReadFileLines"
                                | "ProcessArguments"
                                | "TcpListen"
                                | "TcpConnect"
                                | "TcpReceive"
                        )
                    }) {
                        ", std.Malformed"
                    } else {
                        ""
                    };
                    e.line(&format!(
                        "pub fn main() fails {{ std.sys.IoError{malformed} }} {{"
                    ));
                    e.depth += 1;
                    e.line(
                        if e.runtime_operations
                            .iter()
                            .any(|(k, _)| *k == "ThreadStart")
                        {
                            "provide { std.sys.Host, std.sys.Threads.Live } {"
                        } else {
                            "provide { std.sys.Host } {"
                        },
                    );
                    e.depth += 1;
                }
                "kova" if kova_status(body) => {
                    e.line("fn main() u8 {");
                    e.depth += 1;
                }
                "kova" => {
                    let args = if e
                        .runtime_operations
                        .iter()
                        .any(|(k, _)| *k == "ProcessArguments")
                    {
                        "args: []String, "
                    } else {
                        ""
                    };
                    let result = if body.str("returnType") == Some("integer") {
                        "u8"
                    } else {
                        ""
                    };
                    e.line(&format!(
                        "fn main({args}io: std::Io) {result}!std::IoError {{"
                    ));
                    e.depth += 1;
                    if !args.is_empty() {
                        e.line("let ut_args = args");
                    }
                }
                "elixir" if wrapped => {
                    e.line("def main() do");
                    e.depth += 1;
                }
                _ => {}
            }
            if e.id() == "kova"
                && e.runtime_operations
                    .iter()
                    .any(|(k, _)| *k == "ThreadStart")
            {
                workers::body(e, p)?;
            } else {
                e.body(body)?;
            }
            if e.id() == "blood" {
                e.depth -= 1;
                e.line("}");
            }
            if matches!(e.id(), "blood" | "kova") {
                e.depth -= 1;
                e.line("}");
            }
            if wrapped {
                e.depth -= 1;
                e.line("end");
            }
        }
        if wrapped {
            e.depth -= 1;
            e.line("end");
            if main {
                e.line("Main.main()");
            }
        }
        Ok(e.lines.render(e.id()))
    }
}

// Keep the body separate from its enclosing call or statement. In particular
// a closure assignment need not end in a semicolon.
fn simple_binding(pattern: &Node) -> Option<Node> {
    let mutable = pattern.str("mode") == Some("mut");
    let item = if mutable {
        *pattern.nodes("patterns").first()?
    } else {
        pattern
    };
    let name = item.str("name")?;
    if item.str("mode") != Some("name") || name.contains("::") {
        return None;
    }
    Some(
        Node::new("RattlePatternName")
            .with("name", name)
            .with("mutable", mutable),
    )
}

fn local_pattern(pattern: Node) -> Node {
    if pattern.str("mode") == Some("tuple")
        && let Some(bindings) = pattern
            .nodes("patterns")
            .into_iter()
            .map(simple_binding)
            .collect::<Option<Vec<_>>>()
        && !bindings.is_empty()
    {
        return Node::new("RattleTupleBinding").with("bindings", bindings);
    }
    Node::new("RattlePatternBinding").with("pattern", pattern)
}

// A let-else follows the initializer. Ignore nested blocks and the else
// of an if-expression, which directly follows its closing brace.
fn special_binding(p: &Parser) -> bool {
    let name = if p.is_at("mut", 1) { 2 } else { 1 };
    if !p.is_at("=", name + 1) {
        return false;
    }
    if p.value(name).starts_with(|c: char| c.is_ascii_uppercase()) {
        return true;
    }
    let mut depth = 0;
    let mut closed = false;
    for i in name + 2.. {
        match (p.kind(i), p.value(i)) {
            (TokenType::End, _) => break,
            (TokenType::Newline, _) => continue,
            (TokenType::Name, "else") if depth == 0 && !closed => return true,
            (TokenType::Symbol, ";" | ")" | "}" | "]") if depth == 0 => break,
            (TokenType::Symbol, "(" | "{" | "[") => depth += 1,
            (TokenType::Symbol, ")" | "}" | "]") => depth -= 1,
            _ => {}
        }
        closed = p.is_at("}", i);
    }
    false
}

fn pattern_assignment(p: &Parser) -> bool {
    if p.is("_") && p.is_at("=", 1) {
        return true;
    }
    if p.is("let") {
        return false;
    }
    let mut pos = 0;
    if p.kind(0) == TokenType::Name {
        pos += 1;
        while p.is_at("::", pos) && p.kind(pos + 1) == TokenType::Name {
            pos += 2;
        }
    }
    if !p.is_at("(", pos) && !p.is_at(if pos == 0 { "[" } else { "{" }, pos) {
        return false;
    }
    let mut depth = 1;
    while depth > 0 {
        pos += 1;
        match p.kind(pos) {
            TokenType::End => return false,
            TokenType::Symbol => match p.value(pos) {
                // A tuple of places uses expression syntax, not binding patterns.
                "*" | "." if p.is("(") => return false,
                "[" if p.is("(") && p.kind(pos - 1) == TokenType::Name => return false,
                "(" | "[" | "{" => depth += 1,
                ")" | "]" | "}" => depth -= 1,
                _ => (),
            },
            _ => (),
        }
    }
    p.is_at("=", pos + 1)
}

// Preserve editable flat bindings and keep structured patterns intact.
fn loop_binding(pattern: Node) -> Node {
    if pattern.str("mode") == Some("&") {
        if let Some(binding) = pattern
            .nodes("patterns")
            .first()
            .and_then(|p| simple_binding(p))
        {
            return binding.with("byRef", true);
        }
    } else if let Some(binding) = simple_binding(&pattern) {
        return binding;
    }
    pattern
}

fn native_for(p: &mut Parser) -> Parsed {
    let reference = p.accept("&");
    let pattern = crate::formal::rattle_contracts::read_pattern(p, 0)?;
    let tuple = pattern.str("mode") == Some("tuple");
    let bindings = if tuple {
        pattern
            .node_list("patterns")
            .into_iter()
            .map(loop_binding)
            .collect::<Vec<_>>()
    } else {
        vec![loop_binding(pattern)]
    };
    p.expect("in")?;
    let mut result = Node::new("RattleFor")
        .with("bindings", bindings)
        .with("byRef", reference)
        .with("tuple", tuple)
        .with("source", p.block_operand(true)?);
    let inclusive = p.accept("..=");
    if inclusive || p.accept("..") {
        result.set("inclusive", inclusive);
        result.set("limit", p.block_operand(false)?);
    }
    Ok(result.with("body", p.block()?))
}

// A branch yields its last unterminated expression to the caller.
// A cfg attribute can leave any one of several expressions in tail position.
fn unterminated(p: &Parser, end: usize) -> bool {
    p.tokens[..end]
        .iter()
        .rev()
        .find(|t| !matches!(t.kind, TokenType::Newline | TokenType::Comment))
        .is_none_or(|t| t.value != ";")
}

fn value_branch(p: &mut Parser) -> Parsed {
    let mut body = p.block()?;
    if unterminated(p, p.position - 1)
        && let Some(Value::List(statements)) = body.fields.get_mut("statements")
        && let Some(Value::Node(tail)) = statements.iter_mut().rfind(|item| {
            item.as_node()
                .is_some_and(|s| !matches!(s.kind.as_str(), "Comment" | "Blank"))
        })
        && tail.is("Evaluate")
    {
        tail.kind = "RattleYield".to_owned();
    }
    Ok(body)
}

// Leave the braces of a condition or a match to the enclosing statement.
fn record_start(p: &Parser) -> bool {
    if p.kind(0) != TokenType::Name {
        return false;
    }
    let mut pos = 1;
    while p.is_at("::", pos) && p.kind(pos + 1) == TokenType::Name {
        pos += 2;
    }
    if !p.is_at("{", pos) || p.at_block_boundary() {
        return false;
    }
    let ty = p.value(pos - 1);
    pos += 1;
    while matches!(p.kind(pos), TokenType::Newline | TokenType::Comment) {
        pos += 1;
    }
    if p.is_at("..", pos) {
        return true;
    }
    if p.kind(pos) == TokenType::Name {
        pos += 1;
        if matches!(p.value(pos), ":" | ",") {
            return true;
        }
    }
    p.is_at("}", pos) && ty.as_bytes().first().is_some_and(u8::is_ascii_uppercase)
}

fn record_value(p: &mut Parser) -> Parsed {
    let mut path = p.expect_name()?;
    while p.accept("::") {
        path.push_str("::");
        path.push_str(&p.expect_name()?);
    }
    p.record_fields(Node::new("RattleRecord").with("name", path))
}

impl Parser {
    pub(crate) fn rattle_value_branch(&mut self) -> Parsed {
        value_branch(self)
    }

    pub(in crate::formal) fn record_fields(&mut self, mut record: Node) -> Parsed {
        let p = self;
        p.expect("{")?;
        let mut fields = Vec::new();
        let mut names = std::collections::HashSet::new();
        let mut base = None;
        p.skip_newlines();
        while !p.is("}") {
            let leading = p.rust_comments()?;
            if p.is("}") {
                record.set("closingComments", leading);
                break;
            }
            if p.accept("..") {
                if !leading.is_empty() {
                    record.set("baseComments", leading);
                }
                base = Some(p.expression()?);
                p.skip_newlines();
                break;
            }
            let field = p.expect_name()?;
            if !names.insert(field.clone()) {
                return Err(GrammarError::syntax(
                    "Duplicate record field",
                    p.peek(0).line,
                ));
            }
            let shorthand = !p.accept(":");
            p.skip_newlines();
            let value = if shorthand {
                crate::meta::name(&field)
            } else {
                p.expression()?
            };
            fields.push(
                Node::new("RattleRecordField")
                    .with_opt("leadingComments", (!leading.is_empty()).then_some(leading))
                    .with("name", field)
                    .with("value", value)
                    .with("shorthand", shorthand),
            );
            p.skip_newlines();
            if !p.accept(",") {
                break;
            }
            p.skip_newlines();
        }
        let closing = p.rust_comments()?;
        if !closing.is_empty() {
            record.set("closingComments", closing);
        }
        p.expect("}")?;
        Ok(record.with("fields", fields).with_opt("base", base))
    }
}

fn matches_value(p: &mut Parser) -> Parsed {
    let end = if p.accept("[") {
        "]"
    } else if p.accept("{") {
        "}"
    } else {
        p.expect("(")?;
        ")"
    };
    p.skip_newlines();
    // A local macro can shadow matches! with a zero-argument rule.
    if p.accept(end) {
        let open = match end {
            ")" => "(",
            "]" => "[",
            _ => "{",
        };
        return crate::formal::rattle_contracts::macro_invocation(&format!("matches!{open}{end}"));
    }
    let value = p.expression()?;
    p.skip_newlines();
    p.expect(",")?;
    p.skip_newlines();
    let pattern = crate::formal::rattle_contracts::read_pattern(p, 0)?;
    p.skip_newlines();
    let guard = if p.accept("if") {
        Some(p.expression()?)
    } else {
        None
    };
    p.skip_newlines();
    p.accept(",");
    p.skip_newlines();
    p.expect(end)?;
    Ok(Node::new("RattleMatches")
        .with("value", value)
        .with("pattern", pattern)
        .with_opt("guard", guard))
}

fn match_operand(p: &mut Parser) -> Parsed {
    if !matches!(p.value(0), "break" | "continue" | "return") || p.kind(0) != TokenType::Name {
        return p.expression();
    }
    let action = p.next_value()?;
    let mut jump = Node::new("RattleJump");
    if action != "return" && p.kind(0) == TokenType::Name && p.value(0).starts_with("'") {
        jump.set("label", &p.next_value()?[1..]);
    }
    p.skip_newlines();
    if action != "continue" && ![",", "}", ";", ")", "]", "=>"].iter().any(|s| p.is(s)) {
        jump.set("value", p.expression()?);
    }
    Ok(jump.with("action", action))
}

fn match_value(p: &mut Parser) -> Parsed {
    let value = p.block_operand(false)?;
    p.skip_newlines();
    p.expect("{")?;
    let mut arms = Vec::new();
    p.skip_newlines();
    while !p.accept("}") {
        if p.kind(0) == TokenType::Comment {
            arms.push(p.item()?);
            p.skip_newlines();
            continue;
        }
        let attributes = crate::formal::rattle_contracts::outer_attributes(p)?;
        let pattern = crate::formal::rattle_contracts::read_pattern(p, 0)?;
        let guard = if p.accept("if") {
            Some(p.expression()?)
        } else {
            None
        };
        p.skip_newlines();
        p.expect("=>")?;
        p.skip_newlines();
        let block = p.is("{");
        let body = if block {
            value_branch(p)?
        } else {
            match_operand(p)?
        };
        arms.push(
            Node::new("RattleArm")
                .with_opt("attributes", attributes)
                .with("pattern", pattern)
                .with_opt("guard", guard)
                .with("body", body),
        );
        p.skip_newlines();
        if !p.accept(",") && !block && !p.is("}") {
            p.expect(",")?;
        }
        p.skip_newlines();
    }
    Ok(Node::new("RattleMatch")
        .with("value", value)
        .with("arms", arms))
}

fn if_value(p: &mut Parser) -> Parsed {
    let test = p.block_operand(false)?;
    let then = value_branch(p)?;
    p.skip_newlines();
    let value = Node::new("RattleIfValue")
        .with("test", test)
        .with("then", then);
    if !p.accept("else") {
        return Ok(value);
    }
    p.skip_newlines();
    let otherwise = if p.accept("if") {
        if_value(p)?
    } else {
        value_branch(p)?
    };
    Ok(value.with("otherwise", otherwise))
}

fn read_closure(p: &mut Parser) -> Parsed {
    use crate::formal::rattle_contracts::{closure_parameters, type_annotation};
    let moved = p.accept("move");
    let parameters = closure_parameters(p)?;
    let result = if p.accept("->") {
        Some(type_annotation(p, "{")?)
    } else {
        None
    };
    p.skip_newlines();
    let conditions = crate::formal::rattle_contracts::closure_conditions(p)?;
    let body = if p.is("{") {
        let mut body = p.block()?;
        let last = p.tokens[..p.position - 1]
            .iter()
            .rev()
            .find(|t| t.kind != crate::formal::lexer::TokenType::Newline);
        if last.is_none_or(|t| t.value != ";") {
            implicit_result(&mut body);
        }
        body
    } else {
        p.expression()?
    };
    Ok(Node::new("RattleClosure")
        .with_opt("conditions", (!conditions.is_empty()).then_some(conditions))
        .with("move", moved)
        .with("parameters", parameters)
        .with_opt("result", result)
        .with("body", body))
}
