//! Bash: functions read their arguments into local variables and leave
//! their value in REPLY; integers are computed inside (( )) and $(( )).
//! A call inside a value runs first as a command of its own, so `f(g(x))`
//! becomes `g "$x"` and then `f "$REPLY"`. A value is a word: a number,
//! literal text, "$name" or $((arithmetic)).

mod words;
use words::{integer_vector, quoted, word};

use std::collections::{HashMap, HashSet};

use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Result, field};
use crate::formal::lexer::{Token, TokenType};
use crate::formal::numbers::number_text;
use crate::formal::parser::{Parsed, Parser, counting_loop};
use crate::meta::GrammarError;
use crate::meta::runtime_operations::operation;
use crate::meta::{Node, block, name, number, text, walk};

pub(crate) struct Bash;

/// Inside double quotes a backslash only escapes these characters.
const QUOTED_ESCAPES: &str = "$\"\\`";
/// The variable a function leaves its value in.
const REPLY: &str = "REPLY";
const BYTE_REPLY: &str = "REPLY_BYTES";

/// The statements whose values may use REPLY, and the fields that hold them.
const STATEMENT_KINDS: [&str; 9] = [
    "Print",
    "Return",
    "Declaration",
    "Assignment",
    "IndexAssignment",
    "Evaluate",
    "If",
    "While",
    "CountingLoop",
];
const VALUE_FIELDS: [&str; 6] = ["index", "value", "expression", "condition", "start", "end"];

fn ansi_escape(code: char) -> char {
    match code {
        'n' => '\n',
        't' => '\t',
        'r' => '\r',
        other => other,
    }
}

/// The variables that keep a value while the next call runs: REPLY_1, ...
fn is_kept(identifier: &str) -> bool {
    identifier
        .strip_prefix("REPLY_")
        .is_some_and(|digits| !digits.is_empty() && digits.chars().all(|c| c.is_ascii_digit()))
}

/// REPLY_1=$REPLY keeps the value of the call before it.
fn keeps(statement: &Node) -> bool {
    is_kept(statement.str("name").unwrap_or_default())
        && statement
            .node("value")
            .is_some_and(|value| value.is_name(REPLY))
}

fn is_word_character(character: char) -> bool {
    character.is_ascii_alphanumeric() || character == '_'
}

// ---- joining calls back into values ----

/// The call whose value REPLY holds, the calls whose values were kept, and
/// whether the statement read REPLY.
#[derive(Default)]
struct Replies {
    current: Option<Node>,
    kept: HashMap<String, Node>,
    used: bool,
}

/// Put the calls back into the values that read REPLY or a kept value.
fn restore(expression: &Node, values: &mut Replies) -> Node {
    let mut restored = expression.clone();
    match expression.kind.as_str() {
        "Name" => {
            let identifier = expression.str("name").unwrap_or_default();
            if identifier == REPLY
                && let Some(current) = &values.current
            {
                values.used = true;
                return current.clone();
            }
            return values.kept.get(identifier).cloned().unwrap_or(restored);
        }
        "Binary" => {
            for key in ["left", "right"] {
                if let Some(part) = expression.node(key) {
                    restored.set(key, restore(part, values));
                }
            }
        }
        "Index" => {
            if let Some(index) = expression.node("index") {
                restored.set("index", restore(index, values));
            }
        }
        "Unary" => {
            if let Some(operand) = expression.node("operand") {
                restored.set("operand", restore(operand, values));
            }
        }
        "Call" | "Interpolation" => {
            let key = if expression.is("Call") {
                "arguments"
            } else {
                "parts"
            };
            let parts: Vec<Node> = expression
                .nodes(key)
                .into_iter()
                .map(|part| restore(part, values))
                .collect();
            restored.set(key, parts);
        }
        _ => {}
    }
    restored
}

/// A call followed by a statement that reads REPLY is a call inside that
/// statement; a call whose value nobody reads is a statement of its own.
fn join_replies(statements: Vec<Node>) -> Vec<Node> {
    let mut joined = Vec::new();
    let mut values = Replies::default();
    let flush = |values: &mut Replies, joined: &mut Vec<Node>| {
        if let Some(current) = values.current.take() {
            joined.push(Node::new("Evaluate").with("expression", current));
        }
    };
    for statement in statements.into_iter().flat_map(|item| {
        if item.is("Statements") {
            item.node_list("statements")
        } else {
            vec![item]
        }
    }) {
        if statement.is("Skip") {
            continue;
        }
        if !STATEMENT_KINDS.contains(&statement.kind.as_str()) {
            flush(&mut values, &mut joined);
            joined.push(statement);
            continue;
        }
        if keeps(&statement)
            && let Some(current) = values.current.take()
        {
            let kept = statement.str("name").unwrap_or_default().to_owned();
            values.kept.insert(kept, current);
            continue;
        }
        values.used = false;
        let mut restored = statement.clone();
        for key in VALUE_FIELDS {
            if let Some(value) = statement.node(key) {
                restored.set(key, restore(value, &mut values));
            }
        }
        if !values.used {
            flush(&mut values, &mut joined);
        }
        values.current = None;
        match restored.node("expression") {
            Some(call) if restored.is("Evaluate") && call.is("Call") => {
                values.current = Some(crate::source_origins::inherit(call.clone(), &restored));
            }
            _ => joined.push(restored),
        }
    }
    flush(&mut values, &mut joined);
    joined
}

// ---- reading words ----

#[derive(Clone, Default)]
struct ReadScope {
    scalar_parameters: HashSet<String>,
    random_draw_bindings: HashSet<String>,
    vector_positions: HashMap<String, HashSet<usize>>,
}

pub(crate) fn set_random_draw_bindings(p: &mut Parser, bindings: &[String]) {
    p.state::<ReadScope>().random_draw_bindings = bindings
        .iter()
        .filter(|binding| crate::formal::runtime_operations::is_random_binding(binding))
        .cloned()
        .collect();
}

const LAZY_DRAW_ERROR: &str =
    "Bash arithmetic expands a bounded draw before evaluating a short-circuit operand";

fn has_lazy_draw(term: &Node, mut is_draw: impl FnMut(&Node) -> bool) -> bool {
    if !term.is("Binary") || !matches!(term.str("operator"), Some("and" | "or")) {
        return false;
    }
    let mut found = false;
    if let Some(right) = term.node("right") {
        walk(right, |operand| found = found || is_draw(operand));
    }
    found
}

/// The locale change and output are contained in the command substitution.
fn read_scoped_length(p: &mut Parser) -> Option<Node> {
    let locale = p.peek(2);
    let measure = match (locale.kind, locale.value.as_str()) {
        (TokenType::Text, "C") => "TextUtf8Length",
        (TokenType::Text, "C.UTF-8") => "TextLength",
        _ => return None,
    };
    let format = p.peek(6);
    let expansion = p.peek(7);
    if !p.is("LC_ALL")
        || !p.is_at("=", 1)
        || !p.is_at(";", 3)
        || !p.is_at("builtin", 4)
        || !p.is_at("printf", 5)
        || format.kind != TokenType::Text
        || format.value != "%s"
        || expansion.quote != Some('"')
        || !p.is_at(")", 8)
    {
        return None;
    }
    let identifier = expansion.value.strip_prefix("${#")?.strip_suffix('}')?;
    let mut characters = identifier.chars();
    if !characters
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic() || first == '_')
        || !characters.all(is_word_character)
    {
        return None;
    }
    let identifier = identifier.to_owned();
    if !p
        .state::<ReadScope>()
        .scalar_parameters
        .contains(&identifier)
    {
        return None;
    }
    let expression = operation(measure)?.expression(vec![name(identifier)])?;
    p.position += 9;
    Some(expression)
}

fn validate_length_bindings(body: &Node, line: usize) -> Parsed<()> {
    let mut updated = HashSet::new();
    let mut measured = Vec::new();
    walk(body, |term| match term.kind.as_str() {
        "Declaration" | "Assignment" | "IndexAssignment" | "CountingLoop" => {
            if let Some(binding) = term.str("name").or_else(|| term.str("variable")) {
                updated.insert(binding.to_owned());
            }
        }
        "TextLength" | "TextUtf8Length" => {
            if let Some(binding) = term
                .node_list("arguments")
                .first()
                .and_then(|arg| arg.str("name"))
            {
                measured.push(binding.to_owned());
            }
        }
        _ => {}
    });
    if let Some(binding) = measured.iter().find(|binding| updated.contains(*binding)) {
        return Err(GrammarError::syntax(
            format!("Bash text length requires an unchanged scalar parameter \"{binding}\""),
            line,
        ));
    }
    Ok(())
}

/// $((arithmetic)), $(command; echo $REPLY), $name, ${name} and $'text'.
fn substitution(p: &mut Parser) -> Parsed {
    p.expect("$")?;
    if p.is("(") && p.is_at("(", 1) {
        p.position += 2;
        let value = p.expression()?;
        p.expect(")")?;
        p.expect(")")?;
        return Ok(value);
    }
    if p.accept("(") {
        if let Some(measure) = read_scoped_length(p) {
            return Ok(measure);
        }
        let call = command(p)?;
        let output = if p.accept(";") {
            p.expect("echo")?;
            Some(word(p)?)
        } else {
            None
        };
        if call.str("callee").is_some_and(|binding| {
            p.state::<ReadScope>()
                .random_draw_bindings
                .contains(binding)
        }) && !output.is_some_and(|term| term.is_name(REPLY))
        {
            return Err(GrammarError::syntax(
                "Bash bounded draws must return REPLY from command substitution",
                p.current().line,
            ));
        }
        p.expect(")")?;
        return Ok(call);
    }
    if p.accept("{") {
        // ${#a[@]}: the length of the array a.
        if p.accept("#") {
            let array = name(p.expect_name()?);
            for symbol in ["[", "@", "]", "}"] {
                p.expect(symbol)?;
            }
            return Ok(Node::new("Length").with("array", array));
        }
        let found = name(p.expect_name()?);
        if p.accept("[") {
            let index = p.expression()?;
            p.expect("]")?;
            p.expect("}")?;
            return Ok(Node::new("Index").with("array", found).with("index", index));
        }
        p.expect("}")?;
        return Ok(found);
    }
    let token = p.next()?;
    if token.kind == TokenType::Name {
        return Ok(name(token.value));
    }
    if token.kind == TokenType::Text && token.quote == Some('\'') {
        let mut decoded = String::new();
        let mut characters = token.value.chars();
        while let Some(character) = characters.next() {
            match character {
                '\\' => decoded.extend(characters.next().map(ansi_escape)),
                other => decoded.push(other),
            }
        }
        return Ok(text(decoded));
    }
    Err(GrammarError::syntax(
        format!("Unexpected \"${}\"", token.value),
        token.line,
    ))
}

fn positional_local(p: &Parser) -> bool {
    let start = if p.is_at("(", 3) { 4 } else { 3 };
    p.is("local") && p.is_at("$", start) && p.kind(start + 1) == TokenType::Number
}

/// A command and its arguments, up to the end of the command.
fn command(p: &mut Parser) -> Parsed {
    let callee = p.expect_name()?;
    let mut values = Vec::new();
    while !p.is(")") && !at_command_end(p) {
        let vector = p
            .state::<ReadScope>()
            .vector_positions
            .get(&callee)
            .is_some_and(|indices| indices.contains(&values.len()));
        values.push(if vector { integer_vector(p)? } else { word(p)? });
    }
    Ok(Node::new("Call")
        .with("callee", callee)
        .with("arguments", values))
}

// ---- reading statements ----

fn at_command_end(p: &Parser) -> bool {
    p.is(";")
        || matches!(
            p.kind(0),
            TokenType::Newline | TokenType::End | TokenType::Comment
        )
}

fn adjacent(left: &Token, right: &Token) -> bool {
    left.raw_span
        .zip(right.raw_span)
        .is_some_and(|((_, end), (start, _))| end == start)
}

// A shell function can override the bare builtin spelling.
fn has_builtin_override(p: &Parser, action: &str) -> bool {
    p.tokens.windows(4).any(|tokens| {
        tokens[0].kind == TokenType::Name
            && tokens[0].value == action
            && tokens[1].value == "("
            && tokens[2].value == ")"
            && tokens[3].value == "{"
    })
}

fn loop_transfer(p: &mut Parser) -> Parsed<Option<Node>> {
    let offset = usize::from(p.is("builtin"));
    let action = match p.value(offset) {
        "break" => "break",
        "continue" => "continue",
        _ => return Ok(None),
    };
    if p.kind(offset) != TokenType::Name || (offset == 0 && has_builtin_override(p, action)) {
        return Ok(None);
    }
    p.position += 1 + offset;
    if p.kind(0) == TokenType::Number && p.value(0) == "1" {
        p.next()?;
    }
    if !at_command_end(p) {
        return Err(GrammarError::syntax(
            "Bash loop transfers require the nearest loop",
            p.current().line,
        ));
    }
    Ok(Some(Node::new("LoopControl").with("action", action)))
}

/// `; return` on the line of the command that leaves the value.
fn returns(p: &mut Parser) -> bool {
    if p.is(";") && p.is_at("return", 1) {
        p.position += 2;
        return true;
    }
    false
}

fn stderr_redirect(p: &Parser) -> bool {
    p.is(">")
        && p.is_at("&", 1)
        && adjacent(p.peek(0), p.peek(1))
        && p.kind(2) == TokenType::Number
        && p.value(2) == "2"
}

fn literal_output_word(p: &Parser) -> bool {
    let ansi = p.is("$") && adjacent(p.peek(0), p.peek(1));
    let literal = p.peek(usize::from(ansi));
    if literal.kind != TokenType::Text || literal.quote != Some('\'') {
        return false;
    }
    if !ansi {
        return true;
    }
    let mut chars = literal.value.chars();
    while let Some(character) = chars.next() {
        if character == '\\' && !matches!(chars.next(), Some('n' | 't' | 'r' | '\\' | '\'')) {
            return false;
        }
    }
    true
}

/// echo word, or printf with a single string conversion or line break.
fn output(p: &mut Parser, qualified: bool) -> Parsed {
    let printf = p.next()?.value == "printf";
    let format = if printf {
        output_format(p)?
    } else {
        echo_format(p).to_owned()
    };
    let ends = at_command_end(p) || (printf && stderr_redirect(p));
    if format == "\\n" && !ends {
        return Err(GrammarError::syntax(
            "Unexpected argument to a newline-only printf",
            p.current().line,
        ));
    }
    let newline = format.is_empty() || format.ends_with("\\n");
    let literal = ends || literal_output_word(p);
    let value = if ends { text("") } else { word(p)? };
    let kind = if printf && stderr_redirect(p) {
        p.position += 3;
        if !literal
            || !value.is("Text")
            || value.str("value").is_some_and(|text| text.contains('\0'))
            || !at_command_end(p)
            || has_builtin_override(p, if qualified { "builtin" } else { "printf" })
        {
            return Err(GrammarError::syntax(
                "Bash standard error requires literal builtin printf",
                p.current().line,
            ));
        }
        "PrintError"
    } else {
        "Print"
    };
    Ok(Node::new(kind)
        .with("value", value)
        .with("newline", newline))
}

fn echo_format(p: &mut Parser) -> &'static str {
    if p.is("-") && p.is_at("n", 1) && adjacent(p.peek(0), p.peek(1)) {
        p.position += 2;
        return "%s";
    }
    ""
}

fn output_format(p: &mut Parser) -> Parsed<String> {
    let format = p.next()?;
    if format.kind != TokenType::Text || !["%s", "%s\\n", "\\n"].contains(&format.value.as_str()) {
        return Err(GrammarError::syntax(
            format!("Unsupported printf format \"{}\"", format.value),
            format.line,
        ));
    }
    Ok(format.value)
}

/// (( expression ))
fn arithmetic(p: &mut Parser) -> Parsed {
    p.expect("(")?;
    p.expect("(")?;
    let value = p.expression()?;
    p.expect(")")?;
    p.expect(")")?;
    Ok(value)
}

fn numeric_test_operand(p: &mut Parser) -> Parsed {
    let negative = p.is("-") && adjacent(p.peek(0), p.peek(1));
    let offset = usize::from(negative);
    let literal = p.kind(offset) == TokenType::Number
        && p.value(offset).bytes().all(|byte| byte.is_ascii_digit());
    if literal || (p.is("$") && p.is_at("(", 1) && p.is_at("(", 2)) {
        return word(p);
    }
    Err(GrammarError::syntax(
        "Expected a Bash integer test operand",
        p.current().line,
    ))
}

fn read_condition(p: &mut Parser) -> Parsed {
    if !p.accept("[") {
        return arithmetic(p);
    }
    let left = numeric_test_operand(p)?;
    let joined = adjacent(p.peek(0), p.peek(1));
    p.expect("-")?;
    let token = p.next()?;
    let operator = match (joined, token.kind, token.value.as_str()) {
        (true, TokenType::Name, "eq") => "equal",
        (true, TokenType::Name, "ne") => "notEqual",
        (true, TokenType::Name, "lt") => "less",
        (true, TokenType::Name, "le") => "lessOrEqual",
        (true, TokenType::Name, "gt") => "greater",
        (true, TokenType::Name, "ge") => "greaterOrEqual",
        _ => {
            return Err(GrammarError::syntax(
                format!("Unsupported Bash test operator \"-{}\"", token.value),
                token.line,
            ));
        }
    };
    let right = numeric_test_operand(p)?;
    p.expect("]")?;
    Ok(Node::new("Binary")
        .with("operator", operator)
        .with("left", left)
        .with("right", right))
}

/// The statements of a block up to the word that ends it.
fn up_to(p: &mut Parser, ends: &[&str]) -> Parsed {
    let found = p.statements_until(&|parser: &Parser| ends.iter().any(|end| parser.is(end)))?;
    Ok(block(join_replies(found)))
}

/// ; do ... done
fn do_block(p: &mut Parser) -> Parsed {
    p.skip_lines();
    p.expect("do")?;
    let body = up_to(p, &["done"])?;
    p.expect("done")?;
    Ok(body)
}

/// if condition; then ... elif condition; then ... else ... fi
fn bash_if(p: &mut Parser) -> Parsed {
    let condition = read_condition(p)?;
    p.skip_lines();
    p.expect("then")?;
    let then = up_to(p, &["elif", "else", "fi"])?;
    let statement = Node::new("If")
        .with("condition", condition)
        .with("then", then);
    if p.accept("elif") {
        return Ok(statement.with("otherwise", bash_if(p)?));
    }
    let otherwise = if p.accept("else") {
        Some(up_to(p, &["fi"])?)
    } else {
        None
    };
    p.expect("fi")?;
    Ok(statement.with_opt("otherwise", otherwise))
}

/// for (( i = a; condition; update )); do ... done
fn bash_for(p: &mut Parser) -> Parsed {
    p.expect("(")?;
    p.expect("(")?;
    let variable = p.expect_name()?;
    p.expect("=")?;
    let initial = Node::new("Assignment")
        .with("name", variable)
        .with("operator", "=")
        .with("value", p.expression()?);
    p.expect(";")?;
    let condition = p.expression()?;
    p.expect(";")?;
    let update = p.for_update()?;
    p.expect(")")?;
    p.expect(")")?;
    counting_loop(initial, condition, update, do_block(p)?)
}

impl ParserDialect for Bash {
    /// The script runs from top to bottom; `name() { ... }` defines a
    /// function, and `source` loads the common library.
    fn program(&self, p: &mut Parser) -> Parsed {
        let mut items = Vec::new();
        while p.kind(0) != TokenType::End {
            p.gather_comments(&mut items);
            if p.kind(0) == TokenType::End {
                break;
            }
            if (p.is("source") || p.is(".")) && !p.is_at("=", 1) {
                let start = p.position;
                p.skip_line();
                let used: Vec<String> = p.tokens[start..p.position]
                    .iter()
                    .map(|token| match token.quote {
                        Some(q) => format!("{q}{}{q}", token.value),
                        None => token.value.clone(),
                    })
                    .collect();
                let line = used.join(" ");
                if line == crate::formal::io::BASH_LIBRARY
                    && !has_builtin_override(p, "write_file_bytes")
                {
                    p.state::<ReadScope>()
                        .vector_positions
                        .insert("write_file_bytes".into(), HashSet::from([1]));
                }
                items.push(Node::new("Import").with("text", line));
            } else if p.is_at("(", 1) && p.is_at(")", 2) {
                items.push(p.function_definition()?);
            } else {
                items.push(p.statement()?);
            }
            p.skip_lines_keeping(&mut items);
        }
        // The #! line names the interpreter; it is not a comment.
        let items: Vec<Node> = join_replies(items)
            .into_iter()
            .filter(|item| {
                !item.is("Comment") || !item.str("text").unwrap_or_default().starts_with('!')
            })
            .collect();
        let source = Node::new("SourceProgram")
            .with("language", p.syntax.id)
            .with("items", items);
        let bindings = &p.state::<ReadScope>().random_draw_bindings;
        if !bindings.is_empty() {
            let mut found = false;
            walk(&source, |term| {
                found = found
                    || has_lazy_draw(term, |operand| {
                        operand
                            .str("callee")
                            .is_some_and(|callee| bindings.contains(callee))
                    });
            });
            if found {
                return Err(GrammarError::syntax(LAZY_DRAW_ERROR, p.current().line));
            }
        }
        Ok(source)
    }

    /// The leading local commands bind the function's positional arguments.
    fn function_definition(&self, p: &mut Parser) -> Parsed {
        let function = p.expect_name()?;
        p.expect("(")?;
        p.expect(")")?;
        p.expect("{")?;
        p.skip_lines();
        let mut parameters = Vec::new();
        let mut statements = Vec::new();
        p.gather_comments(&mut statements);
        let mut scalar_parameters = HashSet::new();
        let mut vectors = HashSet::new();
        let mut names = HashSet::new();
        while positional_local(p) {
            p.position += 1;
            while p.kind(0) == TokenType::Name && p.is_at("=", 1) {
                let parameter = p.next()?.value;
                p.expect("=")?;
                let vector = p.accept("(");
                p.expect("$")?;
                let argument = p.next()?;
                let expected = parameters.len() + 1;
                if expected > 9
                    || argument.kind != TokenType::Number
                    || argument.value != expected.to_string()
                {
                    return Err(GrammarError::syntax(
                        format!("Expected Bash positional argument ${expected}"),
                        argument.line,
                    ));
                }
                if !names.insert(parameter.clone()) {
                    return Err(GrammarError::syntax(
                        format!("Duplicate Bash parameter \"{parameter}\""),
                        argument.line,
                    ));
                }
                let binding = Node::new("Parameter").with("name", parameter.clone());
                if vector {
                    p.expect(")")?;
                    vectors.insert(parameters.len());
                    parameters.push(binding.with("type", "array"));
                } else {
                    scalar_parameters.insert(parameter);
                    parameters.push(binding);
                }
            }
            if !p.is(";") && !matches!(p.kind(0), TokenType::Newline | TokenType::Comment) {
                return Err(GrammarError::syntax(
                    "Expected end of Bash local declaration",
                    p.current().line,
                ));
            }
            p.skip_lines_keeping(&mut statements);
            p.gather_comments(&mut statements);
        }
        p.state::<ReadScope>()
            .vector_positions
            .insert(function.clone(), vectors);
        p.state::<ReadScope>().scalar_parameters = scalar_parameters;
        statements.extend(p.statements_until(&|parser| parser.is("}"))?);
        let body = block(join_replies(statements));
        p.state::<ReadScope>().scalar_parameters.clear();
        validate_length_bindings(&body, p.current().line)?;
        p.expect("}")?;
        Ok(Node::new("Function")
            .with("name", function)
            .with("parameters", parameters)
            .with("body", body))
    }

    /// Assignments, local declarations, if, while, for, output, returns and
    /// commands.
    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.accept("if") {
            return bash_if(p);
        }
        if p.accept("while") {
            let condition = read_condition(p)?;
            return Ok(Node::new("While")
                .with("condition", condition)
                .with("body", do_block(p)?));
        }
        if p.accept("for") {
            return bash_for(p);
        }
        if p.accept("return") {
            return Ok(Node::new("Return"));
        }
        if p.accept("local") {
            // `local i` before a loop keeps its counter inside the function.
            if !p.is_at("=", 1) {
                p.position += 1;
                return Ok(Node::new("Skip"));
            }
            let variable = p.expect_name()?;
            p.expect("=")?;
            return Ok(Node::new("Declaration")
                .with("name", variable)
                .with("value", word(p)?)
                .with("mutable", true));
        }
        // a[index]=value
        if p.is_element_assignment().is_some() {
            let variable = p.next()?.value;
            p.position += 1;
            let index = p.expression()?;
            p.expect("]")?;
            p.expect("=")?;
            return Ok(Node::new("IndexAssignment")
                .with("name", variable)
                .with("index", index)
                .with("value", word(p)?));
        }
        if p.kind(0) == TokenType::Name && p.is_at("=", 1) {
            let variable = p.next()?.value;
            p.position += 1;
            let value = word(p)?;
            // REPLY=value; return
            return Ok(if variable == REPLY && returns(p) {
                Node::new("Return").with("value", value)
            } else {
                Node::new("Assignment")
                    .with("name", variable)
                    .with("operator", "=")
                    .with("value", value)
            });
        }
        if p.is("builtin") && p.is_at("printf", 1) {
            p.next()?;
            return output(p, true);
        }
        if p.is("echo") || p.is("printf") {
            return output(p, false);
        }
        if let Some(transfer) = loop_transfer(p)? {
            return Ok(transfer);
        }
        // f arguments; return
        let call = command(p)?;
        Ok(if returns(p) {
            Node::new("Return").with("value", call)
        } else {
            Node::new("Evaluate").with("expression", call)
        })
    }

    fn primary(&self, p: &mut Parser) -> Parsed {
        if p.is("$") {
            return substitution(p);
        }
        if p.kind(0) == TokenType::Text {
            let token = p.next()?;
            return if token.quote == Some('\'') {
                Ok(text(token.value))
            } else {
                quoted(p, &token)
            };
        }
        p.base_primary()
    }
}

// ---- writing ----

/// Whether a function is being written, the value in REPLY that the next
/// command may read, and the variables that keep values while other calls
/// run. A value a call leaves is written as a placeholder name until the
/// statement knows whether it stays in REPLY or moves to REPLY_n.
#[derive(Default)]
struct Script {
    in_function: bool,
    pending: Option<String>,
    pending_array: bool,
    kept: usize,
    placeholders: usize,
    moved: HashMap<String, String>,
}

const PLACEHOLDER: char = '\u{1}';

/// The variable a name stands for, placeholders included.
fn resolve(e: &mut Emitter, identifier: &str) -> String {
    if !identifier.starts_with(PLACEHOLDER) {
        return identifier.to_owned();
    }
    e.state::<Script>()
        .moved
        .get(identifier)
        .cloned()
        .unwrap_or_else(|| REPLY.to_owned())
}

/// A command with its arguments. Inside quotes or another command the
/// arguments are not quoted again.
fn command_line(e: &mut Emitter, call: &Node, nested: bool) -> Result<String> {
    let mut pieces = vec![call.str("callee").unwrap_or_default().to_owned()];
    for value in call.nodes("arguments") {
        if value.is("Name") && value.str("type") == Some("array") {
            let identifier = resolve(e, value.str("name").unwrap_or_default());
            pieces.push(format!("\"${{{identifier}[*]}}\""));
        } else if value.is("ArrayLiteral")
            && value.nodes("elements").iter().all(|item| {
                item.is("Number")
                    && item
                        .number("value")
                        .is_some_and(|n| n.fract() == 0.0 && n.abs() <= 9_007_199_254_740_991.0)
            })
        {
            let words = value
                .nodes("elements")
                .into_iter()
                .map(number_text)
                .collect::<Vec<_>>();
            pieces.push(format!("'{}'", words.join(" ")));
        } else {
            pieces.push(word_of(e, value, nested)?);
        }
    }
    Ok(pieces.join(" "))
}

/// A value as one word.
fn word_of(e: &mut Emitter, value: &Node, nested: bool) -> Result<String> {
    let quoted = |inner: String| {
        if nested {
            inner
        } else {
            format!("\"{inner}\"")
        }
    };
    Ok(match value.kind.as_str() {
        "Number" if value.str("type") == Some("real") && value.number("value").is_some() => {
            crate::formal::numbers::real_text(value.number("value").unwrap_or_default())
        }
        "Number" => number_text(value),
        "Boolean" => {
            let (yes, no) = e.syntax.words.unwrap_or(("true", "false"));
            if value.flag("value") == Some(true) {
                yes
            } else {
                no
            }
            .to_owned()
        }
        "Text" => e.quote(value.str("value").unwrap_or_default()),
        "Name" => {
            let identifier = resolve(e, value.str("name").unwrap_or_default());
            if nested && value.str("type") == Some("array") {
                format!("(\"${{{identifier}[@]}}\")")
            } else {
                quoted(format!("${identifier}"))
            }
        }
        "Call" | "RandomBelow" | "TextLength" | "TextUtf8Length" | "TextUtf16Length"
        | "AbsoluteValue" | "TextCompare" => quoted(e.expression(value)?),
        "Interpolation" => e.interpolation(&value.node_list("parts"))?,
        "ArrayLiteral" => {
            let mut words = Vec::new();
            for element in value.nodes("elements") {
                words.push(word_of(e, element, false)?);
            }
            format!("({})", words.join(" "))
        }
        "Index" if matches!(value.str("type"), Some("text" | "real")) => {
            quoted(format!("${{{}}}", e.expression(value)?))
        }
        "Length" => quoted(e.expression(value)?),
        _ => {
            // $(((a ... reads as $(( (a ..., so the inner bracket stands apart.
            let inner = e.expression(value)?;
            if inner.starts_with('(') {
                format!("$(( {inner} ))")
            } else {
                format!("$(({inner}))")
            }
        }
    })
}

fn random_call(e: &Emitter, expression: &Node) -> Result<Node> {
    let (_, binding) = e
        .runtime_operations
        .iter()
        .find(|(kind, _)| *kind == "RandomBelow")
        .ok_or_else(|| GrammarError::new("Missing Bash bounded random helper"))?;
    Ok(Node::new("Call")
        .with("callee", binding.clone())
        .with("arguments", expression.node_list("arguments")))
}

/// Calls inside a value run first, innermost first; each leaves its value
/// in REPLY, which the next call or the statement reads.
fn lift(e: &mut Emitter, expression: &Node) -> Result<Node> {
    if let Some(code) = crate::meta::real_reductions::bash_real_helper(expression) {
        let (_, binding) = e
            .runtime_operations
            .iter()
            .find(|(k, _)| *k == "RealArithmetic")
            .ok_or_else(|| GrammarError::new("Missing Bash arithmetic helper"))?;
        let call = Node::new("Call").with("callee", binding.clone()).with(
            "arguments",
            vec![
                number(code as f64),
                field(expression, "left")?.clone(),
                field(expression, "right")?.clone(),
            ],
        );
        return lift(e, &call);
    }
    let mut lifted = expression.clone();
    match expression.kind.as_str() {
        "TextItem" | "TextSlice" => {
            let (_, binding) = e
                .runtime_operations
                .iter()
                .find(|(kind, _)| *kind == expression.kind.as_str())
                .ok_or_else(|| GrammarError::new("Missing Bash scalar text helper"))?;
            let call = Node::new("Call")
                .with("callee", binding.clone())
                .with("arguments", expression.node_list("arguments"));
            return lift(e, &call);
        }
        "AbsoluteValue" | "TextLength" | "TextUtf8Length" | "TextUtf16Length" | "TextCompare"
        | "Call" | "ReadLine" | "ReadFileBytes" | "WriteFileBytes" | "ProcessArguments"
        | "ReadFile" | "ReadFileLines" | "TextCharacters" | "WriteFile" | "ThreadStart"
        | "ThreadJoin" | "TcpListen" | "TcpLocalPort" | "TcpConnect" | "TcpAccept" | "TcpSend"
        | "TcpReceive" | "TcpClose" => {
            let values = expression
                .nodes("arguments")
                .into_iter()
                .map(|part| lift(e, part))
                .collect::<Result<Vec<_>>>()?;
            if expression.is("TcpReceive") {
                e.uses.insert("input-lines");
            }
            if expression.is("ThreadStart") {
                let worker = values
                    .first()
                    .filter(|v| v.is("FunctionReference"))
                    .and_then(|v| v.str("name"))
                    .ok_or_else(|| GrammarError::new("Bash needs a named worker"))?;
                lifted.set("arguments", vec![text(worker)]);
            } else if expression.is("ProcessArguments") {
                e.uses.insert("input-lines");
                lifted.set(
                    "arguments",
                    vec![number(if expression.flag("includeProgram") == Some(true) {
                        1.0
                    } else {
                        0.0
                    })],
                );
            } else {
                lifted.set("arguments", values);
            }
            if expression.is("TextCharacters") {
                let (_, binding) = e
                    .runtime_operations
                    .iter()
                    .find(|(k, _)| *k == "TextCharacters")
                    .ok_or_else(|| GrammarError::new("Missing Bash scalar text helper"))?;
                lifted.set("callee", binding.clone());
            } else if expression.kind.starts_with("Text") || expression.is("AbsoluteValue") {
                return Ok(lifted);
            }
            run(e, &lifted)?;
            let state = e.state::<Script>();
            state.placeholders += 1;
            let placeholder = format!("{PLACEHOLDER}{}", state.placeholders);
            state.pending = Some(placeholder.clone());
            state.pending_array = expression.is("ReadFileBytes")
                || expression.is("ReadFileLines")
                || expression.is("TextCharacters")
                || expression.is("ProcessArguments")
                || expression.str("operation") == Some("map-keys");
            return Ok(if state.pending_array {
                state
                    .moved
                    .insert(placeholder.clone(), BYTE_REPLY.to_owned());
                name(placeholder).with("type", "array")
            } else {
                name(placeholder)
            });
        }
        "Binary" => {
            for key in ["left", "right"] {
                let part = lift(e, field(expression, key)?)?;
                lifted.set(key, part);
            }
        }
        "Index" => {
            let index = lift(e, field(expression, "index")?)?;
            lifted.set("index", index);
        }
        "Unary" => {
            let operand = lift(e, field(expression, "operand")?)?;
            lifted.set("operand", operand);
        }
        "Interpolation" => {
            let parts = expression
                .nodes("parts")
                .into_iter()
                .map(|part| lift(e, part))
                .collect::<Result<Vec<_>>>()?;
            lifted.set("parts", parts);
        }
        _ => {}
    }
    Ok(lifted)
}

/// A command line. A value in REPLY that this command does not read is kept
/// in a variable of its own first.
fn run(e: &mut Emitter, call: &Node) -> Result<()> {
    if let Some(pending) = e.state::<Script>().pending.clone() {
        let mut holds = false;
        walk(call, |current| holds |= current.is_name(&pending));
        if !holds {
            keep(e);
        }
    }
    e.state::<Script>().pending = None;
    let line = command_line(e, call, false)?;
    e.line(&line);
    Ok(())
}

fn keep(e: &mut Emitter) {
    let state = e.state::<Script>();
    state.kept += 1;
    let kept = format!("{REPLY}_{}", state.kept);
    let local = if state.in_function { "local " } else { "" };
    if let Some(pending) = state.pending.take() {
        state.moved.insert(pending, kept.clone());
    }
    let value = if state.pending_array {
        r#"("${REPLY_BYTES[@]}")"#
    } else {
        "$REPLY"
    };
    e.line(&format!("{local}{kept}={value}"));
}

/// A function leaves its value in REPLY; `f x; return` returns the value f
/// left there.
fn return_value(e: &mut Emitter, value: Option<&Node>) -> Result<()> {
    let Some(value) = value else {
        e.line("return");
        return Ok(());
    };
    let lifted = lift(e, value)?;
    let pending = e.state::<Script>().pending.clone();
    if pending.is_some_and(|pending| lifted.is_name(&pending)) {
        if let Some(last) = e.lines.last_mut() {
            last.push_str("; return");
        }
        return Ok(());
    }
    let written = word_of(e, &lifted, true)?;
    e.line(&format!("{REPLY}={written}; return"));
    Ok(())
}

fn indented(e: &mut Emitter, body: &Node) -> Result<()> {
    e.depth += 1;
    e.body(body)?;
    if body.nodes("statements").is_empty() {
        e.line(":");
    }
    e.depth -= 1;
    Ok(())
}

impl EmitterDialect for Bash {
    fn terminator(&self, _: &Emitter) -> &'static str {
        ""
    }

    fn variable(&self, _: &Emitter, identifier: &str) -> String {
        identifier.to_owned()
    }

    /// Plain text in single quotes; text with a line end in $'...'.
    fn quote(&self, _: &Emitter, value: &str) -> String {
        if value.contains(['\n', '\t', '\r']) {
            return ansi_quoted(value);
        }
        if !value.contains(['\'', '\\']) {
            return format!("'{value}'");
        }
        format!("\"{}\"", escape_quoted(value))
    }

    /// Arithmetic: names are bare. A call that cannot run before the
    /// statement (in a loop condition) runs in a subshell that prints REPLY.
    fn expression_in(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if has_lazy_draw(expression, |term| term.is("RandomBelow")) {
            return Err(GrammarError::new(LAZY_DRAW_ERROR));
        }
        match expression.kind.as_str() {
            "RandomBelow" => {
                let call = random_call(e, expression)?;
                self.expression_in(e, &call, parent)
            }
            "Call" => Ok(format!(
                "$({}; echo ${REPLY})",
                command_line(e, expression, true)?
            )),
            "AbsoluteValue" | "TextLength" | "TextUtf8Length" | "TextUtf16Length"
            | "TextCompare" => {
                let Some((_, binding)) = e.runtime_operations.iter().find(|(kind, _)| {
                    expression.is(kind)
                        || (*kind == super::super::runtime_operations::abs_helper(expression)
                            && expression.is("AbsoluteValue"))
                }) else {
                    return e.base_expression_in(expression, parent);
                };
                let call = Node::new("Call")
                    .with("callee", binding.clone())
                    .with("arguments", expression.node_list("arguments"));
                Ok(format!("$({})", command_line(e, &call, false)?))
            }
            "Text" | "Interpolation" => Err(GrammarError::new("Bash arithmetic cannot hold text")),
            "Name" => Ok(resolve(e, expression.str("name").unwrap_or_default())),
            _ => e.base_expression_in(expression, parent),
        }
    }

    /// "Text with $name and $((arithmetic))".
    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        let mut pieces = String::new();
        for (index, part) in parts.iter().enumerate() {
            match part.kind.as_str() {
                "Text" => pieces.push_str(&escape_quoted(part.str("value").unwrap_or_default())),
                "Name" => {
                    let identifier = resolve(e, part.str("name").unwrap_or_default());
                    let joined = parts.get(index + 1).is_some_and(|following| {
                        following.is("Text")
                            && following
                                .str("value")
                                .and_then(|value| value.chars().next())
                                .is_some_and(is_word_character)
                    });
                    if joined {
                        pieces.push_str(&format!("${{{identifier}}}"));
                    } else {
                        pieces.push_str(&format!("${identifier}"));
                    }
                }
                "Interpolation" => {
                    return Err(GrammarError::new("Bash text cannot hold other text"));
                }
                _ => pieces.push_str(&word_of(e, part, true)?),
            }
        }
        Ok(format!("\"{pieces}\""))
    }

    fn statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        {
            let state = e.state::<Script>();
            state.pending = None;
            state.kept = 0;
        }
        match statement.kind.as_str() {
            "Evaluate" if field(statement, "expression")?.is("RandomBelow") => {
                let call = random_call(e, field(statement, "expression")?)?;
                let line = command_line(e, &call, false)?;
                e.line(&line);
                Ok(())
            }
            "Evaluate"
                if matches!(
                    field(statement, "expression")?.kind.as_str(),
                    "Call"
                        | "ReadLine"
                        | "ReadFileBytes"
                        | "WriteFileBytes"
                        | "ProcessArguments"
                        | "ReadFile"
                        | "ReadFileLines"
                        | "TextCharacters"
                        | "WriteFile"
                        | "ThreadStart"
                        | "ThreadJoin"
                        | "TcpListen"
                        | "TcpLocalPort"
                        | "TcpConnect"
                        | "TcpAccept"
                        | "TcpSend"
                        | "TcpReceive"
                        | "TcpClose"
                ) =>
            {
                lift(e, field(statement, "expression")?)?;
                e.state::<Script>().pending = None;
                Ok(())
            }
            "Print" | "Declaration" | "Assignment" => {
                let mut lifted = statement.clone();
                if let Some(value) = statement.node("value") {
                    lifted.set("value", lift(e, value)?);
                }
                e.base_statement(&lifted)
            }
            // The index is one word: a[i+1]=value.
            "IndexAssignment" => {
                let index = lift(e, field(statement, "index")?)?;
                let value = lift(e, field(statement, "value")?)?;
                let index = e.expression(&index)?.replace(' ', "");
                let written = word_of(e, &value, true)?;
                let name = statement.str("name").unwrap_or_default();
                e.line(&format!("{name}[{index}]={written}"));
                Ok(())
            }
            "Return" => return_value(e, statement.node("value")),
            "If" => {
                let mut lifted = statement.clone();
                lifted.set("condition", lift(e, field(statement, "condition")?)?);
                e.if_statement(&lifted)
            }
            _ => e.base_statement(statement),
        }
    }

    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        if e.uses.contains("input-lines") && !value.is("Text") {
            let operation = if statement.flag("newline") == Some(true) {
                "print_line"
            } else {
                "write_text"
            };
            return Ok(format!("{operation} {}", word_of(e, value, false)?));
        }
        let empty = value.is("Text") && value.str("value") == Some("");
        if statement.flag("newline") == Some(true) {
            if matches!(
                value.kind.as_str(),
                "AbsoluteValue"
                    | "TextLength"
                    | "TextUtf8Length"
                    | "TextUtf16Length"
                    | "TextCompare"
            ) {
                return Ok(format!("printf '%s\\n' {}", word_of(e, value, false)?));
            }
            if empty {
                return Ok("echo".to_owned());
            }
            return Ok(format!("echo {}", word_of(e, value, false)?));
        }
        Ok(format!("printf '%s' {}", word_of(e, value, false)?))
    }

    fn print_error(&self, _: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let literal = value
            .str("value")
            .filter(|literal| value.is("Text") && !literal.contains('\0'));
        let literal = literal.ok_or_else(|| {
            GrammarError::new("Bash standard error requires NUL-free literal text")
        })?;
        let format = if statement.flag("newline") == Some(true) {
            "%s\\n"
        } else {
            "%s"
        };
        Ok(format!(
            "builtin printf '{format}' {} >&2",
            ansi_quoted(literal)
        ))
    }

    /// Variables of a function are local to it.
    fn declaration(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let local = if e.state::<Script>().in_function {
            "local "
        } else {
            ""
        };
        let value = statement.node("value").cloned().unwrap_or(number(0.0));
        let written = word_of(e, &value, true)?;
        if !local.is_empty() && written.starts_with("$(") && !written.starts_with("$((") {
            let name = statement.str("name").unwrap_or_default();
            e.line(&format!("local {name}"));
            return Ok(format!("{name}={written}"));
        }
        Ok(format!(
            "{local}{}={written}",
            statement.str("name").unwrap_or_default()
        ))
    }

    fn assignment(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let written = word_of(e, field(statement, "value")?, true)?;
        Ok(format!(
            "{}={written}",
            statement.str("name").unwrap_or_default()
        ))
    }

    fn if_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("if (( {condition} )); then"));
        let mut current = statement;
        indented(e, field(current, "then")?)?;
        while let Some(otherwise) = current.node("otherwise").filter(|inner| inner.is("If")) {
            current = otherwise;
            let condition = e.expression(field(current, "condition")?)?;
            e.line(&format!("elif (( {condition} )); then"));
            indented(e, field(current, "then")?)?;
        }
        if let Some(otherwise) = current.node("otherwise") {
            e.line("else");
            indented(e, otherwise)?;
        }
        e.line("fi");
        Ok(())
    }

    fn while_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("while (( {condition} )); do"));
        indented(e, field(statement, "body")?)?;
        e.line("done");
        Ok(())
    }

    /// The bounds are computed once, before the loop; the body may change
    /// REPLY, so a bound from a call keeps its value in a variable.
    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let variable = statement.str("variable").unwrap_or_default();
        if e.state::<Script>().in_function {
            e.line(&format!("local {variable}"));
        }
        let first = lift(e, field(statement, "start")?)?;
        let bound = lift(e, field(statement, "end")?)?;
        if e.state::<Script>().pending.is_some() {
            keep(e);
        }
        let from = e.expression(&first)?;
        let to = e.expression_in(&bound, 5.0)?;
        e.line(&format!(
            "for (( {variable} = {from}; {variable} < {to}; {variable}++ )); do"
        ));
        indented(e, field(statement, "body")?)?;
        e.line("done");
        Ok(())
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.comments(item, "comments");
        e.line(&format!("{}() {{", item.str("name").unwrap_or_default()));
        let parameters = item.nodes("parameters");
        if !parameters.is_empty() {
            let locals = parameters
                .iter()
                .enumerate()
                .map(|(index, parameter)| {
                    let identifier = parameter.str("name").unwrap_or_default();
                    let position = index + 1;
                    if parameter.str("type") == Some("array") {
                        format!("{identifier}=(${position})")
                    } else {
                        format!("{identifier}=${position}")
                    }
                })
                .collect::<Vec<_>>();
            let line = format!("{}local {}", e.unit, locals.join(" "));
            e.line(&line);
        }
        e.state::<Script>().in_function = true;
        indented(e, field(item, "body")?)?;
        e.state::<Script>().in_function = false;
        e.line("}");
        Ok(())
    }

    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let program = crate::meta::rewrite(program.clone(), |mut item| {
            if item.is("CollectionCall") {
                item.kind = "Call".into();
            }
            item
        });
        Ok(format!(
            "#!/usr/bin/env bash\n{}",
            e.base_program(&program)?
        ))
    }
}

fn ansi_quoted(value: &str) -> String {
    let escaped = value
        .replace('\\', "\\\\")
        .replace('\'', "\\'")
        .replace('\n', "\\n")
        .replace('\t', "\\t")
        .replace('\r', "\\r");
    format!("$'{escaped}'")
}

/// Text inside double quotes, where $, ", \ and ` need a backslash.
fn escape_quoted(value: &str) -> String {
    let mut escaped = String::new();
    for character in value.chars() {
        if QUOTED_ESCAPES.contains(character) {
            escaped.push('\\');
        }
        escaped.push(character);
    }
    escaped
}
