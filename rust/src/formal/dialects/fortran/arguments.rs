//! Give literal arrays writable, correctly sized local storage. Fold only
//! single-use temporaries whose initializer consists solely of constants.
use super::{
    Emitter, GrammarError, Node, Parsed, Parser, Result, TokenType, action_statement, argument,
    name, walk,
};
use crate::meta::rewrite;
use std::collections::{HashMap, HashSet};

fn literal(a: &Node) -> bool {
    a.is("ArrayLiteral")
        && matches!(a.str("type"), None | Some("array"))
        && a.nodes("elements")
            .iter()
            .all(|x| x.is("Number") && x.str("type") != Some("real"))
}

pub(super) fn emit(e: &mut Emitter, statement: &Node) -> Result<bool> {
    if !matches!(
        statement.kind.as_str(),
        "Print" | "Assignment" | "Declaration" | "Evaluate" | "Return"
    ) {
        return Ok(false);
    }
    let mut taken = HashSet::new();
    let mut needed = false;
    walk(statement, |n| {
        needed |= n.is("Call") && n.nodes("arguments").into_iter().any(literal);
        for key in ["name", "callee"] {
            if let Some(v) = n.str(key) {
                taken.insert(v.to_ascii_lowercase());
            }
        }
    });
    if !needed {
        return Ok(false);
    }
    let mut arrays = Vec::new();
    let mut counter = 0;
    let body = rewrite(statement.clone(), |n| {
        if !n.is("Call") {
            return n;
        }
        let args = n
            .node_list("arguments")
            .into_iter()
            .map(|a| {
                if !literal(&a) {
                    return a;
                }
                let id = loop {
                    counter += 1;
                    let id = format!("ut_actual{counter}");
                    if !taken.contains(&id) {
                        break id;
                    }
                };
                arrays.push((id.clone(), a.node_list("elements")));
                name(id)
            })
            .collect::<Vec<_>>();
        n.with("arguments", args)
    });
    e.line("block");
    e.depth += 1;
    for (id, items) in &arrays {
        e.line(&format!("integer(8) :: {id}({})", items.len()));
    }
    for (id, items) in arrays {
        if !items.is_empty() {
            let values = items
                .iter()
                .map(|v| argument(e, v))
                .collect::<Result<Vec<_>>>()?;
            e.line(&format!("{id} = [{}]", values.join(", ")));
        }
    }
    e.statement(&body)?;
    e.depth -= 1;
    e.line("end block");
    Ok(true)
}

fn integer(p: &mut Parser) -> Parsed<usize> {
    let t = p.next()?;
    if t.kind == TokenType::Number
        && let Ok(n) = t.value.parse()
    {
        return Ok(n);
    }
    Err(GrammarError::syntax(
        "Expected array extent or kind",
        t.line,
    ))
}

pub(super) fn read(p: &mut Parser) -> Parsed {
    let line = p.current().line;
    let fail = || GrammarError::syntax("Expected single-use Fortran array argument", line);
    p.expect("block")?;
    p.skip_lines();
    let mut declarations = Vec::new();
    let mut seen = HashSet::new();
    while p.accept("integer") {
        p.expect("(")?;
        if integer(p)? != 8 {
            return Err(fail());
        }
        p.expect(")")?;
        p.expect("::")?;
        let id = p.expect_name()?;
        if !id
            .strip_prefix("ut_actual")
            .is_some_and(|s| !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit()))
            || !seen.insert(id.clone())
        {
            return Err(fail());
        }
        p.expect("(")?;
        let length = integer(p)?;
        p.expect(")")?;
        declarations.push((id, length));
        p.skip_lines();
    }
    if seen.is_empty() {
        return Err(fail());
    }
    let mut arrays = HashMap::new();
    for (id, count) in declarations {
        let a = if count == 0 {
            Node::new("ArrayLiteral").with("elements", Vec::<Node>::new())
        } else {
            p.expect(&id)?;
            p.expect("=")?;
            let a = p.expression()?;
            if !literal(&a) || a.nodes("elements").len() != count {
                return Err(fail());
            }
            p.skip_lines();
            a
        };
        arrays.insert(id, a);
    }
    let body = action_statement(p, false)?;
    p.skip_lines();
    p.expect("end")?;
    p.expect("block")?;
    let mut duplicate = false;
    let result = rewrite(body, |n| {
        if n.is("Name")
            && let Some(id) = n.str("name")
            && seen.contains(id)
        {
            if let Some(a) = arrays.remove(id) {
                return a;
            }
            duplicate = true;
        }
        n
    });
    if duplicate || !arrays.is_empty() {
        return Err(fail());
    }
    Ok(result)
}
