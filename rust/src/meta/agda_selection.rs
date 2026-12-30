//! Standalone projections take the external table as an input. A deferred
//! selection retains the rows and selector until materialization.
use super::agda_equations::{IDENT, lines};
use crate::meta::{Node, name, text};
use regex::Regex;
use std::sync::LazyLock;

static PREFIX: LazyLock<String> = LazyLock::new(|| lines("selection"));
static FIELD: LazyLock<Regex> = LazyLock::new(|| Regex::new("^[A-Za-z_][A-Za-z_0-9 ]*$").unwrap());
static SELECT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"\nselect v-([a-zA-Z0-9-]+) = (project|defer) \(λ v-([a-zA-Z0-9-]+) → v-[a-zA-Z0-9-]+ "([A-Za-z_][A-Za-z_0-9 ]*)"\) v-[a-zA-Z0-9-]+\n$"#).unwrap()
});

fn render(input: &str, variable: &str, key: &str, eager: bool) -> Option<String> {
    if !IDENT.is_match(input) || !IDENT.is_match(variable) || !FIELD.is_match(key) {
        return None;
    }
    let (result, operation) = if eager {
        ("List (Maybe A)", "project")
    } else {
        ("Deferred A", "defer")
    };
    Some(format!(
        "{}select : {{A : Set}} → List (Row A) → {result}\nselect v-{input} = {operation} (λ v-{variable} → v-{variable} \"{key}\") v-{input}\n",
        PREFIX.as_str()
    ))
}

pub(super) fn plan(program: &Node) -> Option<String> {
    if !program.is("Program")
        || !program.nodes("functions").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.texts("imports").is_empty()
        || !program.nodes("imports").is_empty()
    {
        return None;
    }
    let statements = program.node("main")?.nodes("statements");
    let mut items = statements
        .into_iter()
        .filter(|s| !matches!(s.kind.as_str(), "Comment" | "Blank"));
    let item = items.next()?;
    if items.next().is_some() || !item.is("Evaluate") {
        return None;
    }
    let query = item.node("expression")?;
    let source = query.node("source")?;
    let variable = query.str("variable")?;
    let condition = query.node("condition")?;
    let projection = query.node("projection")?;
    if !query.is("Query")
        || !source.is("Name")
        || source.str("type").is_some()
        || !condition.is("Boolean")
        || condition.flag("value") != Some(true)
        || !projection.is("Index")
        || !projection.node("array")?.is_name(variable)
    {
        return None;
    }
    let key = projection
        .node("index")
        .filter(|x| x.is("Text"))?
        .str("value")?;
    render(
        &source.str("name")?.replace('_', "-"),
        &variable.replace('_', "-"),
        key,
        query.flag("eager") != Some(false),
    )
}

pub(super) fn read(source: &str) -> Option<Node> {
    let captures = SELECT.captures(source.strip_prefix(PREFIX.as_str())?)?;
    let eager = &captures[2] == "project";
    if render(&captures[1], &captures[3], &captures[4], eager)? != source {
        return None;
    }
    let variable = captures[3].replace('-', "_");
    let projection = Node::new("Index")
        .with("array", name(variable.clone()))
        .with("index", text(&captures[4]));
    let query = Node::new("Query")
        .with("source", name(captures[1].replace('-', "_")))
        .with("variable", variable)
        .with("projection", projection)
        .with("condition", Node::new("Boolean").with("value", true))
        .with("eager", eager);
    let tree = Node::new("SourceProgram").with(
        "items",
        vec![Node::new("Evaluate").with("expression", query)],
    );
    Some(
        crate::source_syntax::source_tree(source, "agda", &tree)
            .with("items", tree.node_list("items")),
    )
}
