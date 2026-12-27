//! Fortran permits eager evaluation of logical operands. Evaluate the
//! subscript only after its guard, including in the condition of each loop.
use super::{
    Emitter, GrammarError, Node, Parsed, Parser, Result, field, fortran_if, name, until, walk,
};
use std::collections::HashSet;

fn logical(value: &Node) -> bool {
    value.is("Binary") && matches!(value.str("operator"), Some("and" | "or"))
}

fn evaluate(e: &mut Emitter, value: &Node, flag: &str) -> Result<()> {
    if !logical(value) {
        let expression = e.expression(value)?;
        e.line(&format!("{flag} = {expression}"));
        return Ok(());
    }
    evaluate(e, field(value, "left")?, flag)?;
    let test = if value.str("operator") == Some("and") {
        ".true."
    } else {
        ".false."
    };
    e.line(&format!("if ({flag} .eqv. {test}) then"));
    e.depth += 1;
    evaluate(e, field(value, "right")?, flag)?;
    e.depth -= 1;
    e.line("end if");
    Ok(())
}

fn identifiers(statement: &Node) -> HashSet<String> {
    let mut taken = HashSet::new();
    walk(statement, |n| {
        for key in ["name", "variable", "callee"] {
            if let Some(id) = n.str(key) {
                taken.insert(id.to_ascii_lowercase());
            }
        }
    });
    taken
}

pub(super) fn emit(e: &mut Emitter, statement: &Node) -> Result<bool> {
    if !statement.is("If") && !statement.is("While") {
        return Ok(false);
    }
    let condition = field(statement, "condition")?;
    if !logical(condition) {
        return Ok(false);
    }
    let mut needed = false;
    walk(condition, |n| needed |= n.is("Index"));
    if !needed {
        return Ok(false);
    }
    let taken = identifiers(statement);
    let mut flag = "ut_guard".to_owned();
    while taken.contains(&flag) {
        flag.push('_');
    }
    e.line("block");
    e.depth += 1;
    e.line(&format!("logical :: {flag}"));
    let is_loop = statement.is("While");
    if is_loop {
        e.line("do");
        e.depth += 1;
    }
    evaluate(e, condition, &flag)?;
    if is_loop {
        e.line(&format!("if (.not. {flag}) exit"));
        e.body(field(statement, "body")?)?;
        e.depth -= 1;
        e.line("end do");
    } else {
        e.if_statement(&statement.clone().with("condition", name(flag)))?;
    }
    e.depth -= 1;
    e.line("end block");
    Ok(true)
}

fn read_tree(p: &mut Parser, flag: &str) -> Parsed {
    p.expect(flag)?;
    p.expect("=")?;
    let mut left = p.expression()?;
    p.skip_lines();
    while p.is("if") && p.is_at(".eqv.", 3) {
        for token in ["if", "(", flag, ".eqv."] {
            p.expect(token)?;
        }
        let and = p.accept(".true.");
        if !and {
            p.expect(".false.")?;
        }
        p.expect(")")?;
        p.expect("then")?;
        p.skip_lines();
        let right = read_tree(p, flag)?;
        p.expect("end")?;
        p.expect("if")?;
        p.skip_lines();
        left = Node::new("Binary")
            .with("operator", if and { "and" } else { "or" })
            .with("left", left)
            .with("right", right);
    }
    Ok(left)
}

pub(super) fn read(p: &mut Parser) -> Parsed {
    p.expect("block")?;
    p.skip_lines();
    p.expect("logical")?;
    p.expect("::")?;
    let flag = p.expect_name()?;
    p.skip_lines();
    let is_loop = p.accept("do");
    p.skip_lines();
    let condition = read_tree(p, &flag)?;
    p.expect("if")?;
    let statement = if is_loop {
        for token in ["(", ".not.", &flag, ")", "exit"] {
            p.expect(token)?;
        }
        Node::new("While")
            .with("condition", condition)
            .with("body", until(p, "do")?)
    } else {
        let branch = fortran_if(p, true)?;
        if !branch
            .node("condition")
            .is_some_and(|n| n.is("Name") && n.str("name") == Some(flag.as_str()))
        {
            return Err(GrammarError::syntax(
                "Expected Fortran guard",
                p.current().line,
            ));
        }
        branch.with("condition", condition)
    };
    p.skip_lines();
    p.expect("end")?;
    p.expect("block")?;
    if identifiers(&statement).contains(&flag.to_ascii_lowercase()) {
        return Err(GrammarError::syntax(
            "Reused Fortran guard",
            p.current().line,
        ));
    }
    Ok(statement)
}
