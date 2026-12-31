//! Recognise reductions only when every branch returns the same state tuple.
use super::reader::{at, close, code, symbol, word};
use crate::formal::lexer::{Token, TokenType};
use crate::formal::parser::Parsed;
use crate::meta::GrammarError;
use std::collections::{HashMap, HashSet};

struct State<'a> {
    tuple: Vec<&'a str>,
    reduction: bool,
    range: bool,
    control: bool,
    otherwise: bool,
}

fn same(ts: &[Token], i: usize, words: &[&str]) -> bool {
    words.iter().enumerate().all(|(j, v)| {
        ts.get(i + j)
            .is_some_and(|t| (code(t) || t.kind == TokenType::Newline) && t.value == *v)
    })
}

// Reduction headers copy the range as a whole. Lower arithmetic afterwards
// so calls inside the range get the same treatment as calls in the body.
fn arithmetic(ts: &[Token]) -> Parsed<Vec<Token>> {
    let mut out = Vec::with_capacity(ts.len());
    let mut commas = HashMap::new();
    let mut stops = HashSet::new();
    for (i, t) in ts.iter().enumerate() {
        if let Some(op) = commas.remove(&i) {
            out.extend([symbol(t, ")"), symbol(t, op), symbol(t, "(")]);
        } else if stops.remove(&i) {
            out.extend([t.clone(), symbol(t, ")")]);
        } else if (at(ts, i, &["div", "("]) || at(ts, i, &["rem", "("]))
            && (i == 0 || !(at(ts, i - 1, &["def"]) || at(ts, i - 1, &["."])))
        {
            let end = close(ts, i + 1, "(", ")")?;
            let mut comma = i + 2;
            while comma < end && !at(ts, comma, &[","]) {
                if at(ts, comma, &["("]) {
                    comma = close(ts, comma, "(", ")")?;
                }
                comma += 1;
            }
            if comma < end {
                commas.insert(comma, if t.value == "div" { "//" } else { "%" });
                stops.insert(end);
                out.push(symbol(t, "("));
            } else {
                out.push(t.clone());
            }
        } else {
            out.push(t.clone());
        }
    }
    Ok(out)
}

pub(super) fn lower(ts: &[Token]) -> Parsed<Vec<Token>> {
    let ts = &list_operations(ts)?;
    let mut stack: Vec<State<'_>> = vec![];
    let mut out = vec![];
    let mut i = 0;
    while i < ts.len() {
        let t = &ts[i];
        let invalid = || GrammarError::syntax("Invalid Elixir state tuple".to_string(), t.line);
        if at(ts, i, &["throw", "(", "{", ":", "ut_loop", ",", "{", ":"]) {
            let state = stack
                .iter()
                .rev()
                .find(|s| s.reduction)
                .filter(|s| s.control)
                .ok_or_else(invalid)?;
            let tag = ts
                .get(i + 8)
                .map(|t| t.value.as_str())
                .ok_or_else(invalid)?;
            let mut transfer = vec![tag, ","];
            transfer.extend_from_slice(&state.tuple);
            transfer.extend(["}", "}", ")", "\n"]);
            if !matches!(tag, "cont" | "halt") || !same(ts, i + 8, &transfer) {
                return Err(invalid());
            }
            out.push(word(
                t,
                if tag == "halt" {
                    ":ut_break"
                } else {
                    ":ut_continue"
                },
            ));
            i += 12 + state.tuple.len();
        } else if !at(ts, i, &["{"]) {
            out.push(t.clone());
        } else if let Some(top) = stack
            .last()
            .filter(|s| s.reduction && at(ts, i, &["{", ":", "cont", ","]))
        {
            let mut end = vec!["{", ":", "cont", ","];
            end.extend_from_slice(&top.tuple);
            end.extend(["}", "\n"]);
            if !top.range {
                end.extend(["else", "\n", "{", ":", "halt", ","]);
                end.extend_from_slice(&top.tuple);
                end.extend(["}", "\n", "end", "\n"]);
            }
            if top.control {
                end.extend([
                    "catch", "\n", "{", ":", "ut_loop", ",", "result", "}", "->", "result", "\n",
                    "end", "\n",
                ]);
            }
            end.push("end");
            if !same(ts, i, &end) {
                return Err(invalid());
            }
            stack.pop();
            i += end.len() - 1;
            out.push(ts[i].clone());
        } else {
            let mut tuple = vec!["{"];
            let mut j = i + 1;
            while !at(ts, j, &["}"]) {
                if j != i + 1 {
                    if !at(ts, j, &[","]) {
                        return Err(invalid());
                    }
                    tuple.push(",");
                    j += 1;
                }
                let name = ts
                    .get(j)
                    .filter(|v| v.kind == TokenType::Name)
                    .ok_or_else(invalid)?
                    .value
                    .as_str();
                if tuple.contains(&name) {
                    return Err(invalid());
                }
                tuple.push(name);
                j += 1;
            }
            tuple.push("}");
            j += 1;
            if at(ts, j, &["=", "for"]) {
                let mut k = j + 2;
                while k < ts.len()
                    && ts[k].kind != TokenType::Newline
                    && !at(ts, k, &[",", "reduce", ":"])
                {
                    k += 1;
                }
                let mut head = vec![",", "reduce", ":"];
                head.extend_from_slice(&tuple);
                head.extend(["do", "\n"]);
                head.extend_from_slice(&tuple);
                head.extend(["->", "\n"]);
                if !same(ts, k, &head) {
                    return Err(invalid());
                }
                out.extend_from_slice(&ts[j + 1..k]);
                out.extend_from_slice(&ts[k + 3 + tuple.len()..k + 5 + tuple.len()]);
                stack.push(State {
                    tuple,
                    reduction: false,
                    range: false,
                    control: false,
                    otherwise: true,
                });
                i = k + head.len() - 1;
            } else if at(ts, j, &["=", "if"]) {
                stack.push(State {
                    tuple,
                    reduction: false,
                    range: false,
                    control: false,
                    otherwise: false,
                });
                i = j;
            } else if at(ts, j, &["=", "Enum", ".", "reduce_while"]) {
                let range = at(ts, j + 4, &["("]);
                let k = if range {
                    close(ts, j + 4, "(", ")")? + 1
                } else if at(
                    ts,
                    j + 4,
                    &["Stream", ".", "cycle", "(", "[", "nil", "]", ")"],
                ) {
                    j + 12
                } else {
                    return Err(invalid());
                };
                let var = ts
                    .get(k + tuple.len() + 3)
                    .filter(|v| v.kind == TokenType::Name)
                    .ok_or_else(invalid)?;
                let mut head = vec![","];
                head.extend_from_slice(&tuple);
                head.extend([",", "fn", if range { var.value.as_str() } else { "_" }, ","]);
                head.extend_from_slice(&tuple);
                head.extend(["->", "\n"]);
                if !same(ts, k, &head) {
                    return Err(invalid());
                }
                let start = k + head.len();
                let control = same(ts, start, &["try", "do", "\n"]);
                i = start + if control { 3 } else { 0 };
                if range {
                    if !control {
                        return Err(invalid());
                    }
                    out.extend([word(&ts[j + 1], "for"), var.clone(), symbol(&ts[j], "<-")]);
                    out.extend_from_slice(&ts[j + 5..k - 1]);
                    out.extend_from_slice(&ts[start + 1..start + 3]);
                    i -= 1;
                } else {
                    if !at(ts, i, &["if"]) {
                        return Err(invalid());
                    }
                    out.push(word(&ts[i], "while"));
                }
                stack.push(State {
                    tuple,
                    reduction: true,
                    range,
                    control,
                    otherwise: false,
                });
            } else {
                let top = stack
                    .last_mut()
                    .filter(|state| !state.reduction && state.tuple == tuple)
                    .ok_or_else(invalid)?;
                if !top.otherwise && same(ts, j, &["\n", "else", "\n"]) {
                    top.otherwise = true;
                    let mut tail = tuple;
                    tail.extend(["\n", "end"]);
                    if same(ts, j + 3, &tail) {
                        stack.pop();
                        i = j + tail.len() + 1;
                    } else {
                        i = j;
                    }
                } else if top.otherwise && same(ts, j, &["\n", "end"]) {
                    stack.pop();
                    i = j;
                } else {
                    return Err(invalid());
                }
            }
        }
        i += 1;
    }
    if !stack.is_empty() {
        return Err(GrammarError::new("Incomplete Elixir state tuple"));
    }
    if out
        .iter()
        .any(|t| matches!(t.value.as_str(), "div" | "rem"))
    {
        arithmetic(&out)
    } else {
        Ok(out)
    }
}

// Preserve function-local early returns through nested reducers.
pub(super) fn early_returns(ts: &[Token]) -> Parsed<Vec<Token>> {
    let mut out = vec![];
    let mut method = false;
    let mut pending = false;
    let mut fragment = false;
    let first = ts
        .iter()
        .position(|t| !matches!(t.kind, TokenType::Comment | TokenType::Newline));
    let mut stops = HashSet::new();
    let mut i = 0;
    while i < ts.len() {
        let t = &ts[i];
        let invalid = || GrammarError::syntax("Unmatched Elixir function return", t.line);
        if Some(i) == first && same(ts, i, &["try", "do", "\n"]) {
            method = true;
            fragment = true;
            i += 3;
            continue;
        }
        if at(ts, i, &["def"]) {
            if pending || fragment {
                return Err(invalid());
            }
            method = true;
        }
        if method && at(ts, i, &["throw", "(", "{", ":", "ut_return", ","]) {
            let end = close(ts, i + 1, "(", ")")?;
            if !at(ts, end - 1, &["}", ")"]) {
                return Err(invalid());
            }
            stops.insert(end - 1);
            pending = true;
            out.push(word(t, "return"));
            i += if at(ts, i + 6, &["nil", "}", ")"]) {
                6
            } else {
                5
            };
        } else if stops.contains(&i) {
            i += 1;
        } else if pending
            && same(
                ts,
                i,
                &[
                    "catch",
                    "\n",
                    "{",
                    ":",
                    "ut_return",
                    ",",
                    "value",
                    "}",
                    "->",
                    "value",
                    "\n",
                    "end",
                ],
            )
        {
            if fragment
                && ts[i + 12..]
                    .iter()
                    .any(|t| !matches!(t.kind, TokenType::End | TokenType::Newline))
            {
                return Err(invalid());
            }
            i += if fragment { 11 } else { 10 };
            fragment = false;
            pending = false;
            method = false;
        } else {
            out.push(t.clone());
        }
        i += 1;
    }
    if pending || fragment {
        return Err(GrammarError::new("Unmatched Elixir function return"));
    }
    Ok(out)
}

// Keep functional updates distinct from calls assigning a fresh list.
fn list_operations(ts: &[Token]) -> Parsed<Vec<Token>> {
    fn delimiter(ts: &[Token], start: usize, value: &str) -> Parsed<usize> {
        let mut depth = 0;
        for (i, t) in ts.iter().enumerate().skip(start) {
            if !code(t) {
                continue;
            }
            if depth == 0 && t.value == value {
                return Ok(i);
            }
            match t.value.as_str() {
                "(" | "[" | "{" => depth += 1,
                ")" | "]" | "}" => depth -= 1,
                _ => {}
            }
            if depth < 0 {
                break;
            }
        }
        Err(GrammarError::syntax(
            "Invalid Elixir list operation",
            ts[start - 1].line,
        ))
    }
    let mut out = vec![];
    let mut close = HashMap::<usize, Vec<Token>>::new();
    let mut i = 0;
    while i < ts.len() {
        let t = &ts[i];
        if let Some(replacement) = close.remove(&i) {
            out.extend(replacement);
        } else if t.kind == TokenType::Name
            && at(
                ts,
                i + 1,
                &["=", "List", ".", "replace_at", "(", &t.value, ","],
            )
        {
            let comma = delimiter(ts, i + 8, ",")?;
            let end = delimiter(ts, comma + 1, ")")?;
            close.insert(comma, vec![symbol(t, "]"), symbol(t, "=")]);
            close.insert(end, vec![]);
            out.extend([t.clone(), symbol(t, "[")]);
            i += 7;
        } else if at(ts, i, &["Enum", ".", "fetch!", "("])
            && ts.get(i + 4).is_some_and(|x| x.kind == TokenType::Name)
            && at(ts, i + 5, &[","])
        {
            close.insert(delimiter(ts, i + 6, ")")?, vec![symbol(t, "]")]);
            out.extend([ts[i + 4].clone(), symbol(t, "[")]);
            i += 5;
        } else {
            out.push(t.clone());
        }
        i += 1;
    }
    Ok(out)
}
