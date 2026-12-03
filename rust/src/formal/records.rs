use std::collections::{HashMap, HashSet};

use super::{emitter::Emitter, languages::Syntax, names::avoid_reserved};
use crate::meta::{GrammarError, Node, Value, walk};

pub(crate) fn supports_records(syntax: &Syntax) -> bool {
    syntax.id == "rust" || (syntax.id == "javascript" && syntax.declaration_keyword != Some("var"))
}

pub(super) const RECORD_SORTS: &[(&str, &str)] = &[
    ("integer", "i64"),
    ("boolean", "bool"),
    ("text", "&'static str"),
    ("real", "f64"),
];

fn rust_sort(sort: &str) -> Option<&'static str> {
    RECORD_SORTS
        .iter()
        .find_map(|&(kind, spelling)| (kind == sort).then_some(spelling))
}

pub(super) fn portable_name(name: &str) -> bool {
    let mut bytes = name.bytes();
    bytes
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic() || first == b'_')
        && bytes.all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
        && !matches!(
            name,
            "_" | "__proto__"
                | "Self"
                | "arguments"
                | "eval"
                | "abstract"
                | "become"
                | "box"
                | "do"
                | "final"
                | "gen"
                | "implements"
                | "interface"
                | "macro"
                | "override"
                | "priv"
                | "protected"
                | "public"
                | "try"
                | "typeof"
                | "union"
                | "unsized"
                | "virtual"
                | "yield"
        )
        && ["javascript", "rust"]
            .iter()
            .all(|language| avoid_reserved(name.to_owned(), language) == name)
}

pub(super) fn valid_record(definition: &Node) -> bool {
    valid_record_with(definition, portable_name)
}

pub(super) fn valid_record_with(definition: &Node, portable: fn(&str) -> bool) -> bool {
    if !definition.is("RecordDefinition") || !definition.str("name").is_some_and(portable) {
        return false;
    }
    let Some(parameters) = definition.get("parameters").and_then(Value::as_list) else {
        return false;
    };
    let Some(fields) = definition.get("fields").and_then(Value::as_list) else {
        return false;
    };
    if fields.len() != parameters.len() {
        return false;
    }
    let parameters: HashSet<_> = parameters
        .iter()
        .filter_map(Value::as_str)
        .filter(|parameter| portable(parameter))
        .collect();
    let mut names = HashSet::new();
    let mut bound = HashSet::new();
    parameters.len() == fields.len()
        && fields.iter().all(|field| {
            let Some(field) = field.as_node().filter(|field| field.is("RecordField")) else {
                return false;
            };
            let Some(name) = field.str("name").filter(|name| portable(name)) else {
                return false;
            };
            field.str("parameter").is_some_and(|parameter| {
                names.insert(name) && parameters.contains(parameter) && bound.insert(parameter)
            }) && field
                .get("type")
                .is_none_or(|value| value.as_str().and_then(rust_sort).is_some())
        })
}

pub(super) fn field_line(emitter: &mut Emitter, field: &Node, line: &str) {
    let _origin = crate::emission_map::active(field);
    emitter.line(line);
}

pub(super) fn write_record(emitter: &mut Emitter, definition: &Node) -> Result<(), GrammarError> {
    if !valid_record(definition) {
        return Err(GrammarError::new(
            "A record requires one field per distinct constructor parameter",
        ));
    }
    let _origin = crate::emission_map::active(definition);
    let name = definition.str("name").unwrap_or_default();
    let parameters = definition.texts("parameters");
    let fields = definition.nodes("fields");
    emitter.comments(definition, "comments");
    if emitter.id() == "javascript" {
        emitter.open_block(&format!("class {name}"));
        emitter.comments(definition, "constructorComments");
        emitter.open_block(&format!("constructor({})", parameters.join(", ")));
        for field in fields {
            let name = field.str("name").unwrap_or_default();
            let parameter = field.str("parameter").unwrap_or_default();
            field_line(emitter, field, &format!("this.{name} = {parameter};"));
        }
    } else {
        let declared: HashMap<_, _> = fields
            .iter()
            .filter_map(|field| Some((field.str("parameter")?, rust_sort(field.str("type")?)?)))
            .collect();
        let untyped: Vec<_> = parameters
            .iter()
            .filter(|parameter| !declared.contains_key(parameter.as_str()))
            .collect();
        let types: Vec<String> = untyped
            .iter()
            .enumerate()
            .map(|(index, _)| {
                let candidate = format!("Field{index}");
                if candidate == name {
                    format!("{candidate}Type")
                } else {
                    candidate
                }
            })
            .collect();
        let kind_by_parameter: HashMap<_, _> = untyped
            .iter()
            .map(|name| name.as_str())
            .zip(types.iter().map(String::as_str))
            .chain(declared)
            .collect();
        let generic = if types.is_empty() {
            String::new()
        } else {
            format!("<{}>", types.join(", "))
        };
        emitter.open_block(&format!("pub struct {name}{generic}"));
        for field in &fields {
            let name = field.str("name").unwrap_or_default();
            let parameter = field.str("parameter").unwrap_or_default();
            field_line(
                emitter,
                field,
                &format!("pub {name}: {},", kind_by_parameter[parameter]),
            );
        }
        emitter.close_block();
        emitter.line("");
        emitter.open_block(&format!("impl{generic} {name}{generic}"));
        emitter.comments(definition, "constructorComments");
        let args = parameters
            .iter()
            .map(|parameter| format!("{parameter}: {}", kind_by_parameter[parameter.as_str()]))
            .collect::<Vec<_>>()
            .join(", ");
        emitter.open_block(&format!("pub fn new({args}) -> Self"));
        emitter.open_block("Self");
        for field in fields {
            let name = field.str("name").unwrap_or_default();
            let parameter = field.str("parameter").unwrap_or_default();
            field_line(emitter, field, &format!("{name}: {parameter},"));
        }
        emitter.close_block();
    }
    emitter.close_block();
    emitter.close_block();
    Ok(())
}

// Keep raw class names out of executable output until their references have
// a representation independent of the source's constructor syntax.
pub(super) fn check_record_references(program: &Node) -> Result<(), GrammarError> {
    let definitions = program.nodes("definitions");
    let names: HashSet<_> = definitions
        .iter()
        .filter_map(|definition| definition.str("name"))
        .collect();
    if names.len() != definitions.len() {
        return Err(GrammarError::new("Duplicate record definitions"));
    }
    let mut found = false;
    walk(program, |node| {
        let name = match node.kind.as_str() {
            "Name" => node.str("name"),
            "Call" => node
                .str("callee")
                .map(|name| name.strip_prefix("new ").unwrap_or(name)),
            _ => None,
        };
        found |=
            name.is_some_and(|name| names.contains(name.split([':', '.']).next().unwrap_or(name)));
    });
    if found {
        return Err(GrammarError::new(
            "Record construction and references require instance translation",
        ));
    }
    Ok(())
}

pub(super) fn write_field(
    emitter: &mut Emitter,
    expression: &Node,
) -> Result<String, GrammarError> {
    let property = expression
        .str("property")
        .filter(|name| portable_name(name));
    let object = expression.node("object").filter(|node| node.is("Name"));
    let (Some(property), Some(object)) = (property, object) else {
        return Err(GrammarError::new(
            "A record field access requires a named object and field",
        ));
    };
    Ok(format!("{}.{property}", emitter.expression(object)?))
}

pub(super) fn write_expression(
    emitter: &mut Emitter,
    expression: &Node,
) -> Result<String, GrammarError> {
    if expression.is("RecordFieldRead") {
        return write_field(emitter, expression);
    }
    let record = expression.str("record").filter(|name| portable_name(name));
    let arguments = expression.get("arguments").and_then(Value::as_list);
    let (Some(record), Some(arguments)) = (record, arguments) else {
        return Err(GrammarError::new(
            "A record constructor requires a named record and scalar literal arguments",
        ));
    };
    let rust = emitter.id() == "rust";
    let values = arguments
        .iter()
        .map(|argument| {
            let value = argument
                .as_node()
                .filter(|value| super::record_instances::literal_type(value).is_some())
                .ok_or_else(|| {
                    GrammarError::new("A record constructor requires scalar literal arguments")
                })?;
            let mut written = emitter.expression(value)?;
            if rust && super::record_instances::literal_type(value) == Some("integer") {
                written.push_str(" as i64");
            }
            Ok(written)
        })
        .collect::<Result<Vec<_>, GrammarError>>()?;
    let name = if rust {
        format!("{record}::new")
    } else {
        format!("new {record}")
    };
    Ok(format!("{name}({})", values.join(", ")))
}
