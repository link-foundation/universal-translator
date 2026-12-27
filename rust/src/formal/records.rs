use std::collections::{HashMap, HashSet};

use super::{emitter::Emitter, languages::Syntax, names::avoid_reserved};
use crate::meta::{GrammarError, Node, Value};

pub(super) fn dynamic_records(id: &str) -> bool {
    matches!(id, "csharp" | "dart" | "groovy")
}

pub(crate) fn supports_records(syntax: &Syntax) -> bool {
    dynamic_records(syntax.id)
        || matches!(syntax.id, "python" | "rust" | "typescript")
        || (syntax.id == "javascript" && syntax.declaration_keyword != Some("var"))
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

pub(super) fn valid_record_with(definition: &Node, portable: impl Fn(&str) -> bool + Copy) -> bool {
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

fn typescript_parameters(emitter: &mut Emitter, parameters: &[String], fields: &[&Node]) -> String {
    let mut types = HashMap::new();
    for field in fields {
        let kind = match field.str("type") {
            Some("integer" | "real") => "number",
            Some("text") => "string",
            Some("boolean") => "boolean",
            _ => "unknown",
        };
        types.insert(field.str("parameter").unwrap_or_default(), kind);
        let name = field.str("name").unwrap_or_default();
        field_line(emitter, field, &format!("declare {name}: {kind};"));
    }
    parameters
        .iter()
        .map(|name| format!("{name}: {}", types[name.as_str()]))
        .collect::<Vec<_>>()
        .join(", ")
}

pub(super) fn write_record(emitter: &mut Emitter, definition: &Node) -> Result<(), GrammarError> {
    if !valid_record(definition) {
        return Err(GrammarError::new(
            "A record requires one field per distinct constructor parameter",
        ));
    }
    if emitter.id() == "csharp"
        && (matches!(definition.str("name"), Some("Program" | "System" | "Main"))
            || definition
                .nodes("fields")
                .iter()
                .any(|field| field.str("name") == definition.str("name")))
    {
        return Err(GrammarError::new("Conflicting C# record member"));
    }
    if emitter.id() == "python" || dynamic_records(emitter.id()) {
        if emitter.id() == "python" && definition.str("name") == Some("str") {
            return Err(GrammarError::new(
                "A Python record named str would hide text conversion",
            ));
        }
        if !valid_record_with(definition, |name| {
            super::objects::portable_member(name)
                && avoid_reserved(name.to_owned(), emitter.id()) == name
        }) {
            return Err(GrammarError::new(format!(
                "Unsupported {} record member",
                emitter.syntax.label
            )));
        }
        return super::objects::write_class(
            emitter,
            &definition.clone().with("hasConstructor", true),
        );
    }
    let _origin = crate::emission_map::active(definition);
    let name = definition.str("name").unwrap_or_default();
    let parameters = definition.texts("parameters");
    let fields = definition.nodes("fields");
    emitter.comments(definition, "comments");
    if matches!(emitter.id(), "javascript" | "typescript") {
        emitter.open_block(&format!("class {name}"));
        let header = if emitter.id() == "typescript" {
            let args = typescript_parameters(emitter, &parameters, &fields);
            format!("public constructor({args})")
        } else {
            format!("constructor({})", parameters.join(", "))
        };
        emitter.comments(definition, "constructorComments");
        emitter.open_block(&header);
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
            let mut written = record_value(emitter, value)?;
            if rust && super::record_instances::literal_type(value) == Some("integer") {
                written.push_str(" as i64");
            }
            Ok(written)
        })
        .collect::<Result<Vec<_>, GrammarError>>()?;
    let name = if emitter.id() == "python" {
        record.to_owned()
    } else if rust {
        format!("{record}::new")
    } else {
        format!("new {record}")
    };
    Ok(format!("{name}({})", values.join(", ")))
}

// Keep dynamic integer fields wide across construction and later writes.
pub(super) fn record_value(emitter: &mut Emitter, value: &Node) -> Result<String, GrammarError> {
    let mut written = emitter.expression(value)?;
    if emitter.id() == "csharp" && super::record_instances::literal_type(value) == Some("integer") {
        written.push('L');
    }
    Ok(written)
}

// Convert only printed fields. Boolean assignments still store booleans.
pub(super) fn record_output(value: &Node, id: &str) -> Option<Node> {
    if value.is("Interpolation") {
        let mut parts = None;
        for (index, part) in value.nodes("parts").into_iter().enumerate() {
            if let Some(converted) = record_output(part, id) {
                parts.get_or_insert_with(|| value.node_list("parts"))[index] = converted;
            }
        }
        return parts.map(|parts| value.clone().with("parts", parts));
    }
    if id == "csharp"
        && value.is("RecordFieldRead")
        && matches!(value.str("type"), Some("integer" | "real"))
    {
        let culture =
            Node::new("Name").with("name", "System.Globalization.CultureInfo.InvariantCulture");
        return Some(
            Node::new("Call")
                .with("callee", "System.Convert.ToString")
                .with("arguments", vec![value.clone(), culture]),
        );
    }
    if !value.is("RecordFieldRead") || value.str("type") != Some("boolean") {
        return None;
    }
    let text = Node::new("Call")
        .with(
            "callee",
            if id == "python" {
                "str"
            } else {
                "System.Convert.ToString"
            },
        )
        .with("arguments", vec![value.clone()]);
    Some(
        Node::new("Call")
            .with(
                "callee",
                if id == "python" {
                    ".lower"
                } else {
                    ".ToLowerInvariant"
                },
            )
            .with("type", "text")
            .with("arguments", vec![text]),
    )
}
