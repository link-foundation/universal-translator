//! Read parenthesized Agda applications and the lambdas introducing local
//! variables. Only the typed IO library has a special treatment here.
use super::{
    Node,
    agda_equations::{
        BOOLEAN_COMPARISON, BYTE_STREAM, CHARACTER_INPUT, CHUNKS, COLLECTION_PREFIX, COMMAND_LINE,
        DATA, FILESYSTEM, FLOOR_DIVISION, GROWTH, IDENT, ITEM_GROWTH, LEGACY_PREFIX, NETWORK,
        NUMERIC, PREDICATES, PREFIX, PREVIOUS_PREFIX, RANDOM, SCALAR_PREFIX,
    },
    block, number, text, walk,
};
use crate::source_origins::{SourceLocator, SourceOrigin};
use regex::Regex;
use std::sync::Arc;
use std::sync::LazyLock;
static TOKENS: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r#"^(?:-- [^\r\n]*(?:\r?\n    -- [^\r\n]*)*|"(?:[^"\\]|\\["\\nrt])*"|[()]|[^\s()"]+)"#,
    )
    .unwrap()
});
fn comment(text: &str, origin: Option<Arc<SourceOrigin>>) -> Option<Node> {
    if text
        .split('\n')
        .skip(1)
        .any(|line| !line.starts_with("    -- "))
    {
        return None;
    }
    let mut item = Node::new("Comment").with("text", text.replace("\n    -- ", "\n"));
    item.origin = origin;
    Some(item)
}

struct Term<'a> {
    head: &'a str,
    args: Vec<Term<'a>>,
    origin: Option<Arc<SourceOrigin>>,
}
impl<'a> Term<'a> {
    // The body reader walks local and next tails in a loop. Parse those
    // chains without allocating a call frame per statement.
    fn parse(
        mut tokens: impl Iterator<Item = (&'a str, usize)>,
        locator: Option<&SourceLocator>,
    ) -> Option<Self> {
        let mut stack: Vec<(Self, usize, usize)> = Vec::new();
        let mut result = None;
        while let Some((token, start)) = tokens.next() {
            let term = match token {
                "(" => {
                    let (depth, tails) = stack.last().map_or((1, 0), |(parent, depth, tails)| {
                        let tail = matches!(
                            (parent.head, parent.args.len()),
                            ("next" | "cons", 1) | ("local", 2)
                        ) || (parent.head.starts_with("-- ") && parent.args.is_empty());
                        let list_tail = parent.head == "cons" && parent.args.len() == 1;
                        (depth + usize::from(!tail), tails + usize::from(list_tail))
                    });
                    let (head, at) = tokens.next()?;
                    if depth >= 100
                        || stack.len() - tails >= 160
                        || stack.len() >= 512
                        || matches!(head, "(" | ")")
                    {
                        return None;
                    }
                    stack.push((
                        Self {
                            head,
                            args: Vec::new(),
                            origin: locator
                                .filter(|_| head.starts_with("-- "))
                                .map(|l| l.range(at, at + head.chars().count())),
                        },
                        depth,
                        tails,
                    ));
                    continue;
                }
                ")" => stack.pop()?.0,
                head => Self {
                    head,
                    args: Vec::new(),
                    origin: locator
                        .filter(|_| {
                            stack
                                .last()
                                .is_some_and(|(parent, ..)| parent.head == "fetch")
                        })
                        .map(|l| l.range(start, start + head.chars().count())),
                },
            };
            if let Some((parent, ..)) = stack.last_mut() {
                parent.args.push(term);
            } else if result.replace(term).is_some() {
                return None;
            }
        }
        if stack.is_empty() { result } else { None }
    }
    fn atom(&self) -> Option<&'a str> {
        self.args.is_empty().then_some(self.head)
    }
    fn lambda(&self) -> Option<String> {
        match self.args.as_slice() {
            [v, arrow, _] if self.head == "λ" && arrow.atom()? == "→" => name(v.atom()?, "v"),
            _ => None,
        }
    }
    fn list(&self, shown: bool) -> Option<Vec<Node>> {
        let mut term = self;
        let mut items = Vec::new();
        while term.head == "cons" {
            let [x, next] = term.args.as_slice() else {
                return None;
            };
            items.push(if shown { x.shown()? } else { x.expression()? });
            term = next;
        }
        (term.atom()? == "empty").then_some(items)
    }
    fn array_elements(&self) -> Option<Vec<Node>> {
        if self.head != "joinChunks" {
            return self.list(false);
        }
        let [left, right] = self.args.as_slice() else {
            return None;
        };
        let mut items = left.array_elements()?;
        items.extend(right.array_elements()?);
        Some(items)
    }
    fn shown(&self) -> Option<Node> {
        let [x] = self.args.as_slice() else {
            return None;
        };
        if !matches!(self.head, "asInt" | "asDecimal" | "asBool" | "asText") {
            return None;
        }
        x.expression()
    }
    fn operand(&self, real: bool) -> Option<Node> {
        if self.head != "toFloat" {
            return self.expression();
        }
        let [inner] = self.args.as_slice() else {
            return None;
        };
        let value = inner.expression()?;
        if !real
            || value.is("Boolean")
            || value.is("Text")
            || value.str("type").is_some_and(|ty| ty != "integer")
        {
            return None;
        }
        Some(value.with("type", "integer"))
    }
    fn call(&self) -> Option<Node> {
        let args = self
            .args
            .iter()
            .map(|arg| arg.operand(self.head.ends_with('F') && reverse("ops", self.head).is_some()))
            .collect::<Option<Vec<_>>>()?;
        if self.head.starts_with("c-") {
            return Some(
                Node::new("ObjectConstruction")
                    .with("className", name(self.head, "c")?)
                    .with("arguments", args),
            );
        }
        if self.head.starts_with("f-") {
            return Some(
                Node::new("Call")
                    .with("callee", name(self.head, "f")?)
                    .with("arguments", args),
            );
        }
        if matches!(self.head, "notEqualB" | "equalB") {
            let [left, right]: [Node; 2] = args.try_into().ok()?;
            return Some(
                Node::new("Binary")
                    .with("operator", self.head.strip_suffix('B')?)
                    .with("left", left.with("type", "boolean"))
                    .with("right", right.with("type", "boolean")),
            );
        }
        if let Some(op) = reverse("ops", self.head) {
            let [left, right]: [Node; 2] = args.try_into().ok()?;
            return Some(
                Node::new("Binary")
                    .with("operator", op.trim_end_matches("-real"))
                    .with("left", left)
                    .with("right", right),
            );
        }
        if self.head == "programArguments" && args.is_empty() {
            return Some(Node::new("ProcessArguments").with("includeProgram", true));
        }
        let (kind, spec) = DATA["calls"]
            .as_object()?
            .iter()
            .find(|(_, v)| v[0] == self.head)?;
        if spec[1].as_u64()? != args.len() as u64 {
            return None;
        }
        if kind == "ProcessArguments" {
            return Some(Node::new(kind.as_str()).with("includeProgram", false));
        }
        let node = if kind.contains('-') {
            Node::new("CollectionCall").with("operation", kind.as_str())
        } else {
            Node::new(kind.as_str())
        };
        Some(node.with("arguments", args))
    }
    fn expression(&self) -> Option<Node> {
        Some(match (self.head, self.args.as_slice()) {
            ("empty" | "cons" | "joinChunks", _) => {
                Node::new("ArrayLiteral").with("elements", self.array_elements()?)
            }
            ("integer", [value]) => {
                let [arg] = value.args.as_slice() else {
                    return None;
                };
                let n = arg.atom()?.parse::<u64>().ok()? as f64;
                number(match value.head {
                    "pos" => n,
                    "negsuc" => -1.0 - n,
                    _ => return None,
                })
                .with("type", "integer")
            }
            ("decimal", [value]) => {
                let (sign, token) = match value.args.as_slice() {
                    [] => (1.0, value.atom()?),
                    [x] if value.head == "primFloatNegate" => (-1.0, x.atom()?),
                    _ => return None,
                };
                if !token.contains('.') || !token.bytes().all(|c| c == b'.' || c.is_ascii_digit()) {
                    return None;
                }
                number(sign * token.parse::<f64>().ok()?).with("type", "real")
            }
            ("string", [s]) => text(serde_json::from_str::<String>(s.atom()?).ok()?),
            ("negateF" | "negateI", [x]) => Node::new("Unary")
                .with("operator", "negate")
                .with("operand", x.expression()?),
            ("notB", [x]) => Node::new("Unary")
                .with("operator", "not")
                .with("operand", x.expression()?),
            ("boolean", [s]) => Node::new("Boolean").with("value", s.atom()?.parse::<bool>().ok()?),
            ("getField", [s, key]) if s.atom()? == "self" => Node::new("ObjectFieldRead")
                .with("object", Node::new("ObjectSelf"))
                .with("property", member_name(key)?),
            ("runMethod" | "readMethod", [x, key, args]) => Node::new("MethodCall")
                .with("object", x.expression()?)
                .with("property", member_name(key)?)
                .with("arguments", args.list(false)?),
            ("fetch", [s]) => {
                let mut value = Node::new("Name").with("name", name(s.atom()?, "v")?);
                value.origin = s.origin.clone();
                value
            }
            ("interpolate", [xs]) => Node::new("Interpolation").with("parts", xs.list(true)?),
            ("lengthOf", [x]) => Node::new("Length").with("array", x.expression()?),
            ("fill", [n, x]) => Node::new("NewArray")
                .with("length", n.expression()?)
                .with("fill", x.expression()?),
            ("indexOf", [xs, n]) => Node::new("Index")
                .with("array", xs.expression()?)
                .with("index", n.expression()?),
            ("callback" | "worker", [f]) => {
                Node::new("FunctionReference").with("name", name(f.atom()?, "f")?)
            }
            ("invoke", [f, x]) => Node::new("Invoke")
                .with("target", f.expression()?)
                .with("arguments", vec![x.expression()?]),
            ("closure", [f]) => Node::new("Lambda")
                .with("parameters", vec![f.lambda()?])
                .with("body", f.args[2].expression()?),
            _ => return self.call(),
        })
    }
    fn statement(&self) -> Option<Node> {
        Some(match (self.head, self.args.as_slice()) {
            ("setField", [s, key, x]) if s.atom()? == "self" => Node::new("ObjectFieldWrite")
                .with("object", Node::new("ObjectSelf"))
                .with("property", member_name(key)?)
                .with("value", x.expression()?),
            ("errorLine" | "errorWrite", [x]) => {
                let mut value = x.shown()?;
                let mut newline = self.head == "errorLine";
                if !newline
                    && value.is("Text")
                    && let Some(s) = value.str("value")?.strip_suffix('\n')
                {
                    let s = s.to_owned();
                    value = value.with("value", s);
                    newline = true;
                }
                Node::new("PrintError")
                    .with("value", value)
                    .with("newline", newline)
            }
            ("line" | "write", [x]) => Node::new("Print")
                .with("value", x.shown()?)
                .with("newline", self.head == "line"),
            ("effect", [x]) => Node::new("Evaluate").with("expression", x.expression()?),
            ("yield", [x]) if x.atom() == Some("unit") => Node::new("Return"),
            ("yield", [x]) => Node::new("Return").with("value", x.expression()?),
            ("assign", [n, x]) => Node::new("Assignment")
                .with("name", name(n.atom()?, "v")?)
                .with("operator", "=")
                .with("value", x.expression()?),
            ("appendInt" | "appendItem", [n, x]) => Node::new("ArrayAppend")
                .with(
                    "array",
                    Node::new("Name").with("name", name(n.atom()?, "v")?),
                )
                .with("value", x.expression()?),
            ("replace", [n, i, x]) => Node::new("IndexAssignment")
                .with("name", name(n.atom()?, "v")?)
                .with("index", i.expression()?)
                .with("value", x.expression()?),
            ("branch", [test, yes, no]) => Node::new("If")
                .with("condition", test.expression()?)
                .with("then", yes.body()?)
                .with("otherwise", no.body()?),
            ("whenTrue", [test, yes]) => Node::new("If")
                .with("condition", test.expression()?)
                .with("then", yes.body()?),
            ("stopLoop" | "skipRest", [unit]) if unit.atom() == Some("unit") => {
                Node::new("LoopControl").with(
                    "action",
                    if self.head == "stopLoop" {
                        "break"
                    } else {
                        "continue"
                    },
                )
            }
            ("while", [test, body]) => Node::new("While")
                .with("condition", test.expression()?)
                .with("body", body.body()?),
            ("each", [t, xs, f]) => Node::new("ForEach")
                .with("type", reverse("types", t.atom()?)?)
                .with("variable", f.lambda()?)
                .with("array", xs.expression()?)
                .with("body", f.args[2].body()?),
            ("counting", [x, y, f]) => Node::new("CountingLoop")
                .with("variable", f.lambda()?)
                .with("start", x.expression()?)
                .with("end", y.expression()?)
                .with("body", f.args[2].body()?),
            _ => return None,
        })
    }
    fn body(&self) -> Option<Node> {
        let mut items = Vec::new();
        let mut term = self;
        loop {
            match (term.head, term.args.as_slice()) {
                ("done", []) => return Some(block(items)),
                (head, [tail]) if head.starts_with("-- ") => {
                    items.push(comment(head.strip_prefix("-- ")?, term.origin.clone())?);
                    term = tail;
                }
                ("local", [ty, value, body]) => {
                    items.push(
                        Node::new("Declaration")
                            .with("name", body.lambda()?)
                            .with("type", reverse("types", ty.atom()?)?)
                            .with("value", value.expression()?),
                    );
                    term = &body.args[2];
                }
                ("next", [group, tail]) if group.head == "next" => {
                    let mut output = group;
                    while let ("next", [item, rest]) = (output.head, output.args.as_slice()) {
                        if !matches!(item.head, "line" | "write" | "errorLine" | "errorWrite") {
                            return None;
                        }
                        items.push(item.statement()?);
                        output = rest;
                    }
                    if output.atom()? != "done" {
                        return None;
                    }
                    term = tail;
                }
                ("next", [statement, tail]) => {
                    items.push(statement.statement()?);
                    term = tail;
                }
                _ => return None,
            }
        }
    }
}
fn name(token: &str, prefix: &str) -> Option<String> {
    let s = token.strip_prefix(prefix)?.strip_prefix('-')?;
    IDENT.is_match(s).then(|| s.replace('-', "_"))
}
fn reverse(table: &str, token: &str) -> Option<&'static str> {
    DATA[table]
        .as_object()?
        .iter()
        .find_map(|(k, v)| (v == token).then_some(k.as_str()))
}
#[derive(Debug, Default, PartialEq)]
pub(super) struct Helpers {
    pub numbers: bool,
    pub joined: bool,
    pub integers: bool,
    pub items: bool,
}
pub(super) fn expression_helpers(body: &str) -> Option<Helpers> {
    static HELPERS: LazyLock<Vec<&str>> = LazyLock::new(|| {
        NUMERIC
            .lines()
            .filter_map(|line| line.split_once(" : IO ").map(|(name, _)| name))
            .collect()
    });
    let mut rest = body.trim_start();
    let mut helpers = Helpers::default();
    while !rest.is_empty() {
        let token = TOKENS.find(rest)?;
        helpers.numbers |= HELPERS.contains(&token.as_str());
        helpers.joined |= token.as_str() == "joinChunks";
        helpers.integers |= token.as_str() == "appendInt";
        helpers.items |= token.as_str() == "appendItem";
        rest = rest[token.end()..].trim_start();
    }
    Some(helpers)
}
fn application(source: &str) -> Option<Term<'_>> {
    located_application(source, None, 0)
}
fn located_application<'a>(
    source: &'a str,
    locator: Option<&SourceLocator>,
    mut offset: usize,
) -> Option<Term<'a>> {
    let mut rest = source.trim_start();
    offset += source[..source.len() - rest.len()].chars().count();
    let mut tokens = Vec::new();
    while !rest.is_empty() {
        let token = TOKENS.find(rest)?;
        tokens.push((token.as_str(), offset));
        let next = rest[token.end()..].trim_start();
        offset += rest[..rest.len() - next.len()].chars().count();
        rest = next;
    }
    Term::parse(tokens.into_iter(), locator)
}
// Four-space continuations belong to the preceding equation. Keep the
// physical line index so token positions include every original CRLF.
fn equations(body: &str) -> impl Iterator<Item = (usize, &str)> {
    let mut start = 0;
    let mut first = 0;
    body.match_indices('\n')
        .map(|(end, _)| end)
        .chain(std::iter::once(body.len()))
        .enumerate()
        .filter_map(move |(index, end)| {
            if body[end..].starts_with("\n    ") {
                return None;
            }
            let line = &body[start..end];
            let result = (first, line.strip_suffix('\r').unwrap_or(line));
            start = end + 1;
            first = index + 1;
            Some(result)
        })
}
pub(super) fn within_limits(body: &str) -> bool {
    equations(body)
        .filter(|(_, line)| !line.trim_start().starts_with("-- "))
        .filter_map(|(_, line)| line.split_once(" = "))
        .all(|(_, rhs)| application(rhs).is_some())
}
fn equation(signature: &str, line: &str, locator: &SourceLocator, offset: usize) -> Option<Node> {
    let (key, sig) = signature.trim().split_once(" : ")?;
    let mut types = sig
        .split(" → ")
        .map(|t| reverse("types", t.strip_prefix("IO ")?))
        .collect::<Option<Vec<_>>>()?;
    let result = types.pop()?;
    let (lhs, rhs) = line.trim().split_once(" = ")?;
    let mut args = lhs.split_whitespace();
    if args.next()? != key || args.clone().count() != types.len() {
        return None;
    }
    let start = offset + line.trim_end().chars().count() - rhs.chars().count();
    let code = located_application(rhs, Some(locator), start)?;
    if key.starts_with("c-") && result == "class-instance" && types.iter().all(|t| *t == "integer")
    {
        return class_definition(key, args, &code);
    }
    if code.head
        != if result == "nothing" {
            "execute"
        } else {
            "valueOf"
        }
        || code.args.len() != 1
    {
        return None;
    }
    let mut tail = &code.args[0];
    let mut parameters = Vec::new();
    for (arg, ty) in args.zip(types) {
        let key = name(arg, "a")?;
        let [t, x, f] = tail.args.as_slice() else {
            return None;
        };
        if tail.head != "local"
            || reverse("types", t.atom()?)? != ty
            || x.atom()? != arg
            || f.lambda()? != key
        {
            return None;
        }
        parameters.push(Node::new("Parameter").with("name", key).with("type", ty));
        tail = &f.args[2];
    }
    Some(
        Node::new("Function")
            .with("name", name(key, "f")?)
            .with("parameters", parameters)
            .with("returnType", result)
            .with("body", tail.body()?)
            .with("comments", Vec::<String>::new()),
    )
}
fn read_equations(
    body: &str,
    locator: &SourceLocator,
    first: usize,
    execute: Option<&str>,
) -> Option<Vec<Node>> {
    let mut lines = equations(body.trim_end())
        .map(|(i, line)| (locator.line_start(first + i), line))
        .peekable();
    let mut items = Vec::new();
    while let Some((offset, line)) = lines.next_if(|(_, line)| line.starts_with("-- ")) {
        let origin = locator.range(offset, offset + line.chars().count());
        items.push(comment(&line[3..], Some(origin))?);
    }
    if !items.is_empty() {
        if !lines.next()?.1.is_empty() {
            return None;
        }
        items.push(Node::new("Blank"));
    }
    if lines.peek().map(|(_, line)| *line) == Some("{-# NON_TERMINATING #-}") {
        lines.next();
        if lines.next()?.1 != "mutual" {
            return None;
        }
        loop {
            if execute.is_none() && lines.peek().is_none() {
                return items
                    .iter()
                    .any(|item| item.is("Function"))
                    .then_some(items);
            }
            let (offset, line) = lines.next()?;
            if line.is_empty() {
                break;
            }
            if let Some(text) = line.strip_prefix("  -- ") {
                if lines.peek()?.1.is_empty() {
                    return None;
                }
                let origin = locator.range(offset + 2, offset + line.chars().count());
                items.push(comment(text, Some(origin))?);
                continue;
            }
            let (start, definition) = lines.next()?;
            items.push(equation(line, definition, locator, start)?);
        }
    }
    let execute = execute?;
    if lines.next()?.1 != "main : IO ⊤" {
        return None;
    }
    let (start, main) = lines.next()?;
    let code = located_application(main.strip_prefix("main = ")?, Some(locator), start + 7)?;
    if lines.next().is_some() || code.head != execute || code.args.len() != 1 {
        return None;
    }
    items.extend(code.args[0].body()?.node_list("statements"));
    Some(items)
}

pub(super) fn valid_application(text: &str) -> bool {
    application(text).is_some()
}

pub(crate) fn fragment(source: &str) -> Option<Node> {
    if source.encode_utf16().count() > 64001 {
        return None;
    }
    let locator = SourceLocator::new(source);
    let items = if source.trim_start().starts_with('(') {
        let term = located_application(source, Some(&locator), 0)?;
        if matches!(term.head, "next" | "local") || term.head.starts_with("-- ") {
            let main = super::rewrite(term.body()?, |mut item| {
                if item.is("If")
                    && let Some(branch) = item.node("otherwise")
                    && let [child] = branch.nodes("statements").as_slice()
                    && child.is("If")
                {
                    let child = (*child).clone();
                    item.set("otherwise", child);
                }
                item
            });
            main.node_list("statements")
        } else {
            vec![Node::new("Evaluate").with("expression", term.expression()?)]
        }
    } else if source.contains("{-# NON_TERMINATING #-}") {
        read_equations(source, &locator, 0, None)?
    } else {
        return None;
    };
    Some(
        Node::new("SourceProgram")
            .with("language", "agda")
            .with("items", items),
    )
}

pub(crate) fn read(source: &str) -> Option<Node> {
    let normalized = source.replace("\r\n", "\n");
    let Some(rest) = normalized
        .strip_prefix(PREFIX.as_str())
        .or_else(|| normalized.strip_prefix(SCALAR_PREFIX.as_str()))
        .or_else(|| normalized.strip_prefix(COLLECTION_PREFIX.as_str()))
        .or_else(|| normalized.strip_prefix(PREVIOUS_PREFIX.as_str()))
        .or_else(|| normalized.strip_prefix(LEGACY_PREFIX.as_str()))
    else {
        return super::agda_selection::read(source);
    };
    let cli = rest.strip_prefix(COMMAND_LINE.as_str());
    let rest = cli.unwrap_or(rest);
    let execute = if cli.is_some() {
        "executeStatus"
    } else {
        "execute"
    };
    let append = rest.strip_prefix(GROWTH.as_str());
    let rest = append.unwrap_or(rest);
    let item_growth = rest.strip_prefix(ITEM_GROWTH.as_str());
    let rest = item_growth.unwrap_or(rest);
    let floor = rest.strip_prefix(FLOOR_DIVISION.as_str());
    let rest = floor.unwrap_or(rest);
    let predicates = rest.strip_prefix(PREDICATES.as_str());
    let rest = predicates.unwrap_or(rest);
    let comparison = rest.strip_prefix(BOOLEAN_COMPARISON.as_str());
    let rest = comparison.unwrap_or(rest);
    let stream = rest.strip_prefix(BYTE_STREAM.as_str());
    let rest = stream.unwrap_or(rest);
    let character = rest.strip_prefix(CHARACTER_INPUT.as_str());
    let rest = character.unwrap_or(rest);
    let filesystem = rest.strip_prefix(FILESYSTEM.as_str());
    let rest = filesystem.unwrap_or(rest);
    let random = rest.strip_prefix(RANDOM.as_str());
    let rest = random.unwrap_or(rest);
    let numeric = rest.strip_prefix(NUMERIC.as_str());
    let rest = numeric.unwrap_or(rest);
    let chunks = rest.strip_prefix(CHUNKS.as_str());
    let rest = chunks.unwrap_or(rest);
    let network = rest.strip_prefix(NETWORK.as_str());
    let rest = network.unwrap_or(rest);
    let supplied = Helpers {
        numbers: numeric.is_some(),
        joined: chunks.is_some(),
        integers: append.is_some(),
        items: item_growth.is_some(),
    };
    if rest.encode_utf16().count() > 64001 || expression_helpers(rest)? != supplied {
        return None;
    }
    let locator = SourceLocator::new(source);
    let body = rest.trim_start();
    let first = normalized[..normalized.len() - body.len()]
        .bytes()
        .filter(|b| *b == b'\n')
        .count();
    let body = source.splitn(first + 1, '\n').nth(first)?;
    let items = read_equations(body, &locator, first, Some(execute))?;
    let tree = Node::new("SourceProgram").with("items", items);
    let flags = super::agda_equations::runtime_features(&tree);
    if flags.cli != cli.is_some()
        || flags.floor_division != floor.is_some()
        || flags.predicates != predicates.is_some()
        || flags.boolean_comparison != comparison.is_some()
        || flags.byte_stream != stream.is_some()
        || flags.character_input != character.is_some()
        || flags.filesystem != filesystem.is_some()
        || flags.random != random.is_some()
        || (flags.network && network.is_none())
    {
        return None;
    }
    // One logical comment owns the full range. Register the physical
    // lines separately for the CST's single-line comment tokens.
    let mut comment_lines = Vec::new();
    walk(&tree, |item| {
        if item.is("Comment")
            && let Some(origin) = &item.origin
            && origin.lines.len() > 1
        {
            for &line in &origin.lines {
                comment_lines.push(locator.at_line(Node::new("Comment"), line));
            }
        }
    });
    let tree = tree.with("commentLines", comment_lines);
    Some(
        crate::source_syntax::source_tree(source, "agda", &tree)
            .with("items", tree.node_list("items")),
    )
}

fn member_name(t: &Term<'_>) -> Option<String> {
    let key = serde_json::from_str::<String>(t.atom()?).ok()?;
    IDENT.is_match(&key).then(|| key.replace('-', "_"))
}
fn method(term: &Term<'_>) -> Option<Node> {
    let [selector, func] = term.args.as_slice() else {
        return None;
    };
    let [receiver, params, arrow, start] = func.args.as_slice() else {
        return None;
    };
    if term.head != "method"
        || func.head != "λ"
        || receiver.atom()? != "self"
        || params.atom()? != "params"
        || arrow.atom()? != "→"
    {
        return None;
    }
    let mut tail = start;
    let mut parameters = Vec::new();
    while tail.head == "parameter" {
        let [xs, index, f] = tail.args.as_slice() else {
            return None;
        };
        let [i] = index.args.as_slice() else {
            return None;
        };
        if xs.atom()? != "params"
            || index.head != "pos"
            || i.atom()? != parameters.len().to_string()
        {
            return None;
        }
        parameters.push(Node::new("Parameter").with("name", f.lambda()?));
        tail = &f.args[2];
    }
    Some(
        Node::new("InstanceMethod")
            .with("name", member_name(selector)?)
            .with("parameters", parameters)
            .with("body", tail.body()?)
            .with("comments", Vec::<String>::new()),
    )
}
fn class_definition(
    key: &str,
    args: std::str::SplitWhitespace<'_>,
    code: &Term<'_>,
) -> Option<Node> {
    let [start, methods] = code.args.as_slice() else {
        return None;
    };
    if code.head != "build" {
        return None;
    }
    let mut parameters = Vec::new();
    let mut fields = Vec::new();
    let mut table = start;
    for arg in args {
        let [key, binding, rest] = table.args.as_slice() else {
            return None;
        };
        if table.head != "initialize" || binding.atom()? != arg {
            return None;
        }
        let p = name(arg, "a")?;
        fields.push(
            Node::new("RecordField")
                .with("name", member_name(key)?)
                .with("parameter", p.clone()),
        );
        parameters.push(p);
        table = rest;
    }
    if table.atom()? != "newMap" {
        return None;
    }
    let mut tail = methods;
    let mut entries = Vec::new();
    while tail.head == "member" {
        let [m, rest] = tail.args.as_slice() else {
            return None;
        };
        entries.push(method(m)?);
        tail = rest;
    }
    if tail.atom()? != "[]" {
        return None;
    }
    Some(
        Node::new("ClassDefinition")
            .with("name", name(key, "c")?)
            .with("parameters", parameters)
            .with("fields", fields)
            .with("methods", entries)
            .with("hasConstructor", true)
            .with("comments", Vec::<String>::new())
            .with("constructorComments", Vec::<String>::new()),
    )
}

#[cfg(test)]
mod tests {
    use super::application;

    #[test]
    fn preserves_integer_array_parameters_with_and_without_literals() {
        let t = crate::Translator::new();
        for (language, source) in [
            (
                "go",
                r#"package main
import "fmt"
func first(inputs []int) int {
    return inputs[0]
}
func main() {
    fmt.Println(4)
}
"#,
            ),
            (
                "javascript",
                "function first(inputs) { return inputs[0]; }
                 const values = [11, 3];
                 console.log(first(values));
                 console.log(first([3, 11]));",
            ),
        ] {
            let meta = t.to_meta(source, language).unwrap();
            let code = t
                .from_meta(&meta, "agda", Some(language), crate::Mode::default())
                .unwrap();
            assert!(code.contains("f-first : IO Ints → IO Int"));
            assert!(code.contains("(indexOf (fetch v-inputs)"));
            let restored = t.to_meta(&code, "agda").unwrap();
            assert!(crate::meta::same_meaning(&meta, &restored));
        }
    }

    #[test]
    fn preserves_direct_procedure_calls_in_single_action_counting_loops() {
        let source = r#"
            function ping() { console.log("ping"); }
            function pong() { console.log("pong"); }
            function first(n) { let i = 0; while (i < n) { ping(); i += 1; } }
            function second(n) { let i = 0; while (i < n) { pong(); i += 1; } }
            first(3); second(0); second(1);
        "#;
        let t = crate::Translator::new();
        let meta = t.to_meta(source, "javascript").unwrap();
        let code = t
            .from_meta(&meta, "agda", Some("javascript"), crate::Mode::default())
            .unwrap();
        assert!(code.contains("(effect (f-ping))"));
        assert!(code.contains("(effect (f-pong))"));
        let restored = t.to_meta(&code, "agda").unwrap();
        assert!(crate::meta::same_meaning(&meta, &restored));
    }

    #[test]
    fn accepts_exact_agda_collection_preludes() {
        let body = "\nmain : IO ⊤\nmain = (execute (next (line (asText (readLine))) done))\n";
        let current = super::PREFIX.as_str();
        assert_eq!(current.matches("error \"empty collection\"").count(), 4);
        assert!(!current.contains("fmap head"));
        assert!(!current.contains("tail xs,head xs"));
        assert!(current.contains("x1 >= toInteger (T.length x0) then T.empty"));
        for prefix in [
            current,
            super::COLLECTION_PREFIX.as_str(),
            super::PREVIOUS_PREFIX.as_str(),
            super::LEGACY_PREFIX.as_str(),
        ] {
            assert!(super::read(&format!("{prefix}{body}")).is_some());
        }
        let altered = current.replacen("x:_ -> x", "x:_ -> 0", 1);
        assert!(super::read(&format!("{altered}{body}")).is_none());
    }

    #[test]
    fn typed_numeric_actions_preserve_promoted_operands() {
        let code = "(lessF (toFloat (fetch v-x)) (decimal 2.5))";
        assert_eq!(
            super::expression_helpers(code),
            Some(super::Helpers {
                numbers: true,
                ..Default::default()
            })
        );
        assert_eq!(
            super::expression_helpers(r#"(string "lessF joinChunks")"#),
            Some(super::Helpers::default())
        );
        let comparison = application(code).unwrap().expression().unwrap();
        assert_eq!(comparison.str("operator"), Some("less"));
        assert_eq!(
            comparison.node("left").unwrap().str("type"),
            Some("integer")
        );
        assert_eq!(comparison.node("right").unwrap().str("type"), Some("real"));
        for invalid in [
            "(lessF (toFloat (decimal 7.0)) (decimal 2.5))",
            "(lessI (toFloat (fetch v-x)) (integer (pos 2)))",
        ] {
            assert!(application(invalid).unwrap().expression().is_none());
        }
    }

    #[test]
    fn list_tails_have_a_separate_bound() {
        let chain = |head: &str, n: usize| {
            format!("{}empty{}", format!("({head} a ").repeat(n), ")".repeat(n))
        };
        assert!(application(&chain("cons", 512)).is_some());
        assert!(application(&chain("cons", 513)).is_none());
        assert!(application(&chain("next", 161)).is_none());
        assert!(application(&chain("other", 100)).is_none());
    }

    #[test]
    fn quoted_agda_arguments_consume_escapes_once() {
        let term = application(r#"(asText "a \"(b)\" \\ \n\r\t λ")"#).unwrap();
        assert_eq!(term.args[0].atom(), Some(r#""a \"(b)\" \\ \n\r\t λ""#));
        for source in [r#"(asText "oops\q")"#, r#""open\""#, r#""open\"#] {
            assert!(application(source).is_none());
        }
    }
}
