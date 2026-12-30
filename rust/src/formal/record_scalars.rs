//! Scalar replacement for closed, straight-line programs. No ordinary name
//! reference, alias, call or nested scope may escape this traversal.
use super::{
    languages::language_syntax,
    names::neutral_name,
    record_instances::literal_type,
    records::{supports_records, valid_record},
};
use crate::{
    meta::{Node, Value},
    source_origins::inherit,
};
use std::collections::{HashMap, HashSet};

type Scalar = (&'static str, Node);

// Boolean fields can only be copied and printed. Keep the portable spelling
// even where printing a native boolean would write a number or empty text.
fn literal(value: &Node) -> Option<Scalar> {
    let kind = literal_type(value)?;
    let expression = if kind == "boolean" {
        inherit(
            Node::new("Text")
                .with("value", value.flag("value")?.to_string())
                .with("type", "text"),
            value,
        )
    } else {
        value.clone()
    };
    Some((kind, expression))
}

// Never silently skip a malformed member in externally supplied Meta.
fn nodes<'a>(node: &'a Node, key: &str) -> Option<Vec<&'a Node>> {
    node.get(key)?
        .as_list()?
        .iter()
        .map(Value::as_node)
        .collect()
}

#[derive(Default)]
struct LocalFields {
    instances: HashMap<String, HashMap<String, (usize, &'static str)>>,
    names: HashSet<String>,
    used: HashSet<String>,
    statements: Vec<Node>,
    unread: HashSet<usize>,
}

impl LocalFields {
    fn declare(&mut self, statement: &Node, definitions: &HashMap<&str, &Node>) -> Option<()> {
        let name = statement.str("name")?;
        let value = statement.node("value")?;
        let record = value.str("record")?;
        let definition = definitions.get(record)?;
        let parameters = definition.texts("parameters");
        let args = nodes(value, "arguments")?;
        if name.is_empty()
            || self.instances.contains_key(name)
            || !value.is("RecordConstruction")
            || args.len() != parameters.len()
        {
            return None;
        }
        let mut fields = HashMap::new();
        for field in definition.nodes("fields") {
            let property = field.str("name")?;
            let parameter = field.str("parameter")?;
            let (kind, initial) = literal(args[parameters.iter().position(|p| p == parameter)?])?;
            let local = neutral_name(&format!("{name}_{property}"));
            if field.str("type").is_some_and(|expected| expected != kind)
                || local.is_empty()
                || !self.names.insert(local.clone())
            {
                return None;
            }
            let index = self.statements.len();
            let declaration = Node::new("Declaration")
                .with("name", local)
                .with("type", initial.str("type").unwrap_or(kind))
                .with("value", initial)
                .with("mutable", false);
            self.statements.push(inherit(declaration, statement));
            fields.insert(property.to_owned(), (index, kind));
            self.unread.insert(index);
        }
        self.instances.insert(name.to_owned(), fields);
        self.used.insert(record.to_owned());
        Some(())
    }

    fn field(&self, node: &Node) -> Option<(usize, &'static str)> {
        let object = node.node("object").filter(|object| object.is("Name"))?;
        self.instances
            .get(object.str("name")?)?
            .get(node.str("property")?)
            .copied()
    }

    fn expression(&mut self, value: &Node) -> Option<Scalar> {
        if value.is("RecordFieldRead") {
            let (index, kind) = self.field(value)?;
            if value.str("type").is_some_and(|expected| expected != kind) {
                return None;
            }
            let declaration = &self.statements[index];
            self.unread.remove(&index);
            let name = Node::new("Name")
                .with("name", declaration.str("name")?)
                .with("type", declaration.str("type")?);
            return Some((kind, inherit(name, value)));
        }
        if value.is("Binary")
            && matches!(value.str("operator"), Some("add" | "subtract" | "multiply"))
        {
            let (kind, left) = self.expression(value.node("left")?)?;
            let (right_kind, right) = self.expression(value.node("right")?)?;
            if kind != right_kind || !matches!(kind, "integer" | "real") {
                return None;
            }
            return Some((kind, value.clone().with("left", left).with("right", right)));
        }
        literal(value)
    }

    fn write(&mut self, statement: &Node) -> Option<()> {
        let (index, kind) = self.field(statement)?;
        let value = statement.node("value")?;
        // Resolve reads before the write, including self-updates. Only a literal
        // can replace an unread initializer. Arithmetic never moves or disappears.
        let (actual, expression) = self.expression(value)?;
        if actual != kind {
            return None;
        }
        let declaration = &mut self.statements[index];
        if self.unread.contains(&index) && literal_type(value).is_some() {
            declaration.set("value", expression);
        } else {
            self.unread.remove(&index);
            declaration.set("mutable", true);
            let assignment = Node::new("Assignment")
                .with("operator", "=")
                .with("name", declaration.str("name")?)
                .with("value", expression);
            self.statements.push(inherit(assignment, statement));
        }
        Some(())
    }

    fn print(&mut self, statement: &Node) -> Option<()> {
        let value = statement.node("value")?;
        let output = if value.is("Interpolation") {
            let parts = nodes(value, "parts")?
                .into_iter()
                .map(|part| self.expression(part).map(|(_, value)| value))
                .collect::<Option<Vec<_>>>()?;
            value.clone().with("parts", parts)
        } else {
            self.expression(value)?.1
        };
        self.statements
            .push(statement.clone().with("value", output));
        Some(())
    }
}

fn empty(node: &Node, key: &str) -> bool {
    node.get(key)
        .is_none_or(|value| value.as_list().is_some_and(<[Value]>::is_empty))
}

fn replace(program: &Node) -> Option<Node> {
    if !["imports", "functions", "mainParameters"]
        .iter()
        .all(|key| empty(program, key))
    {
        return None;
    }
    let mut definitions = HashMap::new();
    for definition in nodes(program, "definitions")? {
        if !valid_record(definition)
            || !empty(definition, "comments")
            || !empty(definition, "constructorComments")
            || definitions
                .insert(definition.str("name")?, definition)
                .is_some()
        {
            return None;
        }
    }
    let main = program.node("main").filter(|node| node.is("Block"))?;
    let mut scope = LocalFields::default();
    for statement in nodes(main, "statements")? {
        match statement.kind.as_str() {
            "Comment" | "Blank" => scope.statements.push(statement.clone()),
            "Declaration" => scope.declare(statement, &definitions)?,
            "RecordFieldWrite" => scope.write(statement)?,
            "Print" => scope.print(statement)?,
            _ => return None,
        }
    }
    if definitions.is_empty() || scope.used.len() != definitions.len() {
        return None;
    }
    let statements = scope
        .statements
        .into_iter()
        .enumerate()
        .filter_map(|(index, statement)| (!scope.unread.contains(&index)).then_some(statement))
        .collect::<Vec<_>>();
    Some(main.clone().with("statements", statements))
}

pub(crate) fn lower(mut program: Node, target: &str) -> Node {
    if program.get("definitions").is_some()
        && !language_syntax(target).is_ok_and(|syntax| supports_records(&syntax))
        && let Some(main) = replace(&program)
    {
        program.remove("definitions");
        program.set("main", main);
    }
    program
}
