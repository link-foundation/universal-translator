//! Remove an injected capability argument only for a matching declaration.
use super::reader::{at, close};
use crate::formal::{lexer::Token, parser::Parsed};
use std::collections::{HashMap, HashSet};

// "try" precedes the receiver, including any chain of calls producing it.
pub(super) fn attempted_method(ts: &[Token], mut method: usize) -> Parsed<usize> {
    if at(ts, method, &["("]) {
        method = close(ts, method, "(", ")")?;
    }
    while method < ts.len() {
        let next = if at(ts, method + 1, &["("]) {
            close(ts, method + 1, "(", ")")? + 1
        } else {
            method + 1
        };
        if !at(ts, next, &["."]) && !at(ts, next, &["->"]) {
            break;
        }
        method = next + 1;
    }
    Ok(method)
}

pub(super) fn lower(ts: Vec<Token>, id: &str) -> Parsed<Vec<Token>> {
    let mut functions = HashMap::new();
    let mut skip = HashSet::new();
    for i in 0..ts.len() {
        if !at(&ts, i, &["fn"]) {
            continue;
        }
        let i = if id == "kova" && at(&ts, i + 1, &["("]) {
            close(&ts, i + 1, "(", ")")? + 1
        } else {
            i
        };
        if !at(&ts, i + 2, &["("]) || at(&ts, i + 1, &["main"]) {
            continue;
        }
        let end = close(&ts, i + 2, "(", ")")?;
        let name = &ts[i + 1].value;
        if id == "blood" {
            let needs = end
                + if at(&ts, end + 1, &["->", "Vec", "<"]) {
                    6
                } else if at(&ts, end + 1, &["->"]) {
                    3
                } else {
                    1
                };
            if at(&ts, needs, &["needs", "{"]) {
                functions.insert(name, (false, false, false));
            }
            continue;
        }
        let leading = at(&ts, i + 3, &["io", ":", "std", "::", "Io"]);
        let mut start = i + 3;
        if leading {
            start += 5;
            start += usize::from(at(&ts, start, &[","]));
        }
        let argv = at(&ts, start, &["ut_args", ":", "[", "]", "String"]);
        if argv {
            start += 5;
            start += usize::from(at(&ts, start, &[","]));
        }
        let trailing =
            !leading && end >= i + 9 && at(&ts, end - 6, &[",", "io", ":", "std", "::", "Io"]);
        let io = leading || trailing;
        if !io && !argv {
            continue;
        }
        let suffix = end
            + if at(&ts, end + 1, &["List", "<"]) {
                5
            } else if at(&ts, end + 1, &["!"]) {
                1
            } else {
                2
            };
        if io && !at(&ts, suffix, &["!", "std", "::", "IoError"]) {
            continue;
        }
        functions.insert(name, (io, argv, trailing));
        if trailing {
            skip.extend(end - 6..end);
        }
        skip.extend(i + 3..start);
        if io {
            skip.extend(suffix..suffix + 4);
        }
    }
    let mut attempts = HashMap::new();
    for (i, t) in ts.iter().enumerate() {
        if id == "kova" && at(&ts, i, &["try"]) {
            attempts.insert(attempted_method(&ts, i + 1)?, i);
        }
        let Some(&(io, argv, trailing)) = functions.get(&t.value) else {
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
        if io && !trailing {
            if !at(&ts, start, &["io"]) {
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
            let Some(&attempt) = attempts.get(&i) else {
                continue;
            };
            if trailing {
                let end = close(&ts, i + 1, "(", ")")?;
                if end < i + 4 || !at(&ts, end - 2, &[",", "io"]) {
                    continue;
                }
                skip.extend(end - 2..end);
            }
            skip.insert(attempt);
        }
        skip.extend(i + 2..start);
    }
    Ok(ts
        .into_iter()
        .enumerate()
        .filter_map(|(i, t)| (!skip.contains(&i)).then_some(t))
        .collect())
}
