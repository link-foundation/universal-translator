//! Native exponentiation tokens and grouping by grammar.

use super::emitter::{Emitter, field};
use crate::meta::{GrammarError, Node, ontology::library_spellings};

pub(crate) fn power_symbol(id: &str) -> Option<&'static str> {
    match id {
        "d" => Some("^^"),
        "lua" | "julia" | "r" | "matlab" | "vb" => Some("^"),
        "javascript" | "typescript" | "python" | "ruby" | "php" | "perl" | "crystal" | "elixir"
        | "groovy" | "fortran" | "ada" | "bash" => Some("**"),
        _ => None,
    }
}

pub(crate) fn left_power(id: &str) -> bool {
    matches!(id, "matlab" | "vb")
}

fn library_power(
    emitter: &mut Emitter,
    id: &str,
    left: &Node,
    right: &Node,
) -> Result<String, GrammarError> {
    let Some(callee) = library_spellings("library-power", "call", Some(id))
        .first()
        .copied()
    else {
        return Err(GrammarError::new(format!(
            "Exponentiation is not supported in {id}"
        )));
    };
    let dependency = match id {
        "c" | "objc" => Some("math.h"),
        "cpp" => Some("cmath"),
        "csharp" => Some("System"),
        "go" => Some("math"),
        "swift" => Some("Foundation"),
        "dart" => Some("dart:math"),
        "nim" => Some("std/math"),
        "pascal" => Some("Math"),
        _ => None,
    };
    if let Some(dependency) = dependency {
        emitter.uses.insert(dependency);
    }
    let mut operand = |item: &Node| {
        if item.str("type") == Some("integer")
            && matches!(
                id,
                "go" | "kotlin" | "swift" | "nim" | "zig" | "blood" | "kova"
            )
        {
            emitter.expression(
                &Node::new("ToReal")
                    .with("operand", item.clone())
                    .with("type", "real"),
            )
        } else {
            emitter.expression(item)
        }
    };
    let prefix = if id == "zig" { "f64, " } else { "" };
    Ok(format!(
        "{callee}({prefix}{}, {})",
        operand(left)?,
        operand(right)?
    ))
}

pub(crate) fn write_power(
    emitter: &mut Emitter,
    expression: &Node,
    parent: f64,
) -> Result<String, GrammarError> {
    let left = field(expression, "left")?;
    let right = field(expression, "right")?;
    if emitter.id() == "rust" {
        if expression.str("type") != Some("real")
            && right.is("Number")
            && right
                .number("value")
                .is_some_and(|n| n > f64::from(u32::MAX))
        {
            return Err(GrammarError::new("Rust integer exponents must fit u32"));
        }
        // Rust casts bind more tightly than infix arithmetic.
        let mut cast_operand =
            |v: &Node| emitter.expression_in(v, if v.is("Binary") { 9.0 } else { 0.0 });
        let lhs = cast_operand(left)?;
        let rhs = cast_operand(right)?;
        return Ok(if expression.str("type") == Some("real") {
            format!("({lhs} as f64).powf({rhs} as f64)")
        } else {
            format!("({lhs} as i64).pow({rhs} as u32)")
        });
    }
    let id = emitter.syntax.id;
    let Some(symbol) = power_symbol(id)
        .filter(|_| !(emitter.id() == "javascript" && emitter.syntax.version == Some("es5")))
    else {
        return library_power(emitter, id, left, right);
    };
    // Group nested exponents for left-associative grammars and Ada,
    // where unparenthesized chains are invalid.
    let right_level = if left_power(emitter.id()) || emitter.id() == "ada" {
        9.0
    } else {
        8.0
    };
    // An integer base and exponent would truncate negative powers in Fortran.
    let base = if id == "fortran"
        && expression.str("type") == Some("real")
        && left.str("type") == Some("integer")
        && right.str("type") == Some("integer")
    {
        emitter.expression(
            &Node::new("ToReal")
                .with("operand", left.clone())
                .with("type", "real"),
        )?
    } else {
        emitter.expression_in(left, 9.0)?
    };
    let result = format!(
        "{base} {symbol} {}",
        emitter.expression_in(right, right_level)?
    );
    // Keep powers starting with a parenthesis inside a command argument.
    let command =
        parent == 0.0 && matches!(emitter.id(), "ruby" | "crystal") && result.starts_with('(');
    Ok(if parent > 8.0 || command {
        format!("({result})")
    } else {
        result
    })
}

#[cfg(test)]
mod tests {
    use crate::{Options, translate_fragment};

    #[test]
    fn native_powers_obey_the_source_grammar() {
        for (language, source, expected) in [
            (
                "vb",
                "Console.WriteLine(2 ^ 3 ^ 2)",
                "print((2 ** 3) ** 2)\n",
            ),
            (
                "matlab",
                r"fprintf('%d\n', 2 ^ 3 ^ 2);",
                "print((2 ** 3) ** 2)\n",
            ),
            ("r", "print(2 ** 3 ^ 2)", "print(2 ** 3 ** 2)\n"),
            ("d", "writeln(2 ^^ 3 ^^ 2);", "print(2 ** 3 ** 2)\n"),
            ("lua", "print(-2 ^ 2)", "print(-(2 ** 2))\n"),
            ("julia", "println((-2) ^ 2)", "print((-2) ** 2)\n"),
            ("crystal", "puts 2 ** 3", "print(2 ** 3)\n"),
        ] {
            assert_eq!(
                translate_fragment(source, language, "python", Options::default()).unwrap(),
                expected,
                "{language}"
            );
        }
        for (language, source) in [("d", "writeln(2 ** 3);"), ("lua", "print(2 ** 3)")] {
            assert!(
                translate_fragment(source, language, "python", Options::default())
                    .unwrap_err()
                    .to_string()
                    .contains("for exponentiation")
            );
        }
    }
}
