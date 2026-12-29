//! Lower only the parsing view. The concrete tree owns the unmodified tokens.
use crate::formal::lexer::{Token, TokenType};
use crate::formal::parser::Parsed;
use crate::meta::{GrammarError, Node, Value, collections::OPERATIONS, name, rewrite};
use std::collections::{HashMap, HashSet};

fn path_binding(name: &str) -> bool {
    name.starts_with("ut_")
        && crate::formal::runtime_operations::binding_operation(name)
            .is_some_and(crate::formal::runtime_operations::is_path_operation)
}

pub(super) fn code(t: &Token) -> bool {
    matches!(t.kind, TokenType::Symbol | TokenType::Name)
}
pub(super) fn at(ts: &[Token], i: usize, words: &[&str]) -> bool {
    words
        .iter()
        .enumerate()
        .all(|(j, w)| ts.get(i + j).is_some_and(|t| code(t) && t.value == *w))
}
fn changed(t: &Token, value: &str, kind: TokenType) -> Token {
    Token {
        kind,
        value: value.to_owned(),
        ..t.clone()
    }
}
pub(super) fn symbol(t: &Token, value: &str) -> Token {
    changed(t, value, TokenType::Symbol)
}
pub(super) fn word(t: &Token, value: &str) -> Token {
    changed(t, value, TokenType::Name)
}
pub(super) fn close(ts: &[Token], start: usize, left: &str, right: &str) -> Parsed<usize> {
    let mut depth = 0;
    for (i, t) in ts.iter().enumerate().skip(start) {
        if code(t) && t.value == left {
            depth += 1;
        }
        if code(t) && t.value == right {
            depth -= 1;
            if depth == 0 {
                return Ok(i);
            }
        }
    }
    Err(GrammarError::syntax(
        format!("Expected \"{right}\""),
        ts[start].line,
    ))
}

fn application(ts: &[Token], arities: &HashMap<String, usize>, out: &mut Vec<Token>) -> Parsed<()> {
    agda_action(ts, arities, out, 0)
}
fn agda_action(
    ts: &[Token],
    arities: &HashMap<String, usize>,
    out: &mut Vec<Token>,
    depth: usize,
) -> Parsed<()> {
    if depth > 64 {
        return Err(GrammarError::syntax(
            "Too many nested actions",
            ts.first().map_or(1, |t| t.line),
        ));
    }
    let ts = if at(ts, 0, &["flip", "visit"]) {
        &ts[1..]
    } else {
        ts
    };
    if at(ts, 0, &["if", "("]) {
        let test = close(ts, 1, "(", ")")?;
        if at(ts, test + 1, &["then", "("]) {
            let yes = close(ts, test + 2, "(", ")")?;
            if at(ts, yes + 1, &["else", "("]) && close(ts, yes + 2, "(", ")")? == ts.len() - 1 {
                out.push(ts[0].clone());
                nested_application(&ts[1..=test], arities, out, 0)?;
                out.push(symbol(&ts[test + 1], "{"));
                agda_action(&ts[test + 3..yes], arities, out, depth + 1)?;
                out.extend([symbol(&ts[yes], "}"), ts[yes + 1].clone()]);
                let nested = at(ts, yes + 3, &["if", "("]);
                if !nested {
                    out.push(symbol(&ts[yes + 2], "{"));
                }
                agda_action(&ts[yes + 3..ts.len() - 1], arities, out, depth + 1)?;
                if !nested {
                    out.push(symbol(&ts[ts.len() - 1], "}"));
                }
                return Ok(());
            }
        }
    }
    if at(ts, 0, &["visit", "(", "drop", "("]) {
        let start = close(ts, 3, "(", ")")?;
        if at(ts, start + 1, &["(", "upTo", "("]) {
            let end = close(ts, start + 3, "(", ")")?;
            if at(ts, end + 1, &[")", ")", "(", "λ"])
                && at(ts, end + 6, &["→"])
                && close(ts, end + 3, "(", ")")? == ts.len() - 1
            {
                out.extend([word(&ts[0], "for"), ts[end + 5].clone(), word(&ts[2], "in")]);
                nested_application(&ts[3..=start], arities, out, 0)?;
                out.push(symbol(&ts[start + 2], "..<"));
                nested_application(&ts[start + 3..=end], arities, out, 0)?;
                out.push(symbol(&ts[end + 6], "{"));
                agda_action(&ts[end + 7..ts.len() - 1], arities, out, depth + 1)?;
                out.push(symbol(&ts[ts.len() - 1], "}"));
                return Ok(());
            }
        }
    }
    nested_application(ts, arities, out, 0)
}
fn nested_application(
    ts: &[Token],
    arities: &HashMap<String, usize>,
    out: &mut Vec<Token>,
    depth: usize,
) -> Parsed<()> {
    if depth > 64 {
        return Err(GrammarError::syntax(
            "Too many nested applications",
            ts.first().map_or(1, |t| t.line),
        ));
    }
    let mut i = 0;
    while i < ts.len() {
        let t = &ts[i];
        let operator = match t.value.as_str() {
            "<ᵇ" => Some("<"),
            "≤ᵇ" => Some("<="),
            "≡ᵇ" => Some("=="),
            "∧" => Some("&&"),
            "∨" => Some("||"),
            _ => None,
        };
        if let Some(op) = operator.filter(|_| code(t)) {
            out.push(symbol(t, op));
        } else if let Some(&arity) = arities.get(&t.value).filter(|_| code(t)) {
            if t.value != "show" && t.value != "showBool" {
                out.push(t.clone());
            }
            out.push(symbol(t, "("));
            for n in 0..arity {
                i += 1;
                let Some(arg) = ts.get(i) else {
                    return Err(GrammarError::syntax("Missing application argument", t.line));
                };
                if n > 0 {
                    out.push(symbol(arg, ","));
                }
                if at(ts, i, &["("]) {
                    let end = close(ts, i, "(", ")")?;
                    nested_application(&ts[i + 1..end], arities, out, depth + 1)?;
                    i = end;
                } else if arities.contains_key(&arg.value) && code(arg) {
                    nested_application(&ts[i..], arities, out, depth + 1)?;
                    i = ts.len();
                } else {
                    out.push(arg.clone());
                }
            }
            out.push(symbol(&ts[i.min(ts.len() - 1)], ")"));
        } else {
            out.push(t.clone());
        }
        i += 1;
    }
    Ok(())
}

fn agda(ts: &[Token]) -> Parsed<Vec<Token>> {
    let mut bindings = HashSet::new();
    let mut arities = HashMap::from([
        ("show".to_owned(), 1),
        ("showBool".to_owned(), 1),
        ("putStrLn".to_owned(), 1),
        ("putStr".to_owned(), 1),
    ]);
    let mut out = Vec::new();
    let mut start = 0;
    for (i, t) in ts.iter().enumerate() {
        if !matches!(
            t.kind,
            TokenType::Newline | TokenType::End | TokenType::Comment
        ) {
            continue;
        }
        let line = &ts[start..i];
        start = i + 1;
        if t.kind == TokenType::Comment && t.value.trim() == "# OPTIONS --guardedness #" {
            continue;
        }
        if let Some(head) = line.first()
            && !matches!(head.value.as_str(), "module" | "open" | "import")
            && !at(line, 1, &[":"])
        {
            if at(line, 0, &["main", "="]) {
                let mut begin = 2;
                if at(line, begin, &["run"]) {
                    begin += 1;
                }
                if at(line, begin, &["do"]) {
                    begin += 1;
                }
                if line.len() != 7 || !at(line, 2, &["run", "(", "return", "tt", ")"]) {
                    application(&line[begin..], &arities, &mut out)?;
                }
            } else if at(line, 0, &["let"]) && at(line, 2, &["="]) {
                let first = bindings.insert(line[1].value.as_str());
                out.extend_from_slice(&line[usize::from(!first)..3]);
                application(&line[3..], &arities, &mut out)?;
            } else if let Some(eq) = line
                .iter()
                .position(|x| code(x) && x.value == "=")
                .filter(|n| *n > 0)
            {
                arities.insert(head.value.clone(), eq - 1);
                out.extend([word(head, "fn"), head.clone(), symbol(head, "(")]);
                for (n, arg) in line[1..eq].iter().enumerate() {
                    if n > 0 {
                        out.push(symbol(arg, ","));
                    }
                    out.push(arg.clone());
                }
                let op = &line[eq];
                out.extend([symbol(op, ")"), symbol(op, "{"), word(op, "return")]);
                application(&line[eq + 1..], &arities, &mut out)?;
                out.push(symbol(&line[line.len() - 1], "}"));
            } else {
                application(line, &arities, &mut out)?;
            }
        }
        out.push(t.clone());
    }
    Ok(out)
}

fn elixir(ts: &[Token]) -> Parsed<Vec<Token>> {
    let mut out = Vec::new();
    let mut after = Vec::new();
    let mut module = None;
    let mut end = None;
    let mut i = 0;
    while i < ts.len() {
        let t = &ts[i];
        if at(ts, i, &["..", "("]) {
            let stop = close(ts, i + 1, "(", ")")?;
            let one = |j| {
                ts.get(j)
                    .is_some_and(|v: &Token| v.kind == TokenType::Number && v.value == "1")
            };
            if at(ts, stop - 2, &["-"])
                && one(stop - 1)
                && at(ts, stop + 1, &["//"])
                && one(stop + 2)
                && at(ts, stop + 3, &["do"])
            {
                out.push(symbol(t, "..<"));
                out.extend_from_slice(&ts[i + 1..stop - 2]);
                out.push(ts[stop].clone());
                i = stop + 3;
                continue;
            }
        }
        if at(ts, i, &["defmodule"]) && at(ts, i + 2, &["do"]) {
            module = Some(ts[i + 1].value.as_str());
            end = ts.iter().rposition(|x| code(x) && x.value == "end");
            i += 3;
            continue;
        }
        if Some(i) == end {
            i += 1;
            continue;
        }
        if let Some(name) = module
            && at(ts, i, &[name, "."])
        {
            i += 2;
            continue;
        }
        if at(ts, i, &["Regex", ".", "match", "?", "("]) {
            out.push(word(t, "Regex.match?"));
            i += 4;
            continue;
        }
        if at(ts, i, &["IO", ".", "write", "(", ":", "stderr", ","]) {
            out.extend([word(t, "IO.write"), ts[i + 3].clone(), word(t, ":stderr")]);
            i += 6;
            continue;
        }
        if at(ts, i, &["IO", "."])
            && ts
                .get(i + 2)
                .is_some_and(|x| matches!(x.value.as_str(), "puts" | "write"))
        {
            out.push(word(t, &format!("IO.{}", ts[i + 2].value)));
            i += 3;
            if !at(ts, i, &["("]) {
                out.push(symbol(t, "("));
                after.push(")");
            }
            continue;
        }
        if at(ts, i, &[",", "do", ":"]) {
            out.extend([word(t, "do"), symbol(t, ";")]);
            after.push("end");
            i += 3;
            continue;
        }
        if matches!(
            t.kind,
            TokenType::Newline | TokenType::Comment | TokenType::End
        ) {
            while let Some(value) = after.pop() {
                let anchor = out.last().unwrap_or(t);
                out.push(if value == "end" {
                    word(anchor, value)
                } else {
                    symbol(anchor, value)
                });
            }
        }
        out.push(t.clone());
        i += 1;
    }
    Ok(out)
}

fn kova_literal(ts: &[Token], i: usize) -> Option<usize> {
    if !at(ts, i, &["i64", "("]) && !at(ts, i, &["f64", "("]) {
        return None;
    }
    if i > 0 && (at(ts, i - 1, &["."]) || at(ts, i - 1, &["::"])) {
        return None;
    }
    let n = i + 2 + usize::from(at(ts, i + 2, &["-"]));
    let number = ts.get(n)?;
    (number.kind == TokenType::Number
        && at(ts, n + 1, &[")"])
        && (ts[i].value == "f64") == number.value.contains(['.', 'e', 'E']))
    .then_some(n)
}

pub(in crate::formal) fn normalize_field(ts: Vec<Token>, id: &str) -> Parsed<Vec<Token>> {
    // Interpolations are lexed separately, after outer list and arithmetic
    // operations have already been lowered.
    if matches!(id, "elixir" | "crystal") {
        return normalize(ts, id);
    }
    if !matches!(id, "kova" | "blood") {
        return Ok(ts);
    }
    let mut skip = HashSet::new();
    let mut out = Vec::new();
    let mut i = 0;
    while i < ts.len() {
        if id == "kova"
            && let Some(n) = kova_literal(&ts, i)
        {
            out.extend_from_slice(&ts[i + 2..=n]);
            i = n + 2;
            continue;
        }
        if id == "blood" && i > 0 && at(&ts, i - 1, &[")", "?"]) {
            i += 1;
            continue;
        }
        if id == "kova" && at(&ts, i, &["try"]) {
            let method = super::capabilities::attempted_method(&ts, i + 1)?;
            if ts.get(method).is_some_and(|t| t.kind == TokenType::Name)
                && at(&ts, method + 1, &["("])
            {
                let end = close(&ts, method + 1, "(", ")")?;
                if at(&ts, method + 2, &["io"]) {
                    skip.insert(method + 2);
                    if at(&ts, method + 3, &[","]) {
                        skip.insert(method + 3);
                    }
                    i += 1;
                    continue;
                }
                if at(&ts, end - 2, &[",", "io"]) {
                    skip.extend(end - 2..end);
                    i += 1;
                    continue;
                }
            }
        }
        if skip.contains(&i) {
            i += 1;
            continue;
        }
        out.push(ts[i].clone());
        i += 1;
    }
    normalize(out, id)
}
fn task_group(ts: &[Token], begin: usize) -> Option<(Vec<Token>, usize)> {
    let mut i = begin;
    let mut names = Vec::new();
    while at(ts, i, &["let"])
        && ts.get(i + 1)?.kind == TokenType::Name
        && at(ts, i + 2, &[":", "UtThreadHandle"])
        && ts.get(i + 4)?.kind == TokenType::Newline
    {
        names.push(&ts[i + 1]);
        i += 5;
    }
    if names.is_empty()
        || !at(ts, i, &["taskgroup", "(", "io", ")", "{"])
        || ts.get(i + 5)?.kind != TokenType::Newline
    {
        return None;
    }
    i += 6;
    let mut body = Vec::new();
    for name in names {
        if !at(ts, i, &[&name.value, "=", "spawn"])
            || ts.get(i + 3)?.kind != TokenType::Name
            || !at(ts, i + 4, &["("])
        {
            return None;
        }
        let end = i + if ts.get(i + 5)?.kind == TokenType::Name {
            6
        } else {
            5
        };
        if !at(ts, end, &[")"]) || ts.get(end + 1)?.kind != TokenType::Newline {
            return None;
        }
        body.extend([ts[begin].clone(), name.clone(), ts[i + 1].clone()]);
        body.extend_from_slice(&ts[i + 3..end + 2]);
        i = end + 2;
    }
    at(ts, i, &["}"]).then_some((body, i + 1))
}
fn handle_tokens(ts: &[Token], id: &str) -> Vec<Token> {
    let types: &[&[&str]] = &[
        &["UtThreadHandle"],
        &["std", ".", "sys", ".", "Thread", "<", "i64", ">"],
        &["std", ".", "os", ".", "Fd"],
        &["net", "::", "Connection"],
        &["net", "::", "Listener"],
    ];
    let mut out = Vec::new();
    let mut i = 0usize;
    while i < ts.len() {
        if id == "kova"
            && let Some((body, next)) = task_group(ts, i)
        {
            out.extend(body);
            i = next;
            continue;
        }
        let prev = i.checked_sub(1).map(|n| ts[n].value.as_str());
        if matches!(prev, Some("(" | ":" | ","))
            && ts.get(i + 1).is_some_and(|t| t.kind == TokenType::Name)
            && ((id == "blood" && at(ts, i, &["move"])) || (id == "kova" && at(ts, i, &["own"])))
        {
            i += 1;
            continue;
        }
        if matches!(prev, Some(":" | ")" | "->" | "mut" | "own"))
            && let Some(parts) = types.iter().find(|parts| at(ts, i, parts))
        {
            out.push(word(&ts[i], "i64"));
            i += parts.len();
            continue;
        }
        out.push(ts[i].clone());
        i += 1;
    }
    out
}
// Keep the receiver operator on the name until all declarations and
// interpolations have been read. The shared parser sees positional parameters.
fn attached_signature(ts: &[Token], i: usize, out: &mut Vec<Token>) -> Parsed<usize> {
    let mutable = at(ts, i + 4, &["mut"]);
    let ty = i + if mutable { 5 } else { 4 };
    let op = if mutable { "->" } else { "." };
    if ts.get(i + 2).is_none_or(|t| t.kind != TokenType::Name)
        || !at(ts, i + 3, &[":"])
        || !at(ts, ty, &["UtCollection", ")", op])
        || ts.get(ty + 3).is_none_or(|t| t.kind != TokenType::Name)
        || !at(ts, ty + 4, &["("])
    {
        return Err(GrammarError::syntax(
            "Expected a Kova collection receiver",
            ts[i].line,
        ));
    }
    let method = &ts[ty + 3];
    out.extend([
        ts[i].clone(),
        word(method, &format!("{op}{}", method.value)),
        ts[ty + 4].clone(),
        ts[i + 2].clone(),
        ts[i + 3].clone(),
        word(&ts[ty], "i64"),
    ]);
    if !at(ts, ty + 5, &[")"]) {
        out.push(symbol(&ts[ty + 1], ","));
    }
    Ok(ty + 5)
}

fn collection_operator(method: &str) -> Option<&'static str> {
    let spelling = method
        .strip_prefix("ut_collection")?
        .trim_start_matches(|c: char| c.is_ascii_digit())
        .strip_prefix('_')?
        .replace('_', "-");
    let key = crate::formal::collection_writer::read_name("kova", method, &spelling, true)?;
    let access = OPERATIONS.get(key)?.access.as_deref()?;
    Some(if access == "write" { "->" } else { "." })
}

pub(in crate::formal) fn attached_calls(mut program: Node, line: usize) -> Parsed {
    let mut methods = HashMap::new();
    if let Some(Value::List(items)) = program.fields.get_mut("items") {
        for item in items {
            if let Value::Node(item) = item
                && item.is("Function")
                && let Some(Value::Text(id)) = item.fields.get_mut("name")
                && let Some(op) = [".", "->"].into_iter().find(|op| id.starts_with(*op))
            {
                id.drain(..op.len());
                methods.insert(id.clone(), op);
            }
        }
    }
    let mut error = None;
    // Calls are visited before their enclosing statements. Only a standalone
    // append can be represented by an assignment.
    let mut pending_appends = 0;
    let program = rewrite(program, |mut item| {
        if item.is("Evaluate")
            && let Some(call) = item.node("expression")
            && call.is("Call")
            && let Some(receiver) = call.str("callee").and_then(|s| s.strip_suffix(".->append"))
            && !methods.contains_key("append")
            && !receiver.is_empty()
            && let [value] = call.nodes("arguments").as_slice()
        {
            pending_appends -= 1;
            let parts = vec![name(receiver), (**value).clone()];
            return Node::new("Assignment")
                .with("name", receiver)
                .with("operator", "=")
                .with("value", Node::new("Interpolation").with("parts", parts));
        }
        if item.is("Call")
            && let Some((receiver, member)) = item.str("callee").and_then(|s| s.rsplit_once('.'))
        {
            let mutable = member.starts_with("->");
            let method = member.strip_prefix("->").unwrap_or(member);
            let op = methods
                .get(method)
                .copied()
                .or_else(|| collection_operator(method));
            if op.is_none()
                && mutable
                && method == "append"
                && !receiver.is_empty()
                && item.nodes("arguments").len() == 1
            {
                pending_appends += 1;
                return item;
            }
            if op.is_none() && mutable && method == "push" {
                let callee = format!("{receiver}.push");
                return item.with("callee", callee);
            }
            if op.is_none() && !mutable {
                return item;
            }
            if op != Some(if mutable { "->" } else { "." }) || (mutable && receiver.is_empty()) {
                error.get_or_insert_with(|| {
                    GrammarError::syntax(format!("Invalid receiver for {method}"), line)
                });
                return item;
            }
            // For a computed receiver, base_postfix already prepended the expression.
            let method = method.to_owned();
            let receiver = (!receiver.is_empty()).then(|| name(receiver));
            if let Some(receiver) = receiver
                && let Some(Value::List(args)) = item.fields.get_mut("arguments")
            {
                args.insert(0, Value::Node(receiver));
            }
            item.set("callee", method);
        }
        item
    });
    if pending_appends != 0 {
        return Err(GrammarError::syntax(
            "Expected a standalone append statement",
            line,
        ));
    }
    error.map_or(Ok(program), Err)
}

fn crystal_tokens(tokens: &[Token]) -> Vec<Token> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < tokens.len() {
        let t = &tokens[i];
        // The size conversion widens the nonnegative Int32 result exactly.
        if i >= 2 && at(tokens, i - 2, &[".", "size", ".", "to_i64"]) {
            i += 2;
            continue;
        }
        if i >= 1
            && at(tokens, i - 1, &[":"])
            && matches!(t.value.as_str(), "Int8" | "Int16" | "Int32" | "Int64")
        {
            out.push(word(t, "int"));
        } else {
            out.push(t.clone());
        }
        i += 1;
    }
    out
}

// A comment or newline before macro arguments cannot terminate the call.
// Retain the comment on the statement, outside the macro's input tree.
fn rattle_macro_calls(tokens: Vec<Token>) -> Vec<Token> {
    let mut output = Vec::with_capacity(tokens.len());
    let mut comments = Vec::new();
    let mut depth = 0usize;
    let mut input = tokens.into_iter().peekable();
    while let Some(t) = input.next() {
        if t.kind == TokenType::End
            || depth == 0
                && (t.kind == TokenType::Newline || t.kind == TokenType::Symbol && t.value == "}")
        {
            output.append(&mut comments);
        }
        if t.kind == TokenType::Symbol {
            match t.value.as_str() {
                "(" | "[" => depth += 1,
                ")" | "]" => depth = depth.saturating_sub(1),
                ";" if depth == 0 => {
                    output.push(t);
                    output.append(&mut comments);
                    continue;
                }
                _ => {}
            }
        }
        let is_macro = t.kind == TokenType::Name && t.value.ends_with('!');
        output.push(t);
        if is_macro {
            let mut gap = Vec::new();
            while let Some(token) =
                input.next_if(|t| matches!(t.kind, TokenType::Newline | TokenType::Comment))
            {
                gap.push(token);
            }
            if input.peek().is_some_and(|t| {
                t.kind == TokenType::Symbol && matches!(t.value.as_str(), "(" | "[" | "{")
            }) {
                comments.extend(gap.into_iter().filter(|t| t.kind == TokenType::Comment));
            } else {
                output.append(&mut gap);
            }
        }
    }
    output
}

pub(in crate::formal) fn normalize(tokens: Vec<Token>, id: &str) -> Parsed<Vec<Token>> {
    match id {
        "agda" => return agda(&tokens),
        "elixir" => {
            return elixir(&super::elixir::lower(&super::elixir::early_returns(
                &tokens,
            )?)?);
        }
        "crystal" => return Ok(crystal_tokens(&tokens)),
        "rattle" => return Ok(rattle_macro_calls(tokens)),
        "kova" | "blood" => {}
        _ => return Ok(tokens),
    }
    let tokens = super::capabilities::lower(handle_tokens(&tokens, id), id)?;
    let ts = &tokens;
    let mut skip = HashSet::new();
    let mut out = Vec::new();
    let mut i = 0;
    while i < ts.len() {
        let t = &ts[i];
        let previous = i.checked_sub(1).map(|n| ts[n].value.as_str());
        if previous == Some("]") && at(ts, i, &[".", "clone", "(", ")"]) {
            i += 4;
            continue;
        }
        // The same hints appear in range bounds and ordinary arithmetic.
        if id == "kova"
            && let Some(n) = kova_literal(ts, i)
        {
            out.extend_from_slice(&ts[i + 2..=n]);
            i = n + 2;
            continue;
        }
        if at(ts, i, &["UtCollection"]) && matches!(previous, Some(":" | "mut" | "->" | ")")) {
            out.push(word(t, "i64"));
            i += 1;
            continue;
        }
        if skip.contains(&i)
            || at(ts, i, &["pub", "fn"])
            || (at(ts, i, &["mut"]) && matches!(previous, Some("(" | "," | ":")))
        {
            i += 1;
            continue;
        }
        if (id == "blood" && at(ts, i, &["namespace"]))
            || (id == "kova"
                && at(ts, i, &["import"])
                && !at(ts, i, &["import", "std", "::", "math"]))
        {
            i += 1;
            while ts.get(i).is_some_and(code) {
                i += 1;
            }
            continue;
        }
        if id == "blood" && at(ts, i, &[".", "len", "(", ")", ".", "to_i64", "(", ")"]) {
            out.extend_from_slice(&ts[i..i + 4]);
            i += 8;
            continue;
        }
        if id == "blood" && at(ts, i, &["Vec", ".", "filled", "(", "("]) {
            let end = close(ts, i + 4, "(", ")")?;
            if at(ts, end + 1, &[".", "to_u64", "(", ")", ","]) {
                skip.extend(end + 1..=end + 4);
            }
        }
        if id == "blood" && at(ts, i, &["[", "("]) {
            let end = close(ts, i + 1, "(", ")")?;
            if at(ts, end + 1, &[".", "to_u64", "(", ")", "]"]) {
                skip.extend(end + 1..=end + 4);
            }
        }
        if id == "blood"
            && (path_binding(&t.value)
                || matches!(
                    t.value.trim_end_matches(|c: char| c.is_ascii_digit()),
                    "ut_read_file"
                        | "ut_read_line"
                        | "ut_read_character"
                        | "ut_read_file_lines"
                        | "ut_write_file"
                        | "ut_read_byte"
                        | "ut_write_byte"
                        | "ut_read_file_bytes"
                        | "ut_write_file_bytes"
                        | "ut_random_below"
                        | "ut_thread_start"
                        | "ut_tcp_listen"
                        | "ut_tcp_connect"
                        | "ut_tcp_accept"
                        | "ut_tcp_send"
                        | "ut_tcp_receive"
                        | "ut_tcp_local_port"
                        | "ut_tcp_close"
                        | "ut_process_arguments"
                ))
            && at(ts, i + 1, &["("])
        {
            let after = close(ts, i + 1, "(", ")")? + 1;
            if at(ts, after, &["?"]) {
                skip.insert(after);
            }
        }
        if id == "blood"
            && (at(ts, i, &["fails", "{"])
                || at(ts, i, &["provide", "{"])
                || at(ts, i, &["needs", "{"]))
        {
            let end = close(ts, i + 1, "{", "}")?;
            if t.value == "provide" && at(ts, end + 1, &["{"]) {
                skip.insert(close(ts, end + 1, "{", "}")?);
                i = end + 2;
            } else {
                i = end + 1;
            }
            continue;
        }
        if id == "blood"
            && at(
                ts,
                i,
                &["std", ".", "sys", ".", "Process", ".", "exit", "("],
            )
        {
            out.push(word(t, "std.sys.Process.exit"));
            i += 7;
            continue;
        }
        if id == "blood"
            && at(ts, i, &["std", ".", "sys", ".", "Stdio", "."])
            && (at(ts, i + 6, &["write_out", "("]) || at(ts, i + 6, &["write_err_bytes", "("]))
        {
            out.push(word(t, &format!("std.sys.Stdio.{}", ts[i + 6].value)));
            let end = close(ts, i + 7, "(", ")")?;
            if at(ts, end + 1, &["?"]) {
                skip.insert(end + 1);
            }
            i += 7;
            continue;
        }
        if id == "kova" {
            if at(ts, i, &["fn", "("]) {
                i = attached_signature(ts, i, &mut out)?;
                continue;
            }
            if at(ts, i, &["->"])
                && ts.get(i + 1).is_some_and(|v| v.kind == TokenType::Name)
                && at(ts, i + 2, &["("])
            {
                let method = &ts[i + 1];
                out.extend([symbol(t, "."), word(method, &format!("->{}", method.value))]);
                i += 2;
                continue;
            }
            let base = |v: &Token| {
                v.value
                    .trim_end_matches(|c: char| c.is_ascii_digit())
                    .to_owned()
            };
            if at(ts, i, &["try"])
                && ts
                    .get(i + 1)
                    .is_some_and(|t| path_binding(&t.value) || base(t) == "ut_random_below")
                && at(ts, i + 2, &["("])
            {
                let end = close(ts, i + 2, "(", ")")?;
                if at(ts, end - 2, &[",", "io"]) {
                    skip.insert(end - 2);
                    skip.insert(end - 1);
                    i += 1;
                    continue;
                }
            }
            if base(t) == "ut_process_arguments" && at(ts, i + 1, &["(", "ut_args", ","]) {
                out.extend_from_slice(&ts[i..i + 2]);
                i += 4;
                continue;
            }
            if at(ts, i, &["try"])
                && ts.get(i + 1).is_some_and(|token| {
                    matches!(
                        base(token).as_str(),
                        "ut_read_line"
                            | "ut_read_character"
                            | "ut_read_file"
                            | "ut_read_file_lines"
                            | "ut_write_file"
                            | "ut_read_byte"
                            | "ut_write_byte"
                            | "ut_read_file_bytes"
                            | "ut_write_file_bytes"
                            | "ut_random_below"
                            | "ut_thread_start"
                            | "ut_tcp_listen"
                            | "ut_tcp_connect"
                            | "ut_tcp_accept"
                            | "ut_tcp_send"
                            | "ut_tcp_receive"
                            | "ut_tcp_local_port"
                            | "ut_tcp_close"
                    )
                })
                && at(ts, i + 2, &["(", "io"])
            {
                out.extend_from_slice(&ts[i + 1..i + 3]);
                i += if at(ts, i + 4, &[","]) { 5 } else { 4 };
                continue;
            }
            let element = if at(ts, i + 2, &["String"]) {
                "String"
            } else if at(ts, i + 2, &["f64"]) {
                "f64"
            } else {
                "i64"
            };
            if at(ts, i, &["i64", "("])
                && ts
                    .get(i + 2)
                    .is_some_and(|token| token.kind == TokenType::Name)
                && at(ts, i + 3, &[".", "len", "(", ")", ")"])
            {
                out.extend_from_slice(&ts[i + 2..i + 7]);
                i += 8;
                continue;
            }
            if at(ts, i, &["List", "<", element, ">", ".", "new", "(", ")"]) {
                out.push(symbol(t, "["));
                out.push(symbol(&ts[i + 7], "]"));
                i += 8;
                continue;
            }
            if at(ts, i, &["List", "<", element, ">", ".", "from", "(", "["]) {
                let end = close(ts, i + 7, "[", "]")?;
                if at(ts, end + 1, &[")"]) {
                    skip.insert(end + 1);
                    i += 7;
                    continue;
                }
            }
            if at(
                ts,
                i,
                &["List", "<", element, ">", ".", "filled", "(", "usize", "("],
            ) {
                out.push(t.clone());
                out.extend_from_slice(&ts[i + 4..i + 7]);
                i += 8;
                continue;
            }
            if at(ts, i, &["[", "usize", "("]) && at(ts, close(ts, i + 2, "(", ")")? + 1, &["]"]) {
                out.push(t.clone());
                i += 2;
                continue;
            }
            if at(ts, i, &["fn", "main", "("]) {
                let end = close(ts, i + 2, "(", ")")?;
                out.extend_from_slice(&ts[i..i + 3]);
                out.push(ts[end].clone());
                i = end + 1;
                if at(ts, i, &["u8"]) {
                    i += 1;
                }
                if at(ts, i, &["!", "std", "::", "IoError"])
                    || at(ts, i, &["u8!", "std", "::", "IoError"])
                {
                    i += 4;
                }
                if at(ts, i, &["{"])
                    && ts.get(i + 1).is_some_and(|t| t.kind == TokenType::Newline)
                    && at(ts, i + 2, &["let", "ut_args", "=", "args"])
                {
                    out.push(ts[i].clone());
                    i += 6;
                }
                continue;
            }
            if at(ts, i, &["stderr", "::", "print", "("]) {
                let end = close(ts, i + 3, "(", ")")?;
                if at(ts, end - 2, &[",", "io"]) {
                    out.push(word(t, "stderr::print"));
                    skip.insert(end - 2);
                    skip.insert(end - 1);
                    i += 3;
                    continue;
                }
            }
            if at(ts, i, &["try", "stdout", "::", "print", "("]) {
                let end = close(ts, i + 4, "(", ")")?;
                out.push(word(t, "stdout::print"));
                if at(ts, end - 2, &[","]) && ts[end - 1].kind == TokenType::Name {
                    skip.insert(end - 2);
                    skip.insert(end - 1);
                }
                i += 4;
                continue;
            }
            if at(ts, i, &[")"])
                && (at(ts, i + 2, &["{"])
                    || ["i64", "f64", "String"]
                        .iter()
                        .any(|element| at(ts, i + 1, &["List", "<", element, ">", "{"])))
                && ts[i + 1].kind == TokenType::Name
            {
                out.extend([t.clone(), symbol(t, "->")]);
                i += 1;
                continue;
            }
        }
        out.push(t.clone());
        i += 1;
    }
    Ok(out)
}
