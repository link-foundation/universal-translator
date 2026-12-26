//! Remove an injected capability argument only for a matching declaration.
use super::reader::{at, close};
use crate::formal::{lexer::Token, parser::Parsed};
use std::collections::{HashMap, HashSet};
pub(super) fn lower(ts: Vec<Token>, id: &str) -> Parsed<Vec<Token>> {
    let mut functions = HashMap::new();
    let mut skip = HashSet::new();
    for i in 0..ts.len() {
        if !at(&ts, i, &["fn"]) || !at(&ts, i + 2, &["("]) || at(&ts, i + 1, &["main"]) {
            continue;
        }
        let end = close(&ts, i + 2, "(", ")")?;
        let name = &ts[i + 1].value;
        if id == "blood" {
            let needs = end + if at(&ts, end + 1, &["->"]) { 3 } else { 1 };
            if at(&ts, needs, &["needs", "{"]) {
                functions.insert(name, (false, false));
            }
            continue;
        }
        let io = at(&ts, i + 3, &["io", ":", "std", "::", "Io"]);
        let mut start = i + 3;
        if io {
            start += 5;
            start += usize::from(at(&ts, start, &[","]));
        }
        let argv = at(&ts, start, &["ut_args", ":", "[", "]", "String"]);
        if argv {
            start += 5;
            start += usize::from(at(&ts, start, &[","]));
        }
        if !io && !argv {
            continue;
        }
        let suffix = end + if at(&ts, end + 1, &["!"]) { 1 } else { 2 };
        if io && !at(&ts, suffix, &["!", "std", "::", "IoError"]) {
            continue;
        }
        functions.insert(name, (io, argv));
        skip.extend(i + 3..start);
        if io {
            skip.extend(suffix..suffix + 4);
        }
    }
    for (i, t) in ts.iter().enumerate() {
        let Some(&(io, argv)) = functions.get(&t.value) else {
            continue;
        };
        if (i > 0 && at(&ts, i - 1, &["fn"])) || !at(&ts, i + 1, &["("]) {
            continue;
        }
        if id == "blood" {
            let after = close(&ts, i + 1, "(", ")")? + 1;
            if at(&ts, after, &["?"]) {
                skip.insert(after);
            }
            continue;
        }
        let mut start = i + 2;
        if io {
            if i == 0 || !at(&ts, i - 1, &["try"]) || !at(&ts, start, &["io"]) {
                continue;
            }
            start += if at(&ts, start + 1, &[","]) { 2 } else { 1 };
        }
        if argv {
            if !at(&ts, start, &["ut_args"]) {
                continue;
            }
            start += if at(&ts, start + 1, &[","]) { 2 } else { 1 };
        }
        if io {
            skip.insert(i - 1);
        }
        skip.extend(i + 2..start);
    }
    Ok(ts
        .into_iter()
        .enumerate()
        .filter_map(|(i, t)| (!skip.contains(&i)).then_some(t))
        .collect())
}
