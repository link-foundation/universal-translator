//! Arrays of integers in the meta language (see meta.rs): the rules that read
//! each language's array spellings into ArrayLiteral, NewArray, Index and
//! Length, and the rules that move between NewArray and the fill loop that
//! languages without a filled array constructor write instead.

use crate::meta::ontology::library_spellings;
use std::collections::{HashMap, HashSet};

use super::array_returns::{lower_array_returns, raise_array_returns};
use super::languages::{ArrayFill, Convention, Syntax, language_syntax};
use super::names::{for_each_name_part, spell_name};
use super::wide_accumulators::java_index_operand;
use crate::meta::Settings;
use crate::meta::for_each::{fresh_name, used_names};
use crate::meta::{GrammarError, Node, block, essence, name, number, rewrite, text, walk};

pub use crate::meta::tree::offset;

/// Languages that index with parentheses, like a call: a(i).
pub(crate) const PARENTHESES_INDEX: [&str; 5] = ["scala", "matlab", "fortran", "vb", "ada"];

// Keep both operands outside the loop, including in an argument list where
// introducing a preceding statement could change evaluation order.
pub(crate) fn go_fill_function(element: &str) -> String {
    format!(
        "func(utN int, utV {element}) []{element} {{ utA := make([]{element}, utN); for utI := range utA {{ utA[utI] = utV }}; return utA }}"
    )
}

// C leaves the initializer order unspecified. A call may appear alongside
// constants, but must not be reordered with another computation.
pub(crate) fn c_real_elements<'a>(elements: impl Iterator<Item = &'a Node>) -> bool {
    let mut count = 0;
    let mut computed = 0;
    let mut calls = false;
    let mut valid = true;
    for element in elements {
        count += 1;
        if !element.is("Number") {
            computed += 1;
        }
        walk(element, |part| match part.kind.as_str() {
            "Number" => valid &= part.number("value").is_some_and(f64::is_finite),
            "Call" => calls = true,
            "Name" | "Index" | "Binary" | "Unary" => {}
            _ => valid = false,
        });
    }
    valid && count > 0 && (!calls || computed == 1)
}

/// The index of the first element: 0, or 1 in Lua, Julia, R, Fortran and
/// MATLAB.
pub fn array_base(syntax: &Syntax) -> i64 {
    syntax.array_base
}

pub fn is_array_value(value: Option<&Node>) -> bool {
    value.is_some_and(|value| value.is("ArrayLiteral") || value.is("NewArray"))
}

// Int64.new widens integer array elements but truncates real arguments.
pub(crate) fn check_crystal_conversions(program: Node) -> Result<Node, GrammarError> {
    let mut invalid = false;
    let checked = rewrite(program, |item| {
        if item.is("Call") && item.str("callee") == Some("Int64.new") {
            if let [operand] = item.nodes("arguments").as_slice()
                && operand.str("type") == Some("integer")
            {
                return (**operand).clone();
            }
            invalid = true;
        }
        item
    });
    if invalid {
        return Err(GrammarError::new("Int64.new needs one integer operand"));
    }
    Ok(checked)
}

/// A nonnumeric argument is the initial element of a one-element JS
/// array. A complete fill replaces it, but must preserve side effects.
pub(crate) fn check_filled_array_lengths(program: Node) -> Result<Node, GrammarError> {
    let mut invalid = false;
    let checked = rewrite(program, |node| {
        if !node.is("NewArray") {
            return node;
        }
        let Some(length) = node.node("length") else {
            return node;
        };
        if matches!(length.str("type"), None | Some("integer" | "real")) {
            return node;
        }
        if !matches!(length.kind.as_str(), "Name" | "Text" | "Boolean")
            || length.str("name").is_some_and(|name| name.contains('.'))
        {
            invalid = true;
            return node;
        }
        node.with("length", number(1.0).with("type", "integer"))
    });
    if invalid {
        return Err(GrammarError::new(
            "Cannot discard evaluation of the initial Array element",
        ));
    }
    Ok(checked)
}

fn same_expression(left: &Node, right: &Node) -> bool {
    essence(left) == essence(right)
}

pub fn mentions(tree: &Node, identifier: &str) -> bool {
    let mut found = false;
    walk(tree, |current| {
        if current.is_name(identifier) {
            found = true;
        }
    });
    found
}

// ---------------------------------------------------------------------------
// Reading: library spellings of the array concepts
// ---------------------------------------------------------------------------

fn call(expression: &Node, callee: &str, count: Option<usize>) -> bool {
    expression.is("Call")
        && expression.str("callee") == Some(callee)
        && count.is_none_or(|count| expression.nodes("arguments").len() == count)
}

fn argument(expression: &Node, index: usize) -> Node {
    expression.node_list("arguments").swap_remove(index)
}

fn new_array(length: Node, fill: Node) -> Node {
    Node::new("NewArray")
        .with("length", length)
        .with("fill", fill)
}

fn array_literal(elements: Vec<Node>) -> Node {
    Node::new("ArrayLiteral").with("elements", elements)
}

/// How a language creates an array with a call: the meta node, or `None`
/// when the expression is something else.
fn construct(language: &str, expression: &Node) -> Option<Node> {
    let arguments = expression.nodes("arguments");
    let filled = |callee: &str, length: usize, fill: usize| {
        call(expression, callee, Some(2))
            .then(|| new_array(argument(expression, length), argument(expression, fill)))
    };
    match language {
        "javascript" | "typescript" => {
            let made = arguments.first()?;
            (call(expression, ".fill", Some(2))
                && (call(made, "new Array", Some(1)) || call(made, "Array", Some(1))))
            .then(|| new_array(argument(made, 0), argument(expression, 1)))
        }
        "python" | "groovy" => {
            let left = expression.node("left")?;
            (expression.is("Binary")
                && expression.str("operator") == Some("multiply")
                && left.is("ArrayLiteral")
                && left.nodes("elements").len() == 1)
                .then(|| {
                    new_array(
                        expression.node("right").cloned()?,
                        left.node_list("elements").swap_remove(0),
                    )
                    .into()
                })
                .flatten()
        }
        "blood" => filled("Vec.filled", 0, 1),
        "kova" => filled("List.filled", 0, 1),
        "elixir" => filled("List.duplicate", 1, 0),
        "ruby" => filled("Array.new", 0, 1),
        // PHP 5 writes the literal [1, 2] as array(1, 2).
        "php" if call(expression, "array", None) => {
            Some(array_literal(expression.node_list("arguments")))
        }
        "php" => (call(expression, "array_fill", Some(3)) && arguments[0].is_number(0.0))
            .then(|| new_array(argument(expression, 1), argument(expression, 2))),
        "go" => (call(expression, "make", Some(2)) && arguments[0].is("ArrayType")).then(|| {
            let fill = zero_value(arguments[0].str("type"));
            new_array(argument(expression, 1), fill)
        }),
        "kotlin" => (call(expression, "arrayOf", None)
            || call(expression, "intArrayOf", None)
            || call(expression, "longArrayOf", None)
            || call(expression, "doubleArrayOf", None))
        .then(|| array_literal(expression.node_list("arguments"))),
        "dart" if call(expression, "List.filled", None) => {
            let growable = match arguments.as_slice() {
                [_, _] => false,
                [_, _, option]
                    if option.is("NamedArgument") && option.str("name") == Some("growable") =>
                {
                    option
                        .node("value")
                        .filter(|v| v.is("Boolean"))?
                        .flag("value")?
                }
                _ => return None,
            };
            Some(
                new_array(argument(expression, 0), argument(expression, 1))
                    .with("growable", growable),
            )
        }
        "scala" => call(expression, "Array", None)
            .then(|| array_literal(expression.node_list("arguments"))),
        "julia" => filled("fill", 1, 0),
        "r" => {
            if call(expression, "c", None) {
                return Some(array_literal(expression.node_list("arguments")));
            }
            filled("rep", 1, 0)
        }
        "nim" => filled("newSeqWith", 0, 1),
        "fortran" => (call(expression, "spread", Some(3)) && arguments[1].is_number(1.0))
            .then(|| new_array(argument(expression, 2), argument(expression, 0))),
        // Pascal: SetLength(a, n) on a fresh or reset array initializes n zeros.
        "pascal" => {
            let made = expression.node("expression")?;
            let made_arguments = made.nodes("arguments");
            (expression.is("Evaluate")
                && made.is("Call")
                && made.str("callee")?.to_lowercase() == "setlength"
                && made_arguments.len() == 2
                && made_arguments[0].is("Name"))
            .then(|| {
                Node::new("Assignment")
                    .with("name", made_arguments[0].str("name").unwrap_or_default())
                    .with("operator", "=")
                    .with(
                        "value",
                        new_array(
                            argument(made, 1),
                            if made_arguments[0].str("type") == Some("array<real>") {
                                number(0.0).with("type", "real")
                            } else {
                                number(0.0)
                            },
                        ),
                    )
            })
        }
        "matlab" if call(expression, "repmat", Some(3)) && arguments[1].is_number(1.0) => {
            let fill = &arguments[0];
            if fill.is("ArrayLiteral") && fill.str("type") == Some("array<text>") {
                let elements = fill.nodes("elements");
                let [element] = elements.as_slice() else {
                    return None;
                };
                return Some(
                    new_array(argument(expression, 2), (*element).clone())
                        .with("type", "array<text>"),
                );
            }
            Some(new_array(argument(expression, 2), argument(expression, 0)))
        }
        // GameMaker Language: array_create(n, fill).
        "gml" => filled("array_create", 0, 1),
        _ => None,
    }
}

#[derive(Default)]
struct ArrayNames {
    known: HashSet<String>,
    unbound: HashSet<String>,
    bindings: HashSet<String>,
}

impl ArrayNames {
    fn length_receiver(&self, owner: &str, form: &str, member: &str, language: &str) -> bool {
        if crate::meta::library_members::overloaded_length(form, member, language) {
            self.unbound.contains(owner) && (form != "call" || !self.bindings.contains(member))
        } else {
            self.known.contains(owner)
        }
    }
}

/// A fragment may index an array it does not declare. Preserve that evidence
/// for overloaded length expressions while leaving declared values to typing.
fn array_names(
    scope: &Node,
    fixed_arrays: &mut HashSet<String>,
    returning_arrays: &HashSet<String>,
) -> ArrayNames {
    let mut names = ArrayNames::default();
    let mut indexed = HashSet::new();
    for parameter in scope.nodes("parameters") {
        names
            .bindings
            .extend(parameter.str("name").map(str::to_owned));
        if parameter
            .str("type")
            .is_some_and(|kind| kind.starts_with("array"))
        {
            names.known.extend(parameter.str("name").map(str::to_owned));
        }
    }
    walk(scope, |current| {
        if current.is("Declaration") && current.flag("cppFixedArray") == Some(true) {
            fixed_arrays.extend(current.str("name").map(str::to_owned));
        }
        let binding = match current.kind.as_str() {
            "Declaration" | "Assignment" | "Parameter" => current.str("name"),
            "CountingLoop" | "ForEach" | "Query" => current.str("variable"),
            _ => None,
        };
        names.bindings.extend(binding.map(str::to_owned));
        if (current.is("Declaration") || current.is("Assignment"))
            && (is_array_value(current.node("value"))
                || current.node("value").is_some_and(|value| {
                    matches!(
                        value.kind.as_str(),
                        "ReadFileBytes" | "ReadFileLines" | "ListDirectory" | "ProcessArguments"
                    ) || (value.is("Call")
                        && value
                            .str("callee")
                            .is_some_and(|name| returning_arrays.contains(name)))
                })
                || current
                    .str("type")
                    .is_some_and(|kind| kind.starts_with("array")))
        {
            names.known.extend(current.str("name").map(str::to_owned));
        }
        if let Some(array) = current.node("array").filter(|_| current.is("Index"))
            && array.is("Name")
        {
            indexed.extend(array.str("name").map(str::to_owned));
        }
        if current.is("IndexAssignment") {
            indexed.extend(current.str("name").map(str::to_owned));
        }
        // Fortran: size(a, kind=8) only measures arrays.
        let arguments = current.nodes("arguments");
        if current.is("Call")
            && current.str("callee") == Some("size")
            && arguments.get(1).is_some_and(|it| it.is("NamedArgument"))
            && let Some(first) = arguments.first().filter(|it| it.is("Name"))
        {
            names.known.extend(first.str("name").map(str::to_owned));
        }
    });
    names.known.extend(indexed.iter().cloned());
    indexed.retain(|owner| !names.bindings.contains(owner));
    names.unbound = indexed;
    names
}

// The native member keeps its return type and follows renames of its receiver.
fn fixed_array_call(expression: &Node, fixed_arrays: &HashSet<String>) -> Option<Node> {
    if fixed_arrays.is_empty() {
        return None;
    }
    let (owner, member) = expression
        .str("callee")
        .filter(|_| expression.is("Call"))?
        .rsplit_once('.')?;
    if !fixed_arrays.contains(owner) {
        return None;
    }
    let mut arguments = vec![name(owner)];
    arguments.extend(expression.node_list("arguments"));
    Some(
        Node::new("Call")
            .with("callee", format!(".{member}"))
            .with("arguments", arguments),
    )
}

/// The array a member spelling such as `a.length` or `a.len()` names.
fn member_array(spelling: &str, arrays: &ArrayNames, form: &str, language: &str) -> Option<String> {
    let dot = spelling.rfind('.')?;
    let owner = &spelling[..dot];
    let member = &spelling[dot + 1..];
    (dot > 0
        && library_spellings("library-array-length", form, Some(language)).contains(&member)
        && arrays.length_receiver(owner, form, member, language))
    .then(|| owner.to_owned())
}

fn length(owner: String) -> Node {
    Node::new("Length").with("array", name(owner))
}

fn length_of(
    expression: &Node,
    arrays: &ArrayNames,
    functions: &HashSet<String>,
    language: &str,
) -> Option<Node> {
    if expression.is("Name") {
        return member_array(expression.str("name")?, arrays, "property", language).map(length);
    }
    if !expression.is("Call") {
        return None;
    }
    let arguments = expression.nodes("arguments");
    let callee = expression.str("callee")?;
    let Some(first) = arguments.first() else {
        // Widening a Kotlin array size to Long is exact.
        if language == "kotlin"
            && let Some(size) = callee.strip_suffix(".toLong")
        {
            return member_array(size, arrays, "property", language).map(length);
        }
        return member_array(callee, arrays, "method", language).map(length);
    };
    // Fortran asks for the size as an integer(8): size(a, kind=8).
    let word = if language == "pascal" {
        callee.to_lowercase()
    } else {
        callee.to_owned()
    };
    let known = (arguments.len() == 1
        && library_spellings("library-array-length", "call", Some(language))
            .contains(&word.as_str()))
        || (language == "fortran"
            && callee == "size"
            && arguments
                .get(1)
                .is_some_and(|second| second.is("NamedArgument")));
    let owner = first.str("name").filter(|_| first.is("Name"))?;
    (known
        && !functions.contains(callee)
        && arrays.length_receiver(owner, "call", callee, language))
    .then(|| length(owner.to_owned()))
}

/// C: sizeof a / sizeof a[0].
fn size_of_length(expression: &Node) -> Option<Node> {
    let left = expression.node("left")?.node("operand")?;
    let right = expression.node("right")?.node("operand")?;
    (expression.is("Binary")
        && expression.str("operator") == Some("divide")
        && expression.node("left")?.is("SizeOf")
        && expression.node("right")?.is("SizeOf")
        && left.is("Name")
        && right.is("Index")
        && right.node("array")?.str("name") == left.str("name"))
    .then(|| Node::new("Length").with("array", left.clone()))
}

/// Read every array spelling of the source language into the meta nodes.
/// Constructors come first, so that the names they declare are known when
/// `a.length` or, where parentheses index (Scala, MATLAB, Fortran, Visual
/// Basic, Ada), `a(i)` is read.
fn real_array_operand(value: &Node, language: &str) -> Option<Node> {
    if !value.is("Call") {
        return None;
    }
    let callee = value.str("callee").unwrap_or_default();
    let argument_count = value.nodes("arguments").len();
    let conversion = match language {
        "ada" => callee.eq_ignore_ascii_case("long_float"),
        "go" => callee == "float64",
        "lean" => callee == "Float.ofInt",
        "nim" => callee == "float",
        "swift" => callee == "Double",
        "dart" | "kotlin" => callee == ".toDouble",
        _ => false,
    };
    if conversion && argument_count == 1 {
        return Some(argument(value, 0));
    }
    if matches!(language, "dart" | "kotlin")
        && argument_count == 0
        && let Some(receiver) = callee.strip_suffix(".toDouble")
    {
        let mut operand = name(receiver);
        operand.origin = value.origin.clone();
        return Some(operand);
    }
    None
}

// Python lists retain each literal's numeric kind even when a later call
// infers a homogeneous real array for static targets.
fn preserve_list_literals(current: &mut Node) {
    use crate::meta::Value;
    fn mark(item: &mut Value) {
        if let Value::Node(value) = item
            && value.is("Number")
            && value.str("type") != Some("real")
            && let Some(origin) = &mut value.origin
        {
            std::sync::Arc::make_mut(origin).python_integer = true;
        }
    }
    let field = match current.kind.as_str() {
        "ArrayLiteral" => "elements",
        "NewArray" => "fill",
        "IndexAssignment" => "value",
        _ => return,
    };
    match current.fields.get_mut(field) {
        Some(Value::List(items)) => items.iter_mut().for_each(mark),
        Some(value) => mark(value),
        None => {}
    }
}

// MATLAB uses a(i) for both calls and subscripts. Only assume a parameter
// is an array if every direct caller supplies a known array in that slot.
fn matlab_parameters(program: &Node, returning: &HashSet<String>) -> HashMap<String, Vec<bool>> {
    let mut slots: HashMap<String, Vec<bool>> = HashMap::new();
    for scope in program
        .nodes("functions")
        .into_iter()
        .chain(program.node("main"))
    {
        let arrays = array_names(scope, &mut HashSet::new(), returning);
        walk(scope, |item| {
            if let Some(callee) = item.str("callee").filter(|_| item.is("Call")) {
                let prior = slots.get(callee);
                let incoming = item
                    .nodes("arguments")
                    .into_iter()
                    .enumerate()
                    .map(|(i, arg)| {
                        prior.is_none_or(|known| known.get(i) == Some(&true))
                            && (is_array_value(Some(arg))
                                || (arg.is("Name")
                                    && arg
                                        .str("name")
                                        .is_some_and(|name| arrays.known.contains(name))))
                    })
                    .collect();
                slots.insert(callee.to_owned(), incoming);
            }
        });
    }
    slots
}

pub fn recognize_arrays(program: Node, settings: &Settings) -> Node {
    let Ok(syntax) = language_syntax(&settings.from) else {
        return program;
    };
    // A version of a language (python@2) builds arrays like the language,
    // unless it has constructors of its own (GameMaker Language).
    let language = if syntax.id == "gml" {
        syntax.id
    } else {
        syntax.family.unwrap_or(syntax.id)
    };
    let functions: HashSet<String> = program
        .nodes("functions")
        .iter()
        .filter_map(|item| item.str("name").map(str::to_owned))
        .collect();
    let construction = library_spellings("library-array-construction", "call", Some(language));
    let shadowed = matches!(language, "javascript" | "typescript")
        && super::names::declared_names(&program).contains("Array");
    // Resolve overloaded array/string calls before neutral names can
    // turn a local len_ or length_ into the built-in's spelling.
    let builtin_length = match language {
        "go" => Some("len"),
        "julia" => Some("length"),
        _ => None,
    }
    .filter(|member| !super::names::declared_names(&program).contains(*member));
    let kotlin_names = (language == "kotlin").then(|| super::names::declared_names(&program));
    let constructed = rewrite(program, |current| {
        if shadowed {
            return current;
        }
        let callee = current.str("callee").or_else(|| {
            current
                .node("expression")
                .and_then(|value| value.str("callee"))
        });
        if callee.is_none_or(|callee| {
            if kotlin_names
                .as_ref()
                .is_some_and(|names| names.contains(callee))
            {
                return false;
            }
            if language == "pascal" {
                construction
                    .iter()
                    .any(|word| word.eq_ignore_ascii_case(callee))
            } else {
                construction.contains(&callee)
            }
        }) {
            construct(language, &current).unwrap_or(current)
        } else {
            current
        }
    });
    let base = array_base(&syntax);
    let returning_arrays: HashSet<_> = constructed
        .nodes("functions")
        .iter()
        .filter(|item| {
            item.str("returnType")
                .is_some_and(|kind| kind.starts_with("array"))
        })
        .filter_map(|item| item.str("name").map(str::to_owned))
        .collect();
    let slots = (syntax.id == "matlab").then(|| matlab_parameters(&constructed, &returning_arrays));
    let scan = |scope: Node| {
        let mut fixed_arrays = HashSet::new();
        let mut arrays = array_names(&scope, &mut fixed_arrays, &returning_arrays);
        if let Some(incoming) = slots
            .as_ref()
            .and_then(|slots| slots.get(scope.str("name")?))
        {
            for (param, known) in scope.nodes("parameters").into_iter().zip(incoming) {
                if *known {
                    arrays.known.extend(param.str("name").map(str::to_owned));
                }
            }
        }
        rewrite(scope, |mut current| {
            if language == "python" {
                preserve_list_literals(&mut current);
            }
            if current.is("ArrayLiteral") {
                let mut real = false;
                let values = current
                    .node_list("elements")
                    .into_iter()
                    .map(|value| {
                        if let Some(operand) = real_array_operand(&value, language) {
                            real = true;
                            operand
                        } else {
                            value
                        }
                    })
                    .collect::<Vec<_>>();
                if real {
                    return current.with("elements", values).with("type", "array<real>");
                }
                return current;
            }
            let field = match current.kind.as_str() {
                "NewArray" => Some("fill"),
                "IndexAssignment" => Some("value"),
                _ => None,
            };
            if let Some(field) = field
                && let Some(operand) = current
                    .node(field)
                    .and_then(|value| real_array_operand(value, language))
            {
                current.set(field, operand);
                if field == "fill" {
                    current.set("type", "array<real>");
                }
                return current;
            }
            // Scala indexes with an Int: a(i.toInt).
            if current.is("Name")
                && let Some(owner) = current
                    .str("name")
                    .and_then(|name| name.strip_suffix(".toInt"))
            {
                return name(owner);
            }
            if current.is("Method") && current.str("name") == Some("toInt") {
                return current.node("receiver").cloned().unwrap_or(current);
            }
            if let Some(recognized) = fixed_array_call(&current, &fixed_arrays)
                .or_else(|| length_of(&current, &arrays, &functions, language))
                .or_else(|| size_of_length(&current))
            {
                return recognized;
            }
            let callee = current.str("callee").unwrap_or_default();
            if let Some(member) = builtin_length
                && current.is("Call")
                && callee == member
            {
                return current.with("sourceMember", member);
            }
            if current.is("Call")
                && PARENTHESES_INDEX.contains(&syntax.id)
                && arrays.known.contains(callee)
                && !functions.contains(callee)
                && current.nodes("arguments").len() == 1
            {
                return Node::new("Index")
                    .with("array", name(callee))
                    .with("index", offset(argument(&current, 0), -base));
            }
            current
        })
    };
    if !matches!(syntax.id, "scala" | "vb" | "ada" | "pascal" | "matlab") {
        return scan(constructed);
    }
    // A callback in one function may share a name with an array
    // in another. Subscripts must be recognized before array fill loops.
    let functions = constructed
        .node_list("functions")
        .into_iter()
        .map(scan)
        .collect::<Vec<_>>();
    let main = constructed.node("main").cloned().map(scan);
    let mut program = constructed.with("functions", functions);
    if let Some(main) = main {
        program.set("main", main);
    }
    program
}

// ---------------------------------------------------------------------------
// Fill loops
// ---------------------------------------------------------------------------

fn zero_value(kind: Option<&str>) -> Node {
    match kind {
        Some("array<text>") => text(""),
        Some("array<real>") => number(0.0).with("type", "real"),
        _ => number(0.0),
    }
}

// The lambda's implicit 'it' shadows any outer variable with that name.
pub(super) fn kotlin_text_fill(fill: &Node) -> bool {
    fill.is("Text") || (fill.is("Name") && fill.str("name") != Some("it"))
}

fn empty_text(fill: &Node) -> bool {
    fill.is("Text") && fill.str("value") == Some("")
}

fn default_text(fill: &Node) -> bool {
    fill.is("Null") || empty_text(fill)
}

fn fill_store(loop_: &Node) -> Option<&Node> {
    let statements = loop_.node("body")?.nodes("statements");
    let [store] = statements.as_slice() else {
        return None;
    };
    (loop_.is("CountingLoop")
        && loop_.node("step").is_none()
        && loop_.node("start")?.is_number(0.0))
    .then_some(*store)
}

/// The loop `for i in 0..n: a[i] = v` right after `a = NewArray(n, 0)` (or
/// after `a = []` where an array grows as it is filled) is the array
/// `NewArray(n, v)` written at a lower level.
fn filled_array(declaration: Option<&Node>, loop_: &Node, java: bool) -> Option<Node> {
    let declaration = declaration?;
    let created = declaration.node("value")?;
    let empty = created.is("ArrayLiteral") && created.nodes("elements").is_empty();
    let zero = created.is("NewArray")
        && created
            .node("fill")
            .is_some_and(|fill| fill.is_number(0.0) || default_text(fill));
    if !declaration.is("Declaration") || !(empty || zero) {
        return None;
    }
    let store = fill_store(loop_)?;
    let array = declaration.str("name")?;
    let variable = loop_.str("variable")?;
    let end = loop_.node("end")?;
    // Keep the checked allocation intact until inference validates the type.
    let size = if java && zero {
        java_index_operand(created.node("length")?)
    } else {
        None
    };
    let ends = |end: &Node| {
        (end.is("Length") && end.node("array").and_then(|array| array.str("name")) == Some(array))
            || (zero
                && created
                    .node("length")
                    .is_some_and(|length| same_expression(end, length)))
            || size.is_some_and(|n| call_free(n) && same_expression(end, n))
            || (empty && !mentions(end, array))
    };
    let index = store.node("index")?;
    let index = size
        .and_then(|_| java_index_operand(index))
        .unwrap_or(index);
    let value = store.node("value")?;
    if (size.is_some() && !call_free(value))
        || (created.node("fill").is_some_and(default_text)
            && !matches!(value.kind.as_str(), "Name" | "Text"))
        || !store.is("IndexAssignment")
        || store.str("name") != Some(array)
        || !index.is_name(variable)
        || mentions(value, variable)
        || mentions(value, array)
        || !ends(end)
    {
        return None;
    }
    let length = if zero {
        created.node("length")?.clone()
    } else {
        end.clone()
    };
    Some(
        declaration
            .clone()
            .with("value", new_array(length, value.clone())),
    )
}

// The reader may still represent the untyped array's length as a dotted
// name. A computed size must not be evaluated a second time.
fn complete_sparse_fill(length: &Node, end: &Node, array: &str) -> bool {
    if length.is("Number") {
        let Some(size) = length.number("value") else {
            return false;
        };
        if size.fract() != 0.0 || !(0.0..=f64::from(u32::MAX)).contains(&size) {
            return false;
        }
        if end.is_number(size) {
            return true;
        }
    }
    end.is_name(&format!("{array}.length"))
        || (end.is("Length") && end.node("array").is_some_and(|value| value.is_name(array)))
}

/// A sparse ES5 array becomes filled after a complete literal fill loop.
fn sparse_fill(declaration: Option<&Node>, loop_: &Node) -> Option<Node> {
    let declaration = declaration?;
    let created = declaration.node("value")?;
    if !declaration.is("Declaration") || !call(created, "new Array", Some(1)) {
        return None;
    }
    let store = fill_store(loop_)?;
    if !store.is("IndexAssignment")
        || store.str("name")? != declaration.str("name")?
        || !store.node("index")?.is_name(loop_.str("variable")?)
    {
        return None;
    }
    let length = argument(created, 0);
    let value = store.node("value")?;
    if !complete_sparse_fill(&length, loop_.node("end")?, declaration.str("name")?)
        || !matches!(value.kind.as_str(), "Number" | "Text")
    {
        return None;
    }
    Some(
        declaration
            .clone()
            .with("value", new_array(length, value.clone())),
    )
}

fn fresh_es5_fill_counter(program: &Node) -> String {
    let mut used = HashSet::new();
    for_each_name_part(program, |part| {
        used.insert(spell_name(part, Convention::Camel));
    });
    // Use a separate name from the counters introduced by for-each lowering.
    let base = "array-fill-index";
    let mut candidate = base.to_owned();
    let mut suffix = 2;
    while used.contains(&spell_name(&candidate, Convention::Camel)) {
        candidate = format!("{base}-{suffix}");
        suffix += 1;
    }
    candidate
}

fn private_fill_counters(program: &Node) -> HashSet<String> {
    let mut remaining = HashMap::new();
    walk(program, |node| {
        if node.is("Block") {
            for pair in node.nodes("statements").windows(2) {
                if let [declaration, loop_] = pair
                    && let Some(variable) = loop_.str("variable")
                    && sparse_fill(Some(declaration), loop_).is_some()
                {
                    // The loop declares the counter and references it as the slot.
                    *remaining.entry(variable.to_owned()).or_insert(0) += 2;
                }
            }
        }
    });
    if remaining.is_empty() {
        return HashSet::new();
    }
    let mut observable_globals = false;
    for_each_name_part(program, |part| {
        if matches!(
            part,
            "Array" | "eval" | "Function" | "this" | "window" | "global" | "globalThis" | "self"
        ) {
            observable_globals = true;
        }
        if let Some(count) = remaining.get_mut(part) {
            *count -= 1;
        }
    });
    if observable_globals {
        return HashSet::new();
    }
    remaining
        .into_iter()
        .filter_map(|(name, count)| (count == 0).then_some(name))
        .collect()
}

pub fn raise_array_fills(program: Node, settings: &Settings) -> Node {
    let java = settings.from.split('@').next() == Some("java");
    let counters = if settings.from.split('@').next() == Some("javascript") {
        private_fill_counters(&program)
    } else {
        HashSet::new()
    };
    let raised = rewrite(program, |mut current| {
        if !current.is("Block") {
            return current;
        }
        let mut statements: Vec<Node> = Vec::new();
        for statement in current.node_list("statements") {
            let previous = statements.last();
            let sparse = statement
                .str("variable")
                .filter(|variable| counters.contains(*variable));
            let filled = sparse.and_then(|_| sparse_fill(previous, &statement));
            match filled.or_else(|| filled_array(previous, &statement, java)) {
                Some(filled) => *statements.last_mut().expect("a declaration") = filled,
                None => statements.push(statement),
            }
        }
        current.set("statements", statements);
        current
    });
    raise_array_returns(raised, settings)
}

fn call_free(expression: &Node) -> bool {
    let mut free = true;
    walk(expression, |current| {
        if current.is("Call") {
            free = false;
        }
    });
    free
}

/// Languages without a filled array constructor (C, Java, Go, Pascal, Lua,
/// Bash and others, as `array_fill` in languages.rs says) create the array
/// and fill it with a counting loop.
pub fn expand_array_fills(mut program: Node, settings: &Settings) -> Node {
    if settings.to == "bash" && crate::meta::real_reductions::plan(&program).is_some() {
        return program;
    }
    program = lower_array_returns(program, settings);
    let Some(style) = language_syntax(&settings.target)
        .ok()
        .and_then(|syntax| syntax.array_fill)
    else {
        return program;
    };
    let es5 = settings.target == "javascript@es5";
    let mut es5_counter = None;
    let mut expand = |body: Node, parameters: &[&Node]| {
        let mut variable: Option<String> = None;
        let original = body.clone();
        rewrite(body, |mut current| {
            if !current.is("Block") {
                return current;
            }
            let mut statements = Vec::new();
            for statement in current.node_list("statements") {
                let created = statement
                    .node("value")
                    .filter(|_| statement.is("Declaration"))
                    .filter(|value| value.is("NewArray"))
                    .cloned();
                let Some(created) = created.filter(|created| {
                    style != ArrayFill::NonZero
                        // D initializes floating-point elements to NaN.
                        || (settings.to == "d" && created.str("type") == Some("array<real>"))
                        || !created.node("fill").is_some_and(|fill| {
                            fill.is_number(0.0) || (matches!(settings.to.as_str(), "go" | "d") && empty_text(fill))
                        })
                }) else {
                    statements.push(statement);
                    continue;
                };
                // Evaluate computed Go fills once, even for an empty slice.
                if settings.to == "go"
                    && created.node("fill").is_some_and(|fill| {
                        !matches!(fill.kind.as_str(), "Number" | "Name" | "Text")
                    })
                {
                    statements.push(statement);
                    continue;
                }
                // Keep effectful or computed text outside the loop.
                if matches!(settings.to.as_str(), "go" | "java" | "csharp" | "d")
                    && created.str("type") == Some("array<text>")
                    && !created
                        .node("fill")
                        .is_some_and(|fill| matches!(fill.kind.as_str(), "Name" | "Text"))
                {
                    statements.push(statement);
                    continue;
                }
                let variable = variable
                    .get_or_insert_with(|| {
                        if es5 {
                            es5_counter
                                .get_or_insert_with(|| fresh_es5_fill_counter(&program))
                                .clone()
                        } else {
                            fresh_name(&used_names(&original, parameters))
                        }
                    })
                    .clone();
                let empty = style == ArrayFill::Empty;
                let length = created
                    .node("length")
                    .cloned()
                    .unwrap_or_else(|| number(0.0));
                let fill = created.node("fill").cloned().unwrap_or_else(|| number(0.0));
                let array = statement.str("name").unwrap_or_default().to_owned();
                let value = if empty {
                    array_literal(Vec::new()).with("type", created.str("type").unwrap_or("array"))
                } else {
                    created.clone().with(
                        "fill",
                        if matches!(settings.to.as_str(), "java" | "csharp")
                            && created.str("type") == Some("array<text>")
                        {
                            Node::new("Null")
                        } else {
                            zero_value(created.str("type"))
                        },
                    )
                };
                let reuse_size = if es5 {
                    length.is("Number")
                } else {
                    call_free(&length)
                };
                let end = if empty || reuse_size {
                    length
                } else {
                    Node::new("Length")
                        .with("array", name(array.clone()))
                        .with("type", "integer")
                };
                let store = Node::new("IndexAssignment")
                    .with("name", array)
                    .with("index", name(variable.clone()))
                    .with("value", fill);
                let loop_ = Node::new("CountingLoop")
                    .with("variable", variable)
                    .with("start", number(0.0))
                    .with("end", end)
                    .with("body", block(vec![store]));
                let loop_ = crate::source_origins::inherit(loop_, &statement);
                statements.push(statement.with("value", value));
                statements.push(loop_);
            }
            current.set("statements", statements);
            current
        })
    };
    let functions: Vec<Node> = program
        .node_list("functions")
        .into_iter()
        .map(|item| {
            let parameters = item.node_list("parameters");
            let references: Vec<&Node> = parameters.iter().collect();
            let body = item
                .node("body")
                .cloned()
                .unwrap_or_else(|| block(Vec::new()));
            let expanded = expand(body, &references);
            item.with("body", expanded)
        })
        .collect();
    if let Some(main) = program.node("main").cloned() {
        let expanded = expand(main, &[]);
        program.set("main", expanded);
    }
    program.set("functions", functions);
    program
}

/// A tuple field's name cannot stand in for the whole subscript receiver.
pub(super) fn computed_array(kind: &str) -> bool {
    matches!(
        kind,
        "Call"
            | "Index"
            | "ArrayLiteral"
            | "RattleSlice"
            | "RattleRepeat"
            | "RattleBytes"
            | "RattleGenericCall"
            | "RattleMethodCall"
            | "RattleProjection"
            | "RattleDeref"
            | "RustBorrow"
    )
}
