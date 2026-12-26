//! Instance handles are maps with an integer tag and named field slots.
//! Method dispatch passes the same receiver through each direct call.
use super::{
    c_array_lengths::rewrite_checked,
    emitter::Result,
    machine_closures::{call, helper, map, result},
    objects::portable_member,
};
use crate::meta::{GrammarError, Node, block, name, number, rewrite, same_meaning, text, walk};
use std::fmt::Write;

const SELF: &str = "ut_obj_self";
fn invalid() -> GrammarError {
    GrammarError::new("Invalid machine object representation")
}
fn encode(value: &str) -> String {
    let mut id = String::new();
    for byte in value.bytes() {
        write!(id, "{byte:02x}").expect("write identifier");
    }
    id
}
fn decode(value: &str) -> Result<String> {
    if !value.is_ascii() || !value.len().is_multiple_of(2) {
        return Err(invalid());
    }
    let mut result = String::new();
    for i in (0..value.len()).step_by(2) {
        result.push(char::from(
            u8::from_str_radix(&value[i..i + 2], 16).map_err(|_| invalid())?,
        ));
    }
    if !portable_member(&result) || encode(&result) != value {
        return Err(invalid());
    }
    Ok(result)
}
fn access(object: Node, key: &str, value: Option<Node>) -> Node {
    let mut args = vec![object.with("type", "map"), text(key).with("type", "text")];
    if let Some(value) = value {
        args.push(value.with("type", "integer"));
        Node::new("Evaluate").with(
            "expression",
            map("map-set", args, "nothing").with("sourceMember", "object_map_set"),
        )
    } else {
        map("map-get", args, "integer").with("sourceMember", "object_map_get")
    }
}
fn constructor(def: &Node, index: usize) -> Node {
    let mut statements = vec![
        Node::new("Declaration")
            .with("name", SELF)
            .with("type", "map")
            .with(
                "value",
                map("map-create", vec![], "map").with("sourceMember", "object_map_create"),
            )
            .with("mutable", false),
        access(name(SELF), "tag", Some(number(index as f64))),
    ];
    for field in def.nodes("fields") {
        statements.push(access(
            name(SELF),
            &format!(".{}", field.str("name").unwrap_or_default()),
            Some(name(field.str("parameter").unwrap_or_default())),
        ));
    }
    statements.push(result(name(SELF)));
    helper(
        &format!("ut_obj_new{}", encode(def.str("name").unwrap_or_default())),
        def.texts("parameters"),
        statements,
    )
}
struct Dispatch {
    property: String,
    params: Vec<String>,
    branches: Vec<Node>,
}
impl Dispatch {
    fn add(&mut self, index: usize, id: &str, arity: usize) -> Result<()> {
        if self.params.len() != arity {
            return Err(invalid());
        }
        let condition = Node::new("Binary")
            .with("operator", "equal")
            .with("left", access(name(SELF), "tag", None))
            .with("right", number(index as f64))
            .with("type", "boolean");
        let branch = result(call(id, self.params.iter().cloned().map(name).collect()));
        self.branches.push(
            Node::new("If")
                .with("condition", condition)
                .with("then", block(vec![branch])),
        );
        Ok(())
    }
    fn finish(mut self) -> Node {
        self.branches
            .push(result(access(name(SELF), "missing method", None)));
        helper(
            &format!("ut_obj_call{}", encode(&self.property)),
            self.params,
            self.branches,
        )
    }
}

fn add_method(
    method: &Node,
    index: usize,
    helpers: &mut Vec<Node>,
    methods: &mut Vec<Dispatch>,
) -> Result<()> {
    let property = method.str("name").ok_or_else(invalid)?;
    let body = method.node("body").ok_or_else(invalid)?;
    let mut returns = false;
    walk(body, |item| {
        if item.is("Return") && item.node("value").is_some() {
            returns = true;
        }
    });
    let id = format!(
        "ut_obj_body{index}{}{}",
        if returns { "r" } else { "v" },
        encode(property)
    );
    let mut params = vec![SELF.to_owned()];
    params.extend(
        method
            .nodes("parameters")
            .iter()
            .filter_map(|p| p.str("name").map(str::to_owned)),
    );
    let arity = params.len();
    let mut statements = body.node_list("statements");
    if !returns {
        statements.push(result(number(0.0)));
    }
    helpers.push(helper(&id, params, statements));
    let slot = methods
        .iter()
        .position(|m| m.property == property)
        .unwrap_or(methods.len());
    if slot == methods.len() {
        let mut args = vec![SELF.to_owned()];
        args.extend((1..arity).map(|i| format!("ut_obj_arg{i}")));
        methods.push(Dispatch {
            property: property.to_owned(),
            params: args,
            branches: vec![],
        });
    }
    methods[slot].add(index, &id, arity)
}

fn lower_item(mut item: Node, handle: &str, target: &str) -> Node {
    let property = item.str("property").unwrap_or_default();
    match item.kind.as_str() {
        "ObjectConstruction" => call(
            &format!(
                "ut_obj_new{}",
                encode(item.str("className").unwrap_or_default())
            ),
            item.node_list("arguments"),
        )
        .with("type", handle),
        "MethodCall" => {
            let mut args = vec![item.node("object").expect("receiver").clone()];
            args.extend(item.node_list("arguments"));
            call(&format!("ut_obj_call{}", encode(property)), args)
        }
        "ObjectSelf" => name(SELF),
        "ObjectFieldRead" | "ObjectFieldWrite" => access(
            item.node("object").expect("receiver").clone(),
            &format!(".{property}"),
            item.node("value").cloned(),
        ),
        "Evaluate" if matches!(target, "r" | "nim" | "fortran" | "ada") => {
            if let Some(expression) = item.node("expression").filter(|e| {
                e.str("callee")
                    .is_some_and(|id| id.starts_with("ut_obj_call"))
            }) {
                let wrapper = match target {
                    "r" => "invisible",
                    "fortran" => "ut_object_discard",
                    "ada" => "Ut_Object_Discard",
                    _ => "utObjectDiscard",
                };
                item.set("expression", call(wrapper, vec![expression.clone()]));
            }
            item
        }
        _ => {
            if item.is("Parameter") && item.str("name") == Some(SELF) {
                item.set("type", handle);
            }
            if item.is("Function")
                && item
                    .str("name")
                    .is_some_and(|id| id.starts_with("ut_obj_new"))
            {
                item.set("returnType", handle);
            }
            for key in ["type", "returnType"] {
                if item.str(key) == Some("class-instance") {
                    item.set(key, handle);
                }
            }
            item
        }
    }
}

pub(crate) fn lower(program: Node) -> Result<Node> {
    lower_for(program, "integer", "")
}

pub(crate) fn lower_for(program: Node, handle: &str, target: &str) -> Result<Node> {
    let (classes, others): (Vec<_>, Vec<_>) = program
        .node_list("definitions")
        .into_iter()
        .partition(|d| d.is("ClassDefinition"));
    if classes.is_empty() {
        return Ok(program);
    }
    let mut helpers = Vec::new();
    let mut methods = Vec::new();
    for (index, def) in classes.iter().enumerate() {
        helpers.push(constructor(def, index));
        for method in def.nodes("methods") {
            add_method(method, index, &mut helpers, &mut methods)?;
        }
    }
    helpers.extend(methods.into_iter().map(Dispatch::finish));
    helpers.extend(program.node_list("functions"));
    let lowered = rewrite(
        program
            .with("definitions", others)
            .with("functions", helpers),
        |item| lower_item(item, handle, target),
    );
    if target == "fortran" {
        Ok(super::names::rename_declared(lowered, |id, _| {
            if id.starts_with("ut_obj_") {
                id.replace('_', "-")
            } else {
                id.to_owned()
            }
        }))
    } else {
        Ok(lowered)
    }
}

fn normalize(mut item: Node) -> Node {
    if item.is("Evaluate")
        && let Some(value) = item.node("expression")
        && matches!(
            value.str("callee"),
            Some(
                "invisible"
                    | "ut-object-discard"
                    | "utObjectDiscard"
                    | "ut_object_discard"
                    | "Ut_Object_Discard"
            )
        )
        && let [call] = value.node_list("arguments").as_slice()
        && call
            .str("callee")
            .is_some_and(|id| id.starts_with("ut_obj_call"))
    {
        item.set("expression", call.clone());
    }
    for key in ["name", "callee"] {
        if let Some(id) = item.str(key).filter(|s| s.starts_with("ut-obj-")) {
            item.set(key, id.replace('-', "_"));
        }
    }
    item
}

fn restore(item: &mut Node) -> Result<()> {
    if item.is_name(SELF) {
        *item = Node::new("ObjectSelf");
    }
    if item.is("Call") {
        let id = item.str("callee").ok_or_else(invalid)?;
        if let Some(class) = id.strip_prefix("ut_obj_new") {
            *item = Node::new("ObjectConstruction")
                .with("className", decode(class)?)
                .with("arguments", item.node_list("arguments"));
        } else if let Some(property) = id.strip_prefix("ut_obj_call") {
            let mut args = item.node_list("arguments").into_iter();
            *item = Node::new("MethodCall")
                .with("property", decode(property)?)
                .with("object", args.next().ok_or_else(invalid)?)
                .with("arguments", args.collect::<Vec<_>>());
        }
    }
    if item.is("Evaluate")
        && let Some(write) = item.node("expression").filter(|e| e.is("ObjectFieldWrite"))
    {
        *item = write.clone();
    }
    if item.is("CollectionCall") {
        let args = item.nodes("arguments");
        if let Some(property) = args
            .get(1)
            .filter(|key| key.is("Text"))
            .and_then(|key| key.str("value"))
            .and_then(|key| key.strip_prefix('.'))
            .filter(|key| portable_member(key))
        {
            match (item.str("operation"), args.as_slice()) {
                (Some("map-get"), [object, _]) => {
                    *item = Node::new("ObjectFieldRead")
                        .with("object", (**object).clone())
                        .with("property", property)
                }
                (Some("map-set"), [object, _, value]) => {
                    *item = Node::new("ObjectFieldWrite")
                        .with("object", (**object).clone())
                        .with("property", property)
                        .with("value", (**value).clone())
                }
                _ => {}
            }
        }
    }
    Ok(())
}

fn read_constructor(f: &Node, id: &str) -> Result<Node> {
    let statements = f.node("body").ok_or_else(invalid)?.nodes("statements");
    if statements.len() < 3 {
        return Err(invalid());
    }
    let mut fields = Vec::new();
    for step in &statements[2..statements.len() - 1] {
        let args = step
            .node("expression")
            .ok_or_else(invalid)?
            .nodes("arguments");
        let field = args
            .get(1)
            .and_then(|key| key.str("value"))
            .and_then(|key| key.strip_prefix('.'))
            .filter(|key| portable_member(key))
            .ok_or_else(invalid)?;
        let parameter = args
            .get(2)
            .and_then(|p| p.str("name"))
            .ok_or_else(invalid)?;
        fields.push(
            Node::new("RecordField")
                .with("name", field)
                .with("parameter", parameter),
        );
    }
    let params = f
        .nodes("parameters")
        .iter()
        .filter_map(|p| p.str("name").map(str::to_owned))
        .collect::<Vec<_>>();
    Ok(Node::new("ClassDefinition")
        .with("name", decode(id)?)
        .with("fields", fields)
        .with("parameters", params)
        .with("methods", Vec::<Node>::new())
        .with("comments", Vec::<String>::new())
        .with("hasConstructor", true)
        .with("constructorComments", Vec::<String>::new()))
}

fn read_method(f: &Node, id: &str, defs: &mut [Node]) -> Result<()> {
    let pos = id.find(['v', 'r']).ok_or_else(invalid)?;
    let index = id[..pos].parse::<usize>().map_err(|_| invalid())?;
    let definition = defs.get_mut(index).ok_or_else(invalid)?;
    let mut statements = f.node("body").ok_or_else(invalid)?.node_list("statements");
    if id.as_bytes()[pos] == b'v' {
        statements.pop().ok_or_else(invalid)?;
    }
    let params = f
        .nodes("parameters")
        .into_iter()
        .skip(1)
        .map(|p| Node::new("Parameter").with("name", p.str("name").unwrap_or_default()))
        .collect::<Vec<_>>();
    let method = Node::new("InstanceMethod")
        .with("name", decode(&id[pos + 1..])?)
        .with("parameters", params)
        .with("body", block(statements))
        .with("comments", Vec::<String>::new());
    let mut methods = definition.node_list("methods");
    methods.push(method);
    definition.set("methods", methods);
    Ok(())
}
pub(crate) fn read(program: Node) -> Result<Node> {
    if !program
        .nodes("functions")
        .first()
        .and_then(|f| f.str("name"))
        .is_some_and(|id| id.starts_with("ut-obj-new") || id.starts_with("ut_obj_new"))
    {
        return Ok(program);
    }
    let normalized = rewrite(program, normalize);
    let mut defs = Vec::new();
    let mut count = 0;
    let functions = normalized.node_list("functions");
    for f in &functions {
        let id = f.str("name").ok_or_else(invalid)?;
        if !id.starts_with("ut_obj_") {
            break;
        }
        count += 1;
        if let Some(class) = id.strip_prefix("ut_obj_new") {
            defs.push(read_constructor(f, class)?);
        } else if let Some(method) = id.strip_prefix("ut_obj_body") {
            read_method(f, method, &mut defs)?;
        }
    }
    let candidate = normalized
        .clone()
        .with("definitions", defs)
        .with("functions", functions[count..].to_vec());
    let recovered = rewrite_checked(&candidate, restore)?;
    // Regeneration validates the entire constructor and dispatch protocol.
    let generated = lower(recovered.clone())?.node_list("functions");
    if generated.len() != functions.len()
        || !generated
            .iter()
            .zip(&functions)
            .all(|(a, b)| same_meaning(a, b))
    {
        return Err(invalid());
    }
    Ok(recovered)
}
