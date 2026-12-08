//! Carry logical numeric array lengths alongside the pointers used by
//! C and Objective-C parameters.
use super::{languages::Syntax, objpak_reader::LibrarySource, real_printing::names_of};
use crate::meta::{GrammarError, Node, name, number, rewrite, walk};
use std::collections::{HashMap, HashSet};

type Result<T> = std::result::Result<T, GrammarError>;
type Signature = Vec<Slot>;
type Signatures = HashMap<String, Signature>;
type Bindings = HashMap<String, String>;
type Counts = HashMap<String, String>;

const MARKER: &str = "/* Numeric arrays carry their logical lengths. */";
const ALIAS: &str = "ut_array_length";

struct Slot {
    parameter: Node,
    count: Option<String>,
}

fn invalid(detail: &str) -> GrammarError {
    GrammarError::new(format!("Invalid C numeric array length: {detail}"))
}

fn family(syntax: &Syntax) -> bool {
    matches!(syntax.id, "c" | "objc")
}

fn numeric(kind: Option<&str>) -> bool {
    matches!(kind, Some("array" | "array<real>"))
}

fn length(array: Node) -> Node {
    Node::new("Length")
        .with("array", array)
        .with("type", "integer")
}

fn fresh(base: &str, used: &mut HashSet<String>) -> String {
    let candidate = std::iter::once(base.to_owned())
        .chain((2..).map(|suffix| format!("{base}{suffix}")))
        .find(|candidate| !used.contains(candidate))
        .expect("an unused C identifier");
    used.insert(candidate.clone());
    candidate
}

fn bindings_of(body: &Node, parameters: &Node, field: &str) -> Bindings {
    let mut local: Bindings = parameters
        .nodes(field)
        .into_iter()
        .filter_map(|p| Some((p.str("name")?.to_owned(), p.str("type")?.to_owned())))
        .collect();
    walk(body, |node| {
        if let Some(binding) = node.str("name") {
            if node.is("Declaration") {
                let kind = if local.contains_key(binding) {
                    ""
                } else {
                    node.str("type").unwrap_or_default()
                };
                local.insert(binding.to_owned(), kind.to_owned());
            }
            if node.is("Assignment") {
                local.insert(binding.to_owned(), String::new());
            }
        }
        if matches!(node.kind.as_str(), "CountingLoop" | "ForEach")
            && let Some(variable) = node.str("variable")
        {
            local.insert(variable.to_owned(), String::new());
        }
    });
    local
}

fn counts_of(signature: Option<&Signature>) -> Counts {
    signature
        .into_iter()
        .flatten()
        .filter_map(|slot| Some((slot.parameter.str("name")?.to_owned(), slot.count.clone()?)))
        .collect()
}

fn needs_lengths(program: &Node) -> bool {
    program.nodes("functions").iter().any(|function| {
        let arrays: HashSet<_> = function
            .nodes("parameters")
            .into_iter()
            .filter(|p| numeric(p.str("type")))
            .filter_map(|p| p.str("name"))
            .collect();
        let mut needed = false;
        if let Some(body) = function.node("body") {
            walk(body, |node| {
                needed |= node.is("Length")
                    && node
                        .node("array")
                        .and_then(|array| array.str("name"))
                        .is_some_and(|binding| arrays.contains(binding));
            });
        }
        needed
    })
}

fn rewrite_checked(body: &Node, mut visit: impl FnMut(&mut Node) -> Result<()>) -> Result<Node> {
    let mut error = None;
    let tree = rewrite(body.clone(), |mut node| {
        if error.is_none() {
            error = visit(&mut node).err();
        }
        node
    });
    error.map_or(Ok(tree), Err)
}

fn sized_argument(
    actual: &Node,
    kind: Option<&str>,
    local: &Bindings,
    counts: &Counts,
) -> Result<(Node, Node)> {
    if actual.is("Name")
        && let Some(binding) = actual.str("name")
        && local.get(binding).map(String::as_str) == kind
    {
        let size = counts
            .get(binding)
            .map_or_else(|| length(actual.clone()), name);
        return Ok((actual.clone(), size));
    }
    let elements = actual.nodes("elements");
    if !actual.is("ArrayLiteral") || (!elements.is_empty() && actual.str("type") != kind) {
        return Err(invalid(
            "the array argument needs a matching numeric type and length",
        ));
    }
    let count = number(elements.len() as f64);
    let kind = kind.expect("numeric array parameter type");
    let mut actual = actual.clone().with("type", kind);
    if elements.is_empty() {
        let scalar = if kind == "array<real>" {
            "real"
        } else {
            "integer"
        };
        actual.set("elements", vec![number(0.0).with("type", scalar)]);
    }
    Ok((actual, count))
}

fn write_body(
    owner: &Node,
    body_field: &str,
    parameter_field: &str,
    signatures: &Signatures,
    signature: Option<&Signature>,
) -> Result<Node> {
    let body = owner.node(body_field).expect("program block");
    let counts = counts_of(signature);
    let local = bindings_of(body, owner, parameter_field);
    if counts
        .keys()
        .any(|array| !numeric(local.get(array).map(String::as_str)))
    {
        return Err(invalid("an array parameter is shadowed or reassigned"));
    }
    rewrite_checked(body, |node| {
        if node.is("Length")
            && let Some(count) = node
                .node("array")
                .and_then(|array| array.str("name"))
                .and_then(|binding| counts.get(binding))
        {
            *node = name(count).with("type", "integer");
        }
        if node.is("FunctionReference")
            && node
                .str("name")
                .is_some_and(|name| signatures.contains_key(name))
        {
            return Err(invalid("a counted array function requires a direct call"));
        }
        if node.is("Call")
            && let Some(callee) = node.str("callee").and_then(|name| signatures.get(name))
        {
            let actuals = node.nodes("arguments");
            if actuals.len() != callee.len() {
                return Err(invalid(
                    "incorrect number of arguments for a counted array function",
                ));
            }
            let mut arguments = Vec::new();
            for (slot, actual) in callee.iter().zip(actuals) {
                if slot.count.is_some() {
                    let (actual, count) =
                        sized_argument(actual, slot.parameter.str("type"), &local, &counts)?;
                    arguments.extend([actual, count]);
                } else {
                    arguments.push(actual.clone());
                }
            }
            node.set("arguments", arguments);
        }
        Ok(())
    })
}

pub(super) fn carry(program: &Node, syntax: &Syntax) -> Result<Option<(Node, String)>> {
    if !family(syntax) || !needs_lengths(program) {
        return Ok(None);
    }
    let mut used = names_of(program, str::to_owned);
    let alias = fresh(ALIAS, &mut used);
    let alias_type = format!("source:{alias}");
    let mut signatures = Signatures::new();
    for function in program.nodes("functions") {
        let signature: Signature = function
            .nodes("parameters")
            .into_iter()
            .map(|parameter| Slot {
                parameter: parameter.clone(),
                count: numeric(parameter.str("type")).then(|| fresh("ut_count", &mut used)),
            })
            .collect();
        if signature.iter().any(|slot| slot.count.is_some()) {
            signatures.insert(function.str("name").unwrap_or_default().into(), signature);
        }
    }
    let mut functions = Vec::new();
    for function in program.nodes("functions") {
        let signature = function.str("name").and_then(|name| signatures.get(name));
        let body = write_body(function, "body", "parameters", &signatures, signature)?;
        let mut function = function.clone().with("body", body);
        if let Some(signature) = signature {
            let mut parameters = Vec::new();
            for slot in signature {
                parameters.push(slot.parameter.clone());
                if let Some(count) = &slot.count {
                    parameters.push(
                        Node::new("Parameter")
                            .with("name", count.clone())
                            .with("type", alias_type.clone()),
                    );
                }
            }
            function.set("parameters", parameters);
        }
        functions.push(function);
    }
    let main = write_body(program, "main", "mainParameters", &signatures, None)?;
    Ok(Some((
        program
            .clone()
            .with("functions", functions)
            .with("main", main),
        format!("{MARKER}\ntypedef int {alias};\n\n"),
    )))
}

pub(super) fn prepare_source(source: &str, syntax: &Syntax) -> LibrarySource {
    let mut library = LibrarySource::default();
    if family(syntax)
        && let Some(rest) = source.strip_prefix(MARKER)
        && let Some(declaration) = rest
            .strip_prefix("\r\n")
            .or_else(|| rest.strip_prefix('\n'))
        && let Some((alias, tail)) = declaration
            .strip_prefix("typedef int ")
            .and_then(|rest| rest.split_once(';'))
        && alias
            .strip_prefix(ALIAS)
            .is_some_and(|suffix| suffix.bytes().all(|c| c.is_ascii_digit()))
    {
        library.bindings.push(format!("source:{alias}"));
        library.definitions.push((0, source.len() - tail.len()));
    }
    library
}

fn read_signature(function: &Node, alias: &str) -> Result<Signature> {
    let mut signature: Signature = Vec::new();
    for parameter in function.nodes("parameters") {
        if parameter.str("type") == Some(alias) {
            let Some(slot) = signature
                .last_mut()
                .filter(|slot| numeric(slot.parameter.str("type")) && slot.count.is_none())
            else {
                return Err(invalid("a length parameter has no preceding array"));
            };
            slot.count = parameter.str("name").map(str::to_owned);
        } else {
            signature.push(Slot {
                parameter: parameter.clone(),
                count: None,
            });
        }
    }
    Ok(signature)
}

fn reads_size_of(count: &Node, array: &str) -> bool {
    count.is("Binary")
        && count.str("operator") == Some("divide")
        && count
            .node("left")
            .filter(|left| left.is("SizeOf"))
            .and_then(|left| left.node("operand"))
            .is_some_and(|operand| operand.is_name(array))
        && count
            .node("right")
            .filter(|right| right.is("SizeOf"))
            .and_then(|right| right.node("operand"))
            .is_some_and(|index| {
                index.is("Index")
                    && index
                        .node("array")
                        .is_some_and(|owner| owner.is_name(array))
                    && index
                        .node("index")
                        .is_some_and(|index| index.is_number(0.0))
            })
}

fn read_argument(
    actual: &Node,
    count: &Node,
    kind: Option<&str>,
    local: &Bindings,
    counts: &Counts,
    parameters: &HashSet<&str>,
) -> Result<Node> {
    if actual.is("Name")
        && let Some(binding) = actual.str("name")
        && local.get(binding).map(String::as_str) == kind
        && counts.get(binding).map_or_else(
            || !parameters.contains(binding) && reads_size_of(count, binding),
            |hidden| count.is_name(hidden),
        )
    {
        return Ok(actual.clone());
    }
    if actual.is("ArrayLiteral") && Some(actual.str("type").unwrap_or("array")) == kind {
        let elements = actual.nodes("elements");
        if count.is_number(elements.len() as f64) {
            return Ok(actual.clone());
        }
        if count.is_number(0.0) && elements.len() == 1 && elements[0].is_number(0.0) {
            return Ok(actual.clone().with("elements", Vec::<Node>::new()));
        }
    }
    Err(invalid(
        "the call does not pass the length of its array argument",
    ))
}

fn read_call(
    call: &Node,
    signature: &Signature,
    local: &Bindings,
    counts: &Counts,
    parameters: &HashSet<&str>,
) -> Result<Vec<Node>> {
    let mut physical = call.nodes("arguments").into_iter();
    let wrong_arity = || invalid("incorrect number of arguments for a counted array function");
    let mut logical = Vec::with_capacity(signature.len());
    for slot in signature {
        let actual = physical.next().ok_or_else(wrong_arity)?;
        logical.push(if slot.count.is_some() {
            read_argument(
                actual,
                physical.next().ok_or_else(wrong_arity)?,
                slot.parameter.str("type"),
                local,
                counts,
                parameters,
            )?
        } else {
            actual.clone()
        });
    }
    if physical.next().is_some() {
        return Err(wrong_arity());
    }
    Ok(logical)
}

struct Reader<'a> {
    alias: &'a str,
    signatures: Signatures,
    used_counts: HashSet<String>,
}

impl Reader<'_> {
    fn body(&self, body: &Node, owner: &Node, signature: Option<&Signature>) -> Result<Node> {
        let counts = counts_of(signature);
        let arrays: HashMap<_, _> = counts
            .iter()
            .map(|(array, count)| (count.as_str(), array.as_str()))
            .collect();
        let local = bindings_of(body, owner, "parameters");
        let parameters = owner
            .nodes("parameters")
            .into_iter()
            .filter_map(|parameter| parameter.str("name"))
            .collect();
        if counts.iter().any(|(array, count)| {
            !numeric(local.get(array).map(String::as_str))
                || local.get(count).map(String::as_str) != Some(self.alias)
        }) {
            return Err(invalid(
                "an array parameter or its length is shadowed or reassigned",
            ));
        }
        let calls = rewrite_checked(body, |node| {
            if node.is("Call")
                && let Some(callee) = node
                    .str("callee")
                    .and_then(|name| self.signatures.get(name))
            {
                node.set(
                    "arguments",
                    read_call(node, callee, &local, &counts, &parameters)?,
                );
            }
            Ok(())
        })?;
        rewrite_checked(&calls, |node| {
            if node.is("Name")
                && let Some(array) = node.str("name").and_then(|name| arrays.get(name))
            {
                *node = length(name(*array));
            } else if node.str("type") == Some(self.alias)
                || ["name", "variable", "callee"].iter().any(|field| {
                    node.str(field)
                        .is_some_and(|name| self.used_counts.contains(name))
                })
            {
                return Err(invalid("the length binding is used outside its array"));
            }
            Ok(())
        })
    }

    fn item(&self, item: &Node) -> Result<Node> {
        if !item.is("Function") {
            return self.body(item, item, None);
        }
        let signature = item.str("name").and_then(|name| self.signatures.get(name));
        let body = self.body(item.node("body").expect("function block"), item, signature)?;
        let mut logical = item.clone().with("body", body);
        if let Some(signature) = signature {
            let parameters = signature
                .iter()
                .map(|slot| slot.parameter.clone())
                .collect::<Vec<_>>();
            logical.set("parameters", parameters);
        }
        Ok(logical)
    }
}

pub(super) fn read(tree: Node, alias: Option<&str>) -> Result<Node> {
    let Some(alias) = alias else { return Ok(tree) };
    let mut reader = Reader {
        alias,
        signatures: Signatures::new(),
        used_counts: HashSet::new(),
    };
    for function in tree
        .nodes("items")
        .into_iter()
        .filter(|item| item.is("Function"))
    {
        let signature = read_signature(function, alias)?;
        for count in signature.iter().filter_map(|slot| slot.count.as_ref()) {
            if !reader.used_counts.insert(count.clone()) {
                return Err(invalid("a length parameter is shared by two arrays"));
            }
        }
        if signature.iter().any(|slot| slot.count.is_some()) {
            reader
                .signatures
                .insert(function.str("name").unwrap_or_default().into(), signature);
        }
    }
    if reader.signatures.is_empty() {
        return Err(invalid("the length declaration has no counted arrays"));
    }
    let items = tree
        .nodes("items")
        .into_iter()
        .map(|item| reader.item(item))
        .collect::<Result<Vec<_>>>()?;
    Ok(tree.with("items", items))
}
