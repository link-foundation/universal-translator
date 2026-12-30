use std::collections::{HashMap, HashSet};

use super::languages::{Syntax, language_syntax};
use super::lexer::{Token, TokenType, tokenize};
use super::names::neutral_name;
use crate::meta::{Node, Settings};
use crate::source_origins::inherit;

pub(super) fn literal_type(value: &Node) -> Option<&'static str> {
    match value.kind.as_str() {
        "Text" if value.str("value").is_some() => Some("text"),
        "Boolean" if value.flag("value").is_some() => Some("boolean"),
        "Number" if value.str("type") == Some("real") => value
            .number("value")
            .filter(|value| value.is_finite())
            .map(|_| "real"),
        "Number" if value.str("type") != Some("real") => value
            .number("value")
            .filter(|value| {
                value.fract() == 0.0
                    && (f64::from(i32::MIN)..=f64::from(i32::MAX)).contains(value)
                    && !(*value == 0.0 && value.is_sign_negative())
            })
            .map(|_| "integer"),
        _ => None,
    }
}

fn supported_text(token: &Token) -> bool {
    if token.kind != TokenType::Text {
        return true;
    }
    let mut characters = token.value.chars();
    while let Some(character) = characters.next() {
        if character == '\\' {
            match characters.next() {
                Some('x') => return false,
                Some('u') if characters.next() != Some('{') => return false,
                _ => {}
            }
        }
    }
    true
}

fn preserves_source(statement: &Node, syntax: &Syntax, may_format: bool) -> bool {
    if matches!(statement.kind.as_str(), "Comment" | "Blank") {
        return true;
    }
    let Some(source) = statement.origin.as_ref().and_then(|origin| {
        let start = origin.spans.first()?.0;
        let end = origin.spans.last()?.1;
        origin.source.get(start..end)
    }) else {
        return false;
    };
    let Ok(tokens) = tokenize(source, syntax) else {
        return false;
    };
    if !tokens.iter().all(supported_text) {
        return false;
    }
    let rust = syntax.id == "rust";
    if rust
        && !tokens.iter().enumerate().all(|(index, token)| {
            token.kind != TokenType::Name
                || token.value != "as"
                || (index
                    .checked_sub(1)
                    .and_then(|index| tokens.get(index))
                    .is_some_and(|previous| previous.kind == TokenType::Number)
                    && tokens
                        .get(index + 1)
                        .is_some_and(|next| next.value == "i64"))
        })
    {
        return false;
    }
    if !statement.is("Print") || statement.flag("fromLibrary") == Some(true) {
        return true;
    }
    if syntax.id == "csharp" {
        let [system, dot, console, second, method, open, rest @ ..] = tokens.as_slice() else {
            return false;
        };
        return system.value == "System"
            && dot.value == "."
            && console.value == "Console"
            && second.value == "."
            && matches!(method.value.as_str(), "Write" | "WriteLine")
            && open.value == "("
            && !has_multiple_arguments(rest);
    }
    if super::records::dynamic_records(syntax.id) {
        let expected = if syntax.id == "dart" {
            "print"
        } else {
            "println"
        };
        return matches!(tokens.as_slice(), [name, open, rest @ ..] if name.value == expected && open.value == "(" && !has_multiple_arguments(rest));
    }
    if syntax.id == "python" {
        return tokens.first().is_some_and(|token| token.value == "print");
    }
    let [name, second, third, fourth, ..] = tokens.as_slice() else {
        return false;
    };
    if !rust {
        return name.value == "console"
            && second.value == "."
            && third.value == "log"
            && fourth.value == "("
            && (!may_format || !has_multiple_arguments(&tokens[4..]));
    }
    matches!(name.value.as_str(), "print!" | "println!")
        && second.value == "("
        && third.kind == TokenType::Text
        && standard_format(&third.value)
}

fn has_multiple_arguments(tokens: &[Token]) -> bool {
    let mut depth = 0;
    for token in tokens
        .iter()
        .filter(|token| token.kind == TokenType::Symbol)
    {
        match token.value.as_str() {
            "," if depth == 0 => return true,
            "(" | "[" | "{" => depth += 1,
            ")" | "]" | "}" => depth -= 1,
            _ => {}
        }
    }
    false
}

fn standard_format(written: &str) -> bool {
    let mut characters = written.chars();
    while let Some(current) = characters.next() {
        match current {
            '{' if !matches!(characters.next(), Some('{' | '}')) => return false,
            '}' if characters.next() != Some('}') => return false,
            _ => {}
        }
    }
    true
}

// Track scalar fields and their assignments within the same linear scope.
struct RecordScope<'a> {
    constructors: HashMap<String, &'a Node>,
    names: HashSet<String>,
    types: HashSet<String>,
    records: HashMap<String, HashMap<String, &'static str>>,
    scalars: HashMap<String, String>,
    observed: HashMap<String, HashMap<String, &'static str>>,
    rust: bool,
    csharp: bool,
    python: bool,
}

impl<'a> RecordScope<'a> {
    fn new(definitions: Vec<&'a Node>, language: &str) -> Self {
        let rust = language == "rust";
        let python = language == "python";
        let mut types = HashSet::new();
        let mut constructors = HashMap::new();
        for definition in definitions {
            let name = definition.str("name").unwrap_or_default();
            let constructor = if python {
                name.to_owned()
            } else if rust {
                format!("{name}::new")
            } else {
                format!("new {name}")
            };
            constructors.insert(constructor, definition);
            types.insert(name.to_owned());
        }
        Self {
            constructors,
            names: HashSet::from(["console".to_owned()]),
            types,
            records: HashMap::new(),
            scalars: HashMap::new(),
            observed: HashMap::new(),
            rust,
            python,
            csharp: language == "csharp",
        }
    }

    fn scalar(&self, value: &Node) -> Option<Node> {
        if literal_type(value).is_some() {
            return Some(value.clone());
        }
        if value.is("Interpolation") {
            let parts = value
                .nodes("parts")
                .into_iter()
                .map(|part| self.scalar(part))
                .collect::<Option<Vec<_>>>()?;
            return Some(value.clone().with("parts", parts));
        }
        if value.is("Binary")
            && matches!(value.str("operator"), Some("add" | "subtract" | "multiply"))
        {
            let left = self.scalar(value.node("left")?)?;
            let right = self.scalar(value.node("right")?)?;
            let kind = self.scalar_type(&left)?;
            if matches!(kind, "integer" | "real") && self.scalar_type(&right)? == kind {
                return Some(
                    value
                        .clone()
                        .with("type", kind)
                        .with("left", left)
                        .with("right", right),
                );
            }
            return None;
        }
        let name = value.str("name").filter(|_| value.is("Name"))?;
        if self.scalars.contains_key(name) {
            return Some(value.clone());
        }
        let (receiver, property) = name.split_once('.')?;
        let kind = *self.records.get(receiver)?.get(property)?;
        let object = inherit(Node::new("Name").with("name", receiver), value);
        Some(inherit(
            Node::new("RecordFieldRead")
                .with("object", object)
                .with("property", property)
                .with("type", kind),
            value,
        ))
    }

    fn construct(&mut self, name: &str, value: &Node) -> Option<Node> {
        let definition = *self.constructors.get(value.str("callee")?)?;
        if !self.rust {
            let definition_end = definition.origin.as_ref()?.spans.last()?.1;
            let call_start = value.origin.as_ref()?.spans.first()?.0;
            if definition_end > call_start {
                return None;
            }
        }
        let parameters = definition.texts("parameters");
        let arguments = value.node_list("arguments");
        if parameters.len() != arguments.len() {
            return None;
        }
        let types: HashMap<_, _> = parameters
            .iter()
            .map(String::as_str)
            .zip(arguments.iter().map(literal_type))
            .collect();
        if types.values().any(Option::is_none) {
            return None;
        }
        let fields = definition
            .nodes("fields")
            .into_iter()
            .map(|field| {
                let property = field.str("name")?.to_owned();
                let kind = (*types.get(field.str("parameter")?)?)?;
                // TypeScript number covers integer and real literals. Rust f64 does not.
                let numeric = !self.rust && field.str("type") == Some("real") && kind == "integer";
                if !numeric && field.str("type").is_some_and(|declared| declared != kind) {
                    return None;
                }
                Some((property, kind))
            })
            .collect::<Option<HashMap<_, _>>>()?;
        self.observed
            .entry(definition.str("name")?.to_owned())
            .and_modify(|observed| observed.retain(|field, kind| fields.get(field) == Some(kind)))
            .or_insert_with(|| fields.clone());
        self.records.insert(name.to_owned(), fields);
        Some(inherit(
            Node::new("RecordConstruction")
                .with("record", definition.str("name")?)
                .with("arguments", arguments),
            value,
        ))
    }

    // Older Python and C# versions join explicitly converted parts with +.
    // Preserve the tree until inference can group text and arithmetic.
    fn printed_text(&self, value: &Node) -> Option<Node> {
        if value.is("Text") || value.is("Interpolation") {
            return self.printed(value);
        }
        if !value.is("Binary") || value.str("operator") != Some("add") {
            return None;
        }
        let left = self.printed_text(value.node("left")?)?;
        let right = self.printed_text(value.node("right")?)?;
        Some(value.clone().with("left", left).with("right", right))
    }

    fn printed(&self, value: &Node) -> Option<Node> {
        if value.is("Binary") {
            return self.printed_text(value).or_else(|| self.scalar(value));
        }
        if value.is("Interpolation") {
            let parts = value
                .nodes("parts")
                .into_iter()
                .map(|part| self.printed(part))
                .collect::<Option<Vec<_>>>()?;
            return Some(value.clone().with("parts", parts));
        }
        let boolean_field =
            |node: &Node| node.is("RecordFieldRead") && node.str("type") == Some("boolean");
        if value.is("Call")
            && value.str("callee")
                == Some(if self.csharp {
                    ".ToLowerInvariant"
                } else {
                    ".lower"
                })
            && let [text] = value.nodes("arguments").as_slice()
            && text.is("Interpolation")
            && let [part] = text.nodes("parts").as_slice()
        {
            return self.scalar(part).filter(boolean_field);
        }
        if self.csharp
            && value.is("Call")
            && value.str("callee") == Some("System.Convert.ToString")
            && let [input, culture] = value.nodes("arguments").as_slice()
            && culture.is("Name")
            && culture.str("name") == Some("System.Globalization.CultureInfo.InvariantCulture")
        {
            return self.scalar(input).filter(|node| {
                node.is("RecordFieldRead") && matches!(node.str("type"), Some("integer" | "real"))
            });
        }
        self.scalar(value).filter(|node| {
            !boolean_field(node)
                && !(self.csharp && node.is("RecordFieldRead") && node.str("type") != Some("text"))
        })
    }

    fn statement(&mut self, statement: &Node) -> Option<Node> {
        if matches!(statement.kind.as_str(), "Comment" | "Blank") {
            return Some(statement.clone());
        }
        let value = statement.node("value")?;
        if statement.is("Print") {
            let printed = if self.python || self.csharp {
                self.printed(value)?
            } else {
                self.scalar(value)?
            };
            return Some(statement.clone().with("value", printed));
        }
        if statement.is("PropertyAssignment") {
            let object = statement
                .node("object")
                .filter(|object| object.is("Name"))?;
            let field = *self
                .records
                .get(object.str("name")?)?
                .get(statement.str("property")?)?;
            let value = self.scalar(value)?;
            if self.scalar_type(&value)? != field {
                return None;
            }
            let mut written = statement.clone().with("value", value);
            written.kind = "RecordFieldWrite".into();
            return Some(written);
        }
        let name = statement
            .str("name")
            .filter(|_| statement.is("Declaration"))?;
        if self.types.contains(name) || !self.names.insert(neutral_name(name)) {
            return None;
        }
        let next = if value.is("Call") {
            self.construct(name, value)?
        } else {
            let scalar = self.scalar(value)?;
            self.scalars
                .insert(name.to_owned(), self.scalar_type(&scalar)?.to_owned());
            scalar
        };
        Some(statement.clone().with("value", next))
    }

    fn scalar_type<'b>(&'b self, value: &'b Node) -> Option<&'b str> {
        literal_type(value).or_else(|| match value.kind.as_str() {
            "Interpolation" => Some("text"),
            "Name" => self.scalars.get(value.str("name")?).map(String::as_str),
            _ => value.str("type"),
        })
    }

    fn typed_definition(&self, definition: &Node) -> Node {
        let Some(observed) = definition
            .str("name")
            .and_then(|name| self.observed.get(name))
        else {
            return definition.clone();
        };
        let fields = definition
            .node_list("fields")
            .into_iter()
            .map(|field| {
                let kind = field
                    .str("name")
                    .and_then(|name| observed.get(name).copied())
                    .or_else(|| field.str("type"));
                let kind = kind.map(str::to_owned);
                field.with_opt("type", kind)
            })
            .collect::<Vec<_>>();
        definition.clone().with("fields", fields)
    }
}

pub(super) fn recognize(program: Node, settings: &Settings) -> Node {
    let definitions = program
        .nodes("definitions")
        .into_iter()
        .filter(|definition| definition.is("RecordDefinition"))
        .collect::<Vec<_>>();
    if definitions.is_empty()
        || !program.nodes("functions").is_empty()
        || !program.texts("imports").is_empty()
    {
        return program;
    }
    let Ok(syntax) = language_syntax(&settings.from) else {
        return program;
    };
    let rust = syntax.id == "rust";
    if !rust
        && ((!matches!(syntax.id, "dart" | "csharp") && program.get("mainComments").is_some())
            || definitions
                .iter()
                .any(|definition| definition.str("name") == Some("console")))
    {
        return program;
    }
    let Some(main) = program.node("main") else {
        return program;
    };
    let original = main.nodes("statements");
    let mut scope = RecordScope::new(definitions.clone(), syntax.id);
    if !original.iter().any(|statement| {
        statement.node("value").is_some_and(|value| {
            value.is("Call")
                && value
                    .str("callee")
                    .is_some_and(|name| scope.constructors.contains_key(name))
        })
    }) {
        return program;
    }
    let may_format = !rust
        && original
            .iter()
            .find_map(|item| item.origin.as_ref())
            .is_some_and(|origin| {
                origin.source.contains('%')
                    || origin.source.contains("\\x")
                    || origin.source.contains("\\u")
            });
    let mut statements = Vec::with_capacity(original.len());
    for statement in original {
        if !preserves_source(statement, &syntax, may_format) {
            return program;
        }
        let Some(next) = scope.statement(statement) else {
            return program;
        };
        statements.push(next);
    }
    let definitions = definitions
        .into_iter()
        .map(|definition| scope.typed_definition(definition))
        .collect::<Vec<_>>();
    let main = main.clone().with("statements", statements);
    program.with("main", main).with("definitions", definitions)
}
