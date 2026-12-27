//! Meta program -> controlled natural language text.
//!
//! Every sentence is the first template the language lists for the
//! statement, with its slots filled. Expressions are written at a precedence
//! level and get parentheses only where the reader would otherwise group
//! them differently. The JavaScript twin is js/src/natural/writer.js.

use std::collections::HashMap;

use super::agreement::{agree, slot_case};
use super::catalog::{Language, natural_language};
use super::levels::{
    Associativity, LEVELS, binary_template, level_index, level_of_template, unary_template,
};
use super::tokens::{Kind, LITERAL_NAME_PREFIX, Token};
use crate::meta::for_each::lower_for_each;
use crate::meta::question_keys::{QUESTION_ASPECTS, answer_key, question_key};
use crate::meta::{Node, layout, number, subtract};

const INDENT_UNIT: &str = "  ";

type Slots<'a> = HashMap<&'a str, Vec<Token>>;

/// Neutral name ("move-disks") -> the language's spelling of it.
pub fn write_name(neutral: &str, language: &Language) -> String {
    let words: Vec<String> = neutral
        .split('-')
        .map(|word| {
            let localized = language.lexicon.get(word).map_or(word, String::as_str);
            let folded = localized.to_lowercase();
            let resolved = language.reverse_lexicon.get(&folded).unwrap_or(&folded);
            if resolved != word || folded.starts_with(LITERAL_NAME_PREFIX) {
                format!("{LITERAL_NAME_PREFIX}{word}")
            } else {
                localized.to_owned()
            }
        })
        .collect();
    let spelled = words.join(&language.name_joiner);
    if spelled.ends_with('_') || language.reserved.contains(&spelled.to_lowercase()) {
        format!("{spelled}_")
    } else {
        spelled
    }
}

fn label(value: Option<&str>) -> Vec<Token> {
    vec![Token::new(Kind::Text, value.unwrap_or_default())]
}

fn word(value: impl Into<String>) -> Token {
    Token::word(value)
}

fn separator(language: &Language) -> Token {
    Token::new(Kind::Separator, language.list_separator.clone())
}

/// Fill the first template of `key` with token lists.
fn fill(language: &Language, key: &str, slots: &Slots) -> Result<Vec<Token>, String> {
    let template = language
        .variants(key)
        .first()
        .ok_or_else(|| format!("{} has no \"{key}\" template", language.id))?;
    let mut tokens = Vec::new();
    for token in template {
        if token.kind != Kind::Slot {
            tokens.push(token.clone());
            continue;
        }
        let value = slots.get(token.value.as_str()).ok_or_else(|| {
            format!(
                "Template \"{key}\" of {} uses {{{}}}",
                language.id, token.value
            )
        })?;
        tokens.extend(agree(
            value,
            language,
            slot_case(language, template, &token.value),
        ));
    }
    Ok(tokens)
}

fn list(language: &Language, items: Vec<Vec<Token>>) -> Vec<Token> {
    let joined = |items: &[Vec<Token>]| {
        let mut tokens = Vec::new();
        for (index, item) in items.iter().enumerate() {
            if index > 0 {
                tokens.push(separator(language));
            }
            tokens.extend(item.iter().cloned());
        }
        tokens
    };
    match (&language.list_and, items.split_last()) {
        (Some(and), Some((last, head))) if items.len() >= 2 => {
            let mut tokens = joined(head);
            tokens.extend(and.split(' ').map(word));
            tokens.extend(last.iter().cloned());
            tokens
        }
        _ => joined(&items),
    }
}

fn parenthesize(tokens: Vec<Token>) -> Vec<Token> {
    let mut result = vec![Token::new(Kind::Open, "(")];
    result.extend(tokens);
    result.push(Token::new(Kind::Close, ")"));
    result
}

fn operator(expression: &Node) -> &str {
    expression.str("operator").unwrap_or_default()
}

// When an operand is already real, the localized division wording is
// unambiguous. Two integers need a separate true division production.
fn binary_key(expression: &Node) -> Option<&'static str> {
    let op = operator(expression);
    if op == "realDivide"
        && ["left", "right"]
            .iter()
            .any(|key| child(expression, key).is_ok_and(|side| side.str("type") == Some("real")))
    {
        return Some("divide");
    }
    binary_template(op)
}

fn level_of(expression: &Node) -> usize {
    let template = match expression.kind.as_str() {
        "Interpolation" => return level_index("join"),
        "Binary" => binary_template(operator(expression)),
        "Unary" => unary_template(operator(expression)),
        _ => None,
    };
    template
        .and_then(level_of_template)
        .unwrap_or_else(|| level_index("primary"))
}

fn child<'a>(node: &'a Node, key: &str) -> Result<&'a Node, String> {
    node.node(key)
        .ok_or_else(|| format!("A {} without {key}", node.kind))
}

fn binary_slots<'a>(
    expression: &Node,
    language: &Language,
    level: usize,
) -> Result<Slots<'a>, String> {
    let right_level = if LEVELS[level].associativity == Associativity::Right {
        level
    } else {
        level + 1
    };
    let left_level = if LEVELS[level].associativity == Associativity::Left {
        level
    } else {
        level + 1
    };
    Ok(Slots::from([
        (
            "left",
            write_expression(child(expression, "left")?, language, left_level)?,
        ),
        (
            "right",
            write_expression(child(expression, "right")?, language, right_level)?,
        ),
    ]))
}

/// Tokens of an expression written where only a primary fits (an index, an
/// array or the length and fill of a new array).
fn operand(expression: &Node, key: &str, language: &Language) -> Result<Vec<Token>, String> {
    // With the array before the index, a[b[c]] otherwise reads as a[b][c].
    let value = child(expression, key)?;
    let tokens = write_expression(value, language, level_index("primary"))?;
    Ok(if value.kind == "Index" {
        parenthesize(tokens)
    } else {
        tokens
    })
}

fn query_slots(expression: &Node, language: &Language) -> Result<Slots<'static>, String> {
    Ok(Slots::from([
        (
            "variable",
            vec![word(write_name(
                expression.str("variable").unwrap_or_default(),
                language,
            ))],
        ),
        ("source", operand(expression, "source", language)?),
        ("condition", operand(expression, "condition", language)?),
        ("projection", operand(expression, "projection", language)?),
    ]))
}

/// Expressions separated by the list separator, as call arguments are.
fn separated(expressions: Vec<&Node>, language: &Language) -> Result<Vec<Token>, String> {
    let mut tokens = Vec::new();
    for (index, expression) in expressions.into_iter().enumerate() {
        if index > 0 {
            tokens.push(separator(language));
        }
        let written = write_expression(expression, language, 0)?;
        let mut depth = 0;
        let has_own_separator = written.iter().any(|token| match token.kind {
            Kind::Open => {
                depth += 1;
                false
            }
            Kind::Close => {
                depth -= 1;
                false
            }
            Kind::Separator => depth == 0,
            _ => false,
        });
        tokens.extend(if has_own_separator {
            parenthesize(written)
        } else {
            written
        });
    }
    Ok(tokens)
}

fn matches_reflection_frame(tokens: &[Token], language: &Language) -> bool {
    let matches = |(literal, token): (&Token, &Token)| {
        literal.kind == token.kind
            && if literal.kind == Kind::Word {
                literal.folded == token.folded
            } else {
                literal.value == token.value
            }
    };
    QUESTION_ASPECTS.iter().any(|aspect| {
        language.variants(&answer_key(aspect)).iter().any(|phrase| {
            let subject = phrase
                .iter()
                .position(|token| token.kind == Kind::Slot && token.value == "subject");
            let Some(subject) = subject.filter(|_| tokens.len() >= phrase.len()) else {
                return false;
            };
            let suffix = &phrase[subject + 1..];
            phrase[..subject].iter().zip(tokens).all(matches)
                && suffix
                    .iter()
                    .zip(&tokens[tokens.len() - suffix.len()..])
                    .all(matches)
        })
    })
}

fn write_call(expression: &Node, language: &Language) -> Result<Vec<Token>, String> {
    let callee = write_name(expression.str("callee").unwrap_or_default(), language);
    let arguments = expression.nodes("arguments");
    let key = if arguments.is_empty() {
        "call-without-arguments"
    } else {
        "call"
    };
    let mut slots = Slots::from([
        ("callee", vec![word(&callee)]),
        ("arguments", separated(arguments, language)?),
    ]);
    let tokens = fill(language, key, &slots)?;
    // A contextual reflection phrase takes priority over a bare callee spelling.
    if !callee.ends_with('_') && matches_reflection_frame(&tokens, language) {
        slots.insert("callee", vec![word(format!("{callee}_"))]);
        return fill(language, key, &slots);
    }
    Ok(tokens)
}

fn primary(expression: &Node, language: &Language) -> Result<Vec<Token>, String> {
    if let Some((key, values)) = super::collection_templates::phrase(expression)? {
        let slots = values
            .into_iter()
            .map(|(key, value)| Ok((key, parenthesize(write_expression(&value, language, 0)?))))
            .collect::<Result<Slots, String>>()?;
        return fill(language, key, &slots);
    }
    match expression.kind.as_str() {
        "Number" => {
            // A whole real is spelled 9.0, so it reads back as a real.
            let real = expression.str("type") == Some("real");
            Ok(vec![match expression.str("value") {
                Some(digits) if real => Token::new(Kind::Number, format!("{digits}.0")),
                Some(digits) => Token::new(Kind::Number, digits),
                None if real => Token::real(expression.number("value").unwrap_or_default()),
                None => Token::number(expression.number("value").unwrap_or_default()),
            }])
        }
        "Text" => Ok(vec![Token::new(
            Kind::Text,
            expression.str("value").unwrap_or_default(),
        )]),
        "Boolean" => Ok(vec![reference(
            if expression.flag("value").unwrap_or(false) {
                language.true_word.clone()
            } else {
                language.false_word.clone()
            },
        )]),
        "Name" => Ok(vec![reference(write_name(
            expression.str("name").unwrap_or_default(),
            language,
        ))]),
        "Query" => fill(
            language,
            crate::meta::queries::key(expression.flag("eager").unwrap_or(true), false),
            &query_slots(expression, language)?,
        ),
        "Question" => fill(
            language,
            &answer_key(expression.str("aspect").unwrap_or_default()),
            &Slots::from([(
                "subject",
                write_expression(
                    child(expression, "subject")?,
                    language,
                    level_index("primary"),
                )?,
            )]),
        ),
        "FunctionReference" => fill(
            language,
            "function-reference",
            &Slots::from([(
                "name",
                vec![word(write_name(
                    expression.str("name").unwrap_or_default(),
                    language,
                ))],
            )]),
        ),
        "ObjectSelf" => fill(language, "object-self", &Slots::new()),
        "ObjectFieldRead" | "MethodCall" | "ObjectConstruction" => {
            let mut slots = Slots::from([(
                "property",
                label(
                    expression
                        .str("className")
                        .or_else(|| expression.str("property")),
                ),
            )]);
            if let Some(object) = expression.node("object") {
                slots.insert("object", write_expression(object, language, 0)?);
            }
            let args = expression.nodes("arguments");
            let key = match (expression.kind.as_str(), args.is_empty()) {
                ("ObjectFieldRead", _) => "object-get",
                ("ObjectConstruction", true) => "object-new-without-arguments",
                ("ObjectConstruction", false) => "object-new",
                (_, true) => "object-call-without-arguments",
                (_, false) => "object-call",
            };
            if !args.is_empty() {
                slots.insert("arguments", separated(args, language)?);
            }
            fill(language, key, &slots)
        }
        "Invoke" => {
            let target = write_expression(child(expression, "target")?, language, 0)?;
            let arguments = expression.nodes("arguments");
            let key = if arguments.is_empty() {
                "invoke-without-arguments"
            } else {
                "invoke"
            };
            fill(
                language,
                key,
                &Slots::from([
                    ("target", target),
                    ("arguments", separated(arguments, language)?),
                ]),
            )
        }
        "Lambda" => {
            let body = write_expression(child(expression, "body")?, language, 0)?;
            let parameters = expression.texts("parameters");
            let key = if parameters.is_empty() {
                "lambda-without-parameters"
            } else {
                "lambda"
            };
            let names = parameters
                .iter()
                .map(|name| vec![word(write_name(name, language))])
                .collect();
            fill(
                language,
                key,
                &Slots::from([("parameters", list(language, names)), ("body", body)]),
            )
        }
        "Call" => write_call(expression, language),
        "AbsoluteValue" => write_call(
            &Node::new("Call")
                .with("callee", "absolute-value")
                .with("arguments", expression.node_list("arguments")),
            language,
        ),
        kind if let Some(operation) = crate::meta::runtime_operations::operation(kind) => {
            write_call(
                &expression.clone().with("callee", operation.natural),
                language,
            )
        }
        // An empty array is a new array of no zeros: no template lists nothing.
        "ArrayLiteral" => {
            let elements = expression.nodes("elements");
            if elements.is_empty() {
                let zero = || vec![Token::number(0.0)];
                return fill(
                    language,
                    "new-array",
                    &Slots::from([("length", zero()), ("fill", zero())]),
                );
            }
            let elements = separated(elements, language)?;
            fill(language, "array", &Slots::from([("elements", elements)]))
        }
        "NewArray" => fill(
            language,
            "new-array",
            &Slots::from([
                ("length", operand(expression, "length", language)?),
                ("fill", operand(expression, "fill", language)?),
            ]),
        ),
        "Index" => fill(
            language,
            "element",
            &Slots::from([
                ("index", operand(expression, "index", language)?),
                ("array", operand(expression, "array", language)?),
            ]),
        ),
        "Length" => fill(
            language,
            "length",
            &Slots::from([("array", operand(expression, "array", language)?)]),
        ),
        kind => Err(format!("Cannot write a {kind} expression in words")),
    }
}

fn reference(value: impl Into<String>) -> Token {
    let mut token = word(value);
    token.reference = true;
    token
}

/// Tokens of an expression that must bind at least as tightly as `minimum`.
pub fn write_expression(
    expression: &Node,
    language: &Language,
    minimum: usize,
) -> Result<Vec<Token>, String> {
    let level = level_of(expression);
    let tokens = match expression.kind.as_str() {
        "Interpolation" if expression.nodes("parts").len() == 1 => {
            let value = write_expression(expression.nodes("parts")[0], language, 0)?;
            fill(language, "format-text", &Slots::from([("value", value)]))?
        }
        "Interpolation" => {
            let mut parts = expression
                .nodes("parts")
                .into_iter()
                .map(|part| write_expression(part, language, level + 1));
            let mut tokens = parts
                .next()
                .ok_or_else(|| "An empty interpolation".to_owned())??;
            for right in parts {
                tokens = fill(
                    language,
                    "join",
                    &Slots::from([("left", tokens), ("right", right?)]),
                )?;
            }
            tokens
        }
        "Binary" => {
            let key = binary_key(expression)
                .ok_or_else(|| format!("No words for the operator {}", operator(expression)))?;
            fill(language, key, &binary_slots(expression, language, level)?)?
        }
        "Unary" => {
            let key = unary_template(operator(expression))
                .ok_or_else(|| format!("No words for the operator {}", operator(expression)))?;
            let operand = write_expression(child(expression, "operand")?, language, level)?;
            fill(language, key, &Slots::from([("operand", operand)]))?
        }
        _ => primary(expression, language)?,
    };
    Ok(if level < minimum {
        parenthesize(tokens)
    } else {
        tokens
    })
}

/// Tokens -> text. Spaces go between tokens, except next to parentheses and
/// before separators.
pub fn render_tokens(tokens: &[Token], language: &Language) -> String {
    let (opening, closing) = (&language.quotes.0, &language.quotes.1);
    let mut output = String::new();
    let mut previous: Option<&Token> = None;
    for token in tokens {
        let text = if token.kind == Kind::Text {
            let doubled = format!("{closing}{closing}");
            let escaped = if closing.is_empty() {
                token.value.clone()
            } else {
                token.value.replace(closing.as_str(), &doubled)
            };
            format!("{opening}{escaped}{closing}")
        } else {
            token.value.clone()
        };
        let glued = previous.is_none_or(|previous| previous.kind == Kind::Open)
            || matches!(token.kind, Kind::Close | Kind::Separator);
        if !glued {
            output.push(' ');
        }
        output.push_str(&text);
        previous = Some(token);
    }
    output
}

fn capitalize(sentence: &str) -> String {
    let mut characters = sentence.chars();
    match characters.next() {
        Some(first) => first.to_uppercase().chain(characters).collect(),
        None => String::new(),
    }
}

struct Writer<'a> {
    language: &'a Language,
    lines: crate::emission_map::SourceLines,
}

impl Writer<'_> {
    fn sentence(
        &mut self,
        depth: usize,
        key: &str,
        slots: &Slots,
        opens_block: bool,
    ) -> Result<(), String> {
        let language = self.language;
        let text = render_tokens(&fill(language, key, slots)?, language);
        let end = if opens_block {
            language.block_end.as_str()
        } else if key.starts_with("question-") {
            "?"
        } else {
            language.sentence_end.as_str()
        };
        self.lines.push(format!(
            "{}{}{end}",
            INDENT_UNIT.repeat(depth),
            capitalize(&text)
        ));
        Ok(())
    }

    /// A comment of several lines becomes one note per line.
    fn note(&mut self, depth: usize, text: &str) {
        for part in text.split('\n') {
            let line = self.language.note.replacen("{text}", part.trim(), 1);
            self.lines
                .push(format!("{}{line}", INDENT_UNIT.repeat(depth)));
        }
    }

    fn expression(&self, value: Option<&Node>) -> Result<Vec<Token>, String> {
        let value = value.ok_or_else(|| "A statement without its expression".to_owned())?;
        write_expression(value, self.language, 0)
    }

    fn name(&self, value: Option<&str>) -> Vec<Token> {
        vec![word(write_name(value.unwrap_or_default(), self.language))]
    }

    fn block(&mut self, block: Option<&Node>, depth: usize) -> Result<(), String> {
        let statements = block
            .map(|block| block.nodes("statements"))
            .unwrap_or_default();
        if statements.is_empty() {
            self.sentence(depth, "nothing", &Slots::new(), false)?;
        }
        for statement in &layout(statements.into_iter().cloned().collect()) {
            self.statement(statement, depth)?;
        }
        Ok(())
    }

    fn conditional(&mut self, statement: &Node, depth: usize, key: &str) -> Result<(), String> {
        let _origin = crate::emission_map::active(statement);
        let condition = self.expression(statement.node("condition"))?;
        self.sentence(depth, key, &Slots::from([("condition", condition)]), true)?;
        self.block(statement.node("then"), depth + 1)?;
        match statement.node("otherwise") {
            Some(otherwise) if otherwise.is("If") => self.conditional(otherwise, depth, "else-if"),
            Some(otherwise) => {
                self.sentence(depth, "else", &Slots::new(), true)?;
                self.block(Some(otherwise), depth + 1)
            }
            None => Ok(()),
        }
    }

    fn statement(&mut self, statement: &Node, depth: usize) -> Result<(), String> {
        let _origin = crate::emission_map::active(statement);
        match statement.kind.as_str() {
            "ObjectFieldWrite" => {
                let slots = Slots::from([
                    ("object", self.expression(statement.node("object"))?),
                    ("property", label(statement.str("property"))),
                    ("value", self.expression(statement.node("value"))?),
                ]);
                self.sentence(depth, "object-set", &slots, false)
            }
            "Comment" => {
                self.note(depth, statement.str("text").unwrap_or_default());
                Ok(())
            }
            // Concrete syntax: empty lines between sentences stay.
            "Blank" => {
                if self.lines.last().is_none_or(|line| !line.is_empty()) {
                    let lines = statement.number("lines").unwrap_or(1.0) as usize;
                    self.lines.extend(std::iter::repeat_n(String::new(), lines));
                }
                Ok(())
            }
            "Declaration" | "Assignment" => {
                let key = if statement.is("Declaration") {
                    "declare"
                } else {
                    match statement.str("operator") {
                        Some(operator) if !operator.is_empty() && operator != "=" => {
                            return Err(format!("Unexpanded compound assignment {operator}"));
                        }
                        _ => "assign",
                    }
                };
                let slots = Slots::from([
                    ("name", self.name(statement.str("name"))),
                    ("value", self.expression(statement.node("value"))?),
                ]);
                self.sentence(depth, key, &slots, false)
            }
            "IndexAssignment" => {
                let index = child(statement, "index")?;
                // The array is read, so its name agrees like any other operand.
                let array = write_name(statement.str("name").unwrap_or_default(), self.language);
                let slots = Slots::from([
                    ("name", vec![reference(array)]),
                    (
                        "index",
                        write_expression(index, self.language, level_index("primary"))?,
                    ),
                    ("value", self.expression(statement.node("value"))?),
                ]);
                self.sentence(depth, "set-element", &slots, false)
            }
            "ArrayAppend" => {
                let array = write_expression(
                    child(statement, "array")?,
                    self.language,
                    level_index("primary"),
                )?;
                let value = self.expression(statement.node("value"))?;
                self.sentence(
                    depth,
                    "array-append",
                    &Slots::from([("array", array), ("value", value)]),
                    false,
                )
            }
            "Print" | "PrintError" => {
                let key = match (
                    statement.is("PrintError"),
                    statement.flag("newline").unwrap_or(false),
                ) {
                    (true, true) => "print-error-line",
                    (true, false) => "print-error",
                    (false, true) => "print-line",
                    (false, false) => "print",
                };
                let value = self.expression(statement.node("value"))?;
                self.sentence(depth, key, &Slots::from([("value", value)]), false)
            }
            "Return" => match statement.node("value") {
                Some(value) => {
                    let value = self.expression(Some(value))?;
                    self.sentence(
                        depth,
                        "return-value",
                        &Slots::from([("value", value)]),
                        false,
                    )
                }
                None => self.sentence(depth, "return", &Slots::new(), false),
            },
            "Evaluate" => {
                if let Some(expression) = statement.node("expression").filter(|e| e.is("Query")) {
                    let key =
                        crate::meta::queries::key(expression.flag("eager").unwrap_or(true), true);
                    return self.sentence(
                        depth,
                        key,
                        &query_slots(expression, self.language)?,
                        false,
                    );
                }
                if let Some(expression) = statement
                    .node("expression")
                    .filter(|expression| expression.is("Question"))
                {
                    let subject = self.expression(expression.node("subject"))?;
                    return self.sentence(
                        depth,
                        &question_key(expression.str("aspect").unwrap_or_default()),
                        &Slots::from([("subject", subject)]),
                        false,
                    );
                }
                let expression = self.expression(statement.node("expression"))?;
                self.sentence(
                    depth,
                    "evaluate",
                    &Slots::from([("expression", expression)]),
                    false,
                )
            }
            "LoopControl" => self.sentence(
                depth,
                &format!("{}-loop", statement.str("action").unwrap_or_default()),
                &Slots::new(),
                false,
            ),
            "If" => self.conditional(statement, depth, "if"),
            "While" => {
                let condition = self.expression(statement.node("condition"))?;
                self.sentence(
                    depth,
                    "while",
                    &Slots::from([("condition", condition)]),
                    true,
                )?;
                self.block(statement.node("body"), depth + 1)
            }
            "CountingLoop" => {
                let end = child(statement, "end")?;
                let mut slots = Slots::from([
                    ("variable", self.name(statement.str("variable"))),
                    ("start", self.expression(statement.node("start"))?),
                ]);
                let key = if let Some(step) = statement.node("step") {
                    slots.insert("end", self.expression(Some(end))?);
                    slots.insert("step", self.expression(Some(step))?);
                    "for-stepped"
                } else {
                    let last = subtract(end.clone(), number(1.0));
                    slots.insert("last", self.expression(Some(&last))?);
                    "for"
                };
                self.sentence(depth, key, &slots, true)?;
                self.block(statement.node("body"), depth + 1)
            }
            "ForEach" => {
                let array = child(statement, "array")?;
                let slots = Slots::from([
                    ("variable", self.name(statement.str("variable"))),
                    (
                        "array",
                        write_expression(array, self.language, level_index("primary"))?,
                    ),
                ]);
                self.sentence(depth, "for-each", &slots, true)?;
                self.block(statement.node("body"), depth + 1)
            }
            "Block" => self.block(Some(statement), depth),
            kind => Err(format!("Cannot write a {kind} statement in words")),
        }
    }

    fn class(&mut self, item: &Node) -> Result<(), String> {
        let _origin = crate::emission_map::active(item);
        self.notes(item, "comments");
        let names = item.texts("parameters");
        let heading = if !names.is_empty() {
            "object-class-with-constructor"
        } else if item.flag("hasConstructor") == Some(true) {
            "object-class-with-empty-constructor"
        } else {
            "object-class"
        };
        let args = list(
            self.language,
            names.iter().map(|name| self.name(Some(name))).collect(),
        );
        self.sentence(
            0,
            heading,
            &Slots::from([("property", label(item.str("name"))), ("parameters", args)]),
            true,
        )?;
        let fields = item.nodes("fields");
        let methods = item.nodes("methods");
        let empty = fields.is_empty() && methods.is_empty();
        if !fields.is_empty() {
            crate::emission_map::for_each_comment(item, "constructorComments", |text| {
                self.note(1, text)
            });
        }
        for field in fields {
            let slots = Slots::from([
                ("property", label(field.str("name"))),
                ("name", self.name(field.str("parameter"))),
            ]);
            self.sentence(1, "object-field", &slots, false)?;
        }
        for method in methods {
            crate::emission_map::for_each_comment(method, "comments", |text| self.note(1, text));
            let args = method.nodes("parameters");
            let key = if args.is_empty() {
                "object-method-without-parameters"
            } else {
                "object-method"
            };
            let parameters = list(
                self.language,
                args.into_iter()
                    .map(|arg| self.name(arg.str("name")))
                    .collect(),
            );
            self.sentence(
                1,
                key,
                &Slots::from([
                    ("property", label(method.str("name"))),
                    ("parameters", parameters),
                ]),
                true,
            )?;
            self.block(method.node("body"), 2)?;
        }
        if item.nodes("fields").is_empty() {
            crate::emission_map::for_each_comment(item, "constructorComments", |text| {
                self.note(1, text)
            });
        }
        if empty {
            self.sentence(1, "nothing", &Slots::new(), false)?;
        }
        Ok(())
    }

    fn function(&mut self, item: &Node) -> Result<(), String> {
        let _origin = crate::emission_map::active(item);
        self.notes(item, "comments");
        let name = self.name(item.str("name"));
        let parameters = item.nodes("parameters");
        if parameters.is_empty() {
            self.sentence(
                0,
                "function-without-parameters",
                &Slots::from([("name", name)]),
                true,
            )?;
        } else {
            let items = parameters
                .into_iter()
                .map(|parameter| self.name(parameter.str("name")))
                .collect();
            let parameters = list(self.language, items);
            self.sentence(
                0,
                "function",
                &Slots::from([("name", name), ("parameters", parameters)]),
                true,
            )?;
        }
        if let Some(documentation) = item.node("documentation") {
            let value = self.expression(Some(documentation))?;
            self.sentence(1, "documentation", &Slots::from([("value", value)]), false)?;
        }
        self.block(item.node("body"), 1)
    }

    fn notes(&mut self, owner: &Node, key: &str) {
        crate::emission_map::for_each_comment(owner, key, |text| self.note(0, text));
    }

    fn program(mut self, program: &Node) -> Result<String, String> {
        self.notes(program, "comments");
        for item in program
            .nodes("definitions")
            .into_iter()
            .filter(|item| item.is("ClassDefinition"))
        {
            if !self.lines.is_empty() {
                self.lines.push(String::new());
            }
            self.class(item)?;
        }
        for item in program.nodes("functions") {
            if !self.lines.is_empty() {
                self.lines.push(String::new());
            }
            self.function(item)?;
        }
        let main = program
            .node("main")
            .map(|main| main.nodes("statements"))
            .unwrap_or_default();
        let main_comments = program.texts("mainComments");
        if !main.is_empty() || !main_comments.is_empty() {
            if !self.lines.is_empty() {
                self.lines.push(String::new());
            }
            self.notes(program, "mainComments");
            for statement in &layout(main.into_iter().cloned().collect()) {
                self.statement(statement, 0)?;
            }
        }
        Ok(self.lines.render(&self.language.id))
    }
}

/// A meta program written in a controlled natural language.
pub fn write_natural(program: &Node, id: &str) -> Result<String, String> {
    write_natural_with(program, natural_language(id)?)
}

/// Write with a compiled profile, including an independently defined one.
pub fn write_natural_with(program: &Node, language: &Language) -> Result<String, String> {
    let sentence = language.explicit_for_each;
    Writer {
        language,
        lines: Default::default(),
    }
    .program(&lower_for_each(program.clone(), &|_| sentence))
}
