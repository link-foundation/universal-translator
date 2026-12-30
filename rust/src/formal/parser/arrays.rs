//! How the shared parser reads arrays: literals, the constructors written as
//! syntax (`new int[n]`, `[v; n]`, `vec![v; n]`, `[Int](repeating: v, count: n)`),
//! indexing with brackets and element assignment. Library calls that create
//! or measure an array are read by the rules in arrays.rs.

use super::types::source_type;
use super::{Parsed, Parser};
use crate::formal::arrays::{PARENTHESES_INDEX, c_real_elements, kotlin_text_fill, offset};
use crate::formal::dialects::rocq_not_equal;
use crate::formal::lexer::TokenType;
use crate::meta::GrammarError;
use crate::meta::{Node, binary, block, name, number, text, walk};

/// Languages whose array literals are written between braces.
const BRACE_LITERALS: [&str; 7] = ["c", "objc", "cpp", "csharp", "java", "lua", "vb"];
/// Type words a C cast may name: (int) value.
const CAST_TYPES: [&str; 3] = ["int", "long", "size_t"];

// The portable array adapters reinsert their own usize conversion.
fn array_operand(value: Node) -> Node {
    if value.is("RattleNumericCast")
        && value.str("castType") == Some("usize")
        && let Some(inner) = value.node("operand")
    {
        return inner.clone();
    }
    value
}

// The store and its value both evaluate the index. Do not duplicate effects.
fn update_value(index: &Node, line: usize) -> Parsed {
    let mut safe = true;
    walk(index, |part| {
        safe &= matches!(
            part.kind.as_str(),
            "Name" | "Index" | "Number" | "Binary" | "Unary"
        )
    });
    if !safe {
        return Err(GrammarError::syntax(
            "Cannot repeat an effectful update index",
            line,
        ));
    }
    Ok(number(1.0))
}

const ASSIGNMENT_SYMBOLS: [&str; 6] = ["=", "+=", "-=", "*=", "/=", "%="];

fn compound_meaning(symbol: &str) -> Option<&'static str> {
    match symbol {
        "+=" => Some("add"),
        "-=" => Some("subtract"),
        "*=" => Some("multiply"),
        "/=" => Some("divide"),
        "%=" => Some("remainder"),
        _ => None,
    }
}

fn new_array(length: Node, fill: Node) -> Node {
    Node::new("NewArray")
        .with("length", length)
        .with("fill", fill)
}

fn literal_array_length(length: &Node) -> Option<f64> {
    length.number("value").filter(|count| {
        length.is("Number")
            && length.str("type") != Some("real")
            && (0.0..=9_007_199_254_740_991.0).contains(count)
            && count.fract() == 0.0
    })
}

/// C initializes omitted elements to zero. Keep the model proportional to
/// the source by using a fill followed by stores for the explicit values.
fn c_array_initializer(declaration: Node, length: Node, line: usize) -> Parsed {
    let Some(value) = declaration
        .node("value")
        .filter(|value| value.is("ArrayLiteral"))
    else {
        return Ok(declaration);
    };
    let count = literal_array_length(&length).ok_or_else(|| {
        GrammarError::syntax("C array initializer requires a literal bound", line)
    })?;
    let elements = value.node_list("elements");
    if elements.len() as f64 > count {
        return Err(GrammarError::syntax(
            "Too many elements in C array initializer",
            line,
        ));
    }
    if elements.len() as f64 == count {
        return Ok(declaration);
    }
    if declaration.str("type") == Some("array<text>") {
        return Err(GrammarError::syntax(
            "C text arrays cannot represent implicit null pointers",
            line,
        ));
    }
    let name = declaration.str("name").unwrap_or_default().to_owned();
    let mut statements = vec![declaration.with("value", new_array(length, number(0.0)))];
    for (index, value) in elements.into_iter().enumerate() {
        if value.is("Number")
            && value
                .number("value")
                .is_some_and(|value| value.to_bits() == 0)
        {
            continue;
        }
        statements.push(
            Node::new("IndexAssignment")
                .with("name", name.clone())
                .with("index", number(index as f64))
                .with("value", value),
        );
    }
    if statements.len() == 1 {
        return Ok(statements.remove(0));
    }
    Ok(Node::new("Statements").with("statements", statements))
}

/// The tokens that start a C array declaration or a C++ vector.
#[derive(Clone, Copy, PartialEq, Eq)]
enum ArrayStart {
    /// int a[] = ..., int a[n];
    C,
    /// long long values[n];
    Wide,
    /// const char * names[] = ...;
    Text,
    /// std::vector<int> a = ..., std::vector<int> a(n, v);
    Vector,
    WideVector,
    TextVector,
}

impl Parser {
    fn family(&self) -> &'static str {
        self.syntax.family.unwrap_or(self.syntax.id)
    }

    /// a, b, c up to the closing symbol.
    pub(crate) fn element_list(&mut self, close: &str) -> Parsed<Vec<Node>> {
        self.element_list_with(close, Self::expression)
    }

    pub(super) fn element_list_with(
        &mut self,
        close: &str,
        read_element: fn(&mut Self) -> Parsed,
    ) -> Parsed<Vec<Node>> {
        let mut elements = Vec::new();
        self.skip_newlines();
        while !self.is(close) {
            elements.push(read_element(self)?);
            self.skip_newlines();
            if !self.accept(",") {
                break;
            }
            self.skip_newlines();
        }
        self.expect(close)?;
        Ok(elements)
    }

    pub(crate) fn array_literal(&mut self, close: &str) -> Parsed {
        Ok(Node::new("ArrayLiteral").with("elements", self.element_list(close)?))
    }

    fn python_slice_bound(&self, array: &Node, bound: Node) -> Parsed {
        if bound.is("Number")
            && bound.str("type") != Some("real")
            && bound
                .number("value")
                .is_some_and(|n| n.fract() == 0.0 && n.abs() <= 9_007_199_254_740_991.0)
        {
            return Ok(bound);
        }
        // Avoid repeating a call or property lookup when checking the sign.
        if !bound.is("Name") || bound.str("name").is_none_or(|name| name.contains('.')) {
            return Err(GrammarError::syntax(
                "Expected an integer or name as slice bound",
                self.current().line,
            ));
        }
        let adjusted = binary(
            "add",
            Node::new("Length").with("array", array.clone()),
            bound.clone(),
        );
        let arm = |value: Node| block(vec![Node::new("Return").with("value", value)]);
        let branch = Node::new("If")
            .with("condition", binary("less", bound.clone(), number(0.0)))
            .with("then", arm(adjusted))
            .with("otherwise", arm(bound));
        self.conditional_value(self.position - 1, branch)
    }

    fn python_slice(&mut self, array: Node, index: Node) -> Parsed {
        let double = self.accept("::");
        if !double {
            self.expect(":")?;
        }
        let end = if double || self.is("]") || self.is(":") {
            None
        } else {
            Some(self.expression()?)
        };
        if (double || self.accept(":")) && !self.is("]") {
            if self.kind(0) != TokenType::Number || self.value(0) != "1" {
                return Err(GrammarError::syntax(
                    "Expected a unit slice step",
                    self.current().line,
                ));
            }
            self.position += 1;
        }
        self.expect("]")?;
        // Only type inference can distinguish a string from a list.
        let index = self.python_slice_bound(&array, index)?;
        let end = match end {
            Some(end) => self.python_slice_bound(&array, end)?,
            None => Node::new("Length").with("array", array.clone()),
        };
        Ok(Node::new("Index")
            .with("array", array)
            .with("index", index)
            .with("pythonSliceEnd", end))
    }

    pub(crate) fn base_primary(&mut self) -> Parsed {
        if let Some(expression) = self.objpak_primary()? {
            return Ok(expression);
        }
        let mut expression = match self.array_primary()? {
            Some(read) => read,
            None => self.plain_primary()?,
        };
        if self.syntax.id == "perl" && expression.is("Name") && self.is_at("[", 1) {
            self.accept("->");
        }
        // a[i], counted from 1 in Lua, Julia and R.
        let python = self.syntax.id == "python";
        while (expression.is("Name") || (python && expression.is("Text")))
            && self.is("[")
            && !PARENTHESES_INDEX.contains(&self.syntax.id)
        {
            self.position += 1;
            // Zig's full slice views the elements of the original array.
            if self.syntax.id == "zig"
                && self.kind(0) == TokenType::Number
                && self.value(0) == "0"
                && self.is_at("..", 1)
                && self.is_at("]", 2)
            {
                self.position += 3;
                continue;
            }
            if self.syntax.preserve_borrows {
                return self.rattle_index(expression);
            }
            let scalar = self.syntax.id == "r" && self.accept("[");
            let index = if python && (self.is(":") || self.is("::")) {
                number(0.0)
            } else {
                self.expression()?
            };
            if python && (self.is(":") || self.is("::")) {
                return self.python_slice(expression, index);
            }
            self.expect("]")?;
            if scalar {
                self.expect("]")?;
            }
            expression = Node::new("Index").with("array", expression).with(
                "index",
                offset(array_operand(index), -self.syntax.array_base),
            );
        }
        Ok(expression)
    }

    pub(super) fn rattle_index(&mut self, array: Node) -> Parsed {
        let start = if self.is("..") || self.is("..=") {
            None
        } else {
            let value = self.binary(0)?;
            if self.accept("]") {
                return Ok(Node::new("Index")
                    .with("array", array)
                    .with("index", value)
                    .with("rattleIndex", true));
            }
            Some(value)
        };
        let inclusive = self.accept("..=");
        if !inclusive {
            self.expect("..")?;
        }
        let end = if !inclusive && self.is("]") {
            None
        } else {
            Some(self.expression()?)
        };
        self.expect("]")?;
        Ok(Node::new("RattleSlice")
            .with("array", array)
            .with_opt("start", start)
            .with_opt("end", end)
            .with_opt("inclusive", inclusive.then_some(true)))
    }

    fn array_primary(&mut self) -> Parsed<Option<Node>> {
        let family = self.family();
        if family == "perl" {
            if self.is("push") && self.is_at("(", 1) && self.is_at("@", 2) && self.is_at("{", 3) {
                self.position += 2;
                let array = self
                    .perl_array_reference()?
                    .ok_or_else(|| GrammarError::new("Expected a Perl array reference"))?;
                self.expect(",")?;
                let mut arguments = vec![array];
                arguments.extend(self.element_list(")")?);
                return Ok(Some(
                    Node::new("Call")
                        .with("callee", "push")
                        .with("arguments", arguments)
                        .with("perlArrayReference", true),
                ));
            }
            if self.is("scalar") && self.is_at("(", 1) && self.is_at("@", 2) {
                self.position += 2;
                let array = match self.perl_array_reference()? {
                    Some(array) => array,
                    None => {
                        self.expect("@")?;
                        name(self.expect_name()?)
                    }
                };
                self.expect(")")?;
                return Ok(Some(Node::new("Length").with("array", array)));
            }
            if self.is("\\") && self.is_at("@", 1) && self.kind(2) == TokenType::Name {
                self.position += 2;
                return Ok(Some(name(self.next_value()?)));
            }
        }
        if self.is("[") {
            return self.bracket_primary().map(Some);
        }
        if self.is("{") && BRACE_LITERALS.contains(&family) {
            self.position += 1;
            return self.array_literal("}").map(Some);
        }
        // Nim: @[a, b]. Perl: @name.
        if self.is("@") && self.is_at("[", 1) {
            self.position += 2;
            return self.array_literal("]").map(Some);
        }
        if self.is("@") && self.kind(1) == TokenType::Name && family == "perl" {
            self.position += 1;
            return Ok(Some(name(self.next_value()?)));
        }
        if self.kind(0) != TokenType::Name {
            if family == "perl" && self.is("(") {
                return self.perl_list(false).map(Some);
            }
            return self.cast();
        }
        let word = self.value(0).to_owned();
        self.named_constructor(&word)
    }

    /// @{$array} dereferences an array reference in list context.
    pub(super) fn perl_array_reference(&mut self) -> Parsed<Option<Node>> {
        if self.syntax.id != "perl" || !self.is("@") || !self.is_at("{", 1) {
            return Ok(None);
        }
        self.position += 2;
        let array = self.expression()?;
        self.expect("}")?;
        Ok(Some(array))
    }

    /// [a, b], Go's []int{a, b} and []int, Swift's [Int](repeating:count:).
    fn bracket_primary(&mut self) -> Parsed {
        self.position += 1;
        if matches!(self.syntax.id, "javascript" | "typescript") && self.accept("...") {
            return self.spread_indices();
        }
        if self.syntax.family.unwrap_or(self.syntax.id) == "rust" {
            return self.rust_array(false);
        }
        if self.syntax.id == "perl" {
            if self.is("(")
                && self
                    .closing_parenthesis(0)
                    .is_some_and(|close| self.is_at("x", close + 1))
            {
                let repeated = self.perl_list(false)?;
                self.expect("]")?;
                return Ok(repeated);
            }
            return self.array_literal("]");
        }
        if self.syntax.id == "crystal" && self.is("]") && self.is_at("of", 1) {
            self.position += 2;
            let ty = if self.accept("Float64") {
                "array<real>"
            } else if self.accept("String") {
                "array<text>"
            } else {
                self.expect("Int64")?;
                "array"
            };
            return Ok(Node::new("ArrayLiteral")
                .with("elements", Vec::<Node>::new())
                .with("type", ty));
        }
        if self.is("]") && self.kind(1) == TokenType::Name {
            self.position += 1;
            let kind = source_type(&format!("[]{}", self.next_value()?));
            if self.accept("{") {
                return Ok(self.array_literal("}")?.with_opt("type", kind));
            }
            return Ok(Node::new("ArrayType").with_opt("type", kind));
        }
        if self.kind(0) == TokenType::Name
            && self.is_at("]", 1)
            && self.is_at("(", 2)
            && (self.is_at("repeating", 3)
                || (self.syntax.id == "swift"
                    && self.syntax.version == Some("1")
                    && self.is_at("count", 3)))
        {
            self.position += 3;
            let mut values = Vec::new();
            let legacy = self.is("count");
            let labels = if legacy {
                ["count", "repeatedValue"]
            } else {
                ["repeating", "count"]
            };
            for label in labels {
                self.expect(label)?;
                self.expect(":")?;
                values.push(self.expression()?);
                self.accept(",");
            }
            self.expect(")")?;
            if legacy {
                values.reverse();
            }
            let length = values.pop().expect("a count");
            let fill = values.pop().expect("a value");
            return Ok(new_array(length, fill));
        }
        self.array_literal("]")
    }

    pub(in crate::formal) fn rust_comments(&mut self) -> Parsed<Vec<Node>> {
        let mut leading = Vec::new();
        while self.syntax.preserve_borrows && self.kind(0) == TokenType::Comment {
            leading.push(self.item()?);
            self.skip_newlines();
        }
        Ok(leading)
    }

    fn rust_array(&mut self, growable: bool) -> Parsed {
        self.skip_newlines();
        let mut elements = Vec::new();
        let mut closing = None;
        loop {
            let comments = self.rust_comments()?;
            if self.accept("]") {
                closing = (!comments.is_empty()).then_some(comments);
                break;
            }
            let mut first = self.expression()?;
            if !comments.is_empty() {
                first.set("leadingComments", comments);
            }
            self.skip_newlines();
            if elements.is_empty() && self.accept(";") {
                self.skip_newlines();
                let length = self.expression()?;
                self.skip_newlines();
                self.expect("]")?;
                // Numeric literals also work for emitters that need a fill loop.
                let literal = literal_array_length(&length).is_some();
                if !growable && (!first.is("Number") || !literal) {
                    if self.syntax.preserve_borrows {
                        return Ok(Node::new("RattleRepeat")
                            .with("fill", first)
                            .with("length", length));
                    }
                    return Err(GrammarError::syntax(
                        "Rust array repetition requires a numeric literal and a nonnegative literal length",
                        self.current().line,
                    ));
                }
                let length = if growable {
                    array_operand(length)
                } else {
                    length
                };
                return Ok(new_array(length, first)
                    .with_opt("growable", growable.then_some(true))
                    .with_opt(
                        "rattleFixed",
                        (!growable && self.syntax.preserve_borrows).then_some(true),
                    ));
            }
            elements.push(first);
            if !self.accept(",") {
                self.expect("]")?;
                break;
            }
            self.skip_newlines();
        }
        Ok(Node::new("ArrayLiteral")
            .with_opt("closingComments", closing)
            .with("elements", elements)
            .with_opt("growable", growable.then_some(true))
            .with_opt(
                "rattleFixed",
                (!growable && self.syntax.preserve_borrows).then_some(true),
            ))
    }

    fn named_constructor(&mut self, word: &str) -> Parsed<Option<Node>> {
        let named = self.kind(1) == TokenType::Name;
        if word == "new" && self.syntax.id == "csharp" && self.is_at("[", 1) && self.is_at("]", 2) {
            self.position += 3;
            self.expect("{")?;
            return self.array_literal("}").map(Some);
        }
        // Java, Groovy and D: new int[n], filled with zeros.
        if word == "new" && named && self.is_at("[", 2) {
            let element = self.value(1).to_owned();
            let real = source_type(&element).as_deref() == Some("real");
            self.position += 3;
            let (language, string_type) = if self.syntax.id == "java" {
                ("Java", "String")
            } else {
                ("C#", "string")
            };
            let typed = matches!(self.syntax.id, "java" | "csharp");
            if typed && self.accept("]") {
                if element != string_type && !matches!(element.as_str(), "int" | "long" | "double")
                {
                    return Err(GrammarError::syntax(
                        format!("Unsupported {language} array element type"),
                        self.current().line,
                    ));
                }
                self.expect("{")?;
                let array = self.array_literal("}")?;
                if array.nodes("elements").iter().any(|part| {
                    part.is("Boolean")
                        || (part.is("Text") && element != string_type)
                        || (part.is("Number")
                            && (element == string_type
                                || (matches!(element.as_str(), "int" | "long")
                                    && part.str("type") == Some("real"))))
                }) {
                    return Err(GrammarError::syntax(
                        format!("Incompatible {language} array literal"),
                        self.current().line,
                    ));
                }
                return Ok(Some(
                    array.with_opt("type", source_type(&format!("{element}[]"))),
                ));
            }
            let length = self.expression()?;
            self.expect("]")?;
            if self.syntax.id == "d" && element == "string" {
                return Ok(Some(
                    new_array(length, text("")).with("type", "array<text>"),
                ));
            }
            // Reference arrays contain null until every slot is filled.
            if typed && element == string_type {
                return Ok(Some(
                    new_array(length, Node::new("Null")).with("type", "array<text>"),
                ));
            }
            return Ok(Some(new_array(
                length,
                if real {
                    number(0.0).with("type", "real")
                } else {
                    number(0.0)
                },
            )));
        }
        // A Java constructor can use a fully qualified class name.
        if word == "new" && named {
            let mut next = 2;
            if self.syntax.id == "java" {
                // Leave anonymous classes to the callback reader.
                if self.is_at(")", 3) && self.is_at("{", 4) {
                    return Ok(None);
                }
                while self.is_at(".", next) && self.kind(next + 1) == TokenType::Name {
                    next += 2;
                }
            }
            if self.is_at("(", next) {
                self.position += 1;
                let mut class = self.next_value()?;
                for _ in 2..next {
                    class.push_str(&self.next_value()?);
                }
                return Ok(Some(name(format!("new {class}"))));
            }
        }
        // Rust: vec![a, b] and vec![v; n].
        if word == "vec!" && self.is_at("[", 1) {
            self.position += 2;
            return self.rust_array(true).map(Some);
        }
        // Kotlin primitive arrays and Array<String>(n) { v }.
        let strings = self.syntax.id == "kotlin"
            && word == "Array"
            && self.is_at("<", 1)
            && self.is_at("String", 2)
            && self.is_at(">", 3)
            && self.is_at("(", 4);
        if strings
            || (self.syntax.id == "kotlin"
                && matches!(word, "IntArray" | "LongArray" | "DoubleArray")
                && self.is_at("(", 1))
        {
            self.position += if strings { 5 } else { 2 };
            let length = self.expression()?;
            self.expect(")")?;
            self.expect("{")?;
            let fill = self.expression()?;
            self.expect("}")?;
            if strings && !kotlin_text_fill(&fill) {
                return Err(GrammarError::syntax(
                    "Expected a constant string initializer",
                    self.current().line,
                ));
            }
            return Ok(Some(new_array(length, fill)));
        }
        // Scala: Array.fill(n)(v).
        if word == "Array" && self.is_at(".", 1) && self.is_at("fill", 2) {
            self.position += 3;
            self.expect("(")?;
            let length = self.expression()?;
            self.expect(")")?;
            self.expect("(")?;
            let fill = self.expression()?;
            self.expect(")")?;
            return Ok(Some(new_array(length, fill)));
        }
        // C: sizeof a. D: cast(long) value.
        if word == "sizeof" {
            self.position += 1;
            let operand = if self.is("(")
                && (CAST_TYPES.contains(&self.value(1))
                    || (self.syntax.id == "cpp" && self.is_at("char", 1)))
                && self.is_at(")", 2)
            {
                let kind = self.value(1).to_owned();
                self.position += 3;
                name(&kind)
            } else {
                self.unary()?
            };
            return Ok(Some(Node::new("SizeOf").with("operand", operand)));
        }
        if word == "cast" && self.is_at("(", 1) && self.is_at(")", 3) {
            let real = self.is_at("double", 2) && self.syntax.id == "d";
            self.position += 4;
            let operand = self.unary()?;
            return Ok(Some(if real {
                Node::new("ToReal")
                    .with("operand", operand)
                    .with("type", "real")
            } else {
                operand
            }));
        }
        Ok(None)
    }

    /// C and C++: (int) value.
    fn cast(&mut self) -> Parsed<Option<Node>> {
        let cast_type = self.value(1);
        let cpp_char = self.syntax.id == "cpp" && cast_type == "char";
        let text_tokens = ["(", "const", "char", "*", "[", "]", ")", "{"];
        if matches!(self.syntax.id, "c" | "objc")
            && text_tokens
                .iter()
                .enumerate()
                .all(|(offset, word)| self.is_at(word, offset))
        {
            let line = self.peek(0).line;
            self.position += text_tokens.len();
            let elements = self.element_list("}")?;
            if elements.is_empty() || elements.iter().any(|e| !e.is("Text")) {
                return Err(GrammarError::syntax(
                    "C compound arrays require nonempty text literals",
                    line,
                ));
            }
            return Ok(Some(
                Node::new("ArrayLiteral")
                    .with("elements", elements)
                    .with("type", "array<text>"),
            ));
        }
        let wide =
            matches!(self.syntax.id, "c" | "objc") && cast_type == "long" && self.is_at("long", 2);
        let bracket = if wide { 3 } else { 2 };
        if self.family() == "c"
            && self.is("(")
            && (wide || matches!(cast_type, "int" | "double"))
            && self.is_at("[", bracket)
            && self.is_at("]", bracket + 1)
            && self.is_at(")", bracket + 2)
            && self.is_at("{", bracket + 3)
        {
            return self.c_compound_array(cast_type == "double", wide).map(Some);
        }
        if ["c", "objc"].contains(&self.family())
            && self.is("(")
            && cast_type == "unsigned"
            && self.is_at("char", 2)
            && self.is_at(")", 3)
        {
            self.position += 4;
            return Ok(Some(
                Node::new("CUnsignedCharCast").with("operand", self.unary()?),
            ));
        }
        if matches!(self.syntax.id, "c" | "objc")
            && ["(", "long", "long", ")", "("]
                .iter()
                .enumerate()
                .all(|(offset, word)| self.is_at(word, offset))
        {
            self.position += 4;
            return Ok(Some(self.unary()?.with("cWideCast", true)));
        }
        if self.is("(")
            && cast_type == "double"
            && self.is_at(")", 2)
            && matches!(self.syntax.id, "c" | "objc" | "cpp" | "java" | "csharp")
        {
            self.position += 3;
            return Ok(Some(
                Node::new("ToReal")
                    .with("operand", self.unary()?)
                    .with("type", "real"),
            ));
        }
        if self.is("(")
            && (CAST_TYPES.contains(&cast_type) || cpp_char)
            && self.is_at(")", 2)
            && ["c", "objc", "cpp"].contains(&self.family())
        {
            let cast_type = cast_type.to_owned();
            self.position += 3;
            let operand = self.unary()?;
            return Ok(Some(
                if cpp_char || operand.is("CppCharacter") || operand.is("CppIntegralCast") {
                    Node::new("CppIntegralCast")
                        .with("castType", cast_type)
                        .with("operand", operand)
                } else {
                    operand
                },
            ));
        }
        Ok(None)
    }

    fn c_compound_array(&mut self, real: bool, wide: bool) -> Parsed {
        let line = self.peek(0).line;
        self.position += if wide { 7 } else { 6 };
        let mut elements = self.element_list("}")?;
        let array = Node::new("ArrayLiteral");
        if real {
            if !c_real_elements(elements.iter()) {
                return Err(GrammarError::syntax(
                    "C compound arrays require independent real elements",
                    line,
                ));
            }
            return Ok(array.with("type", "array<real>").with("elements", elements));
        }
        if elements.is_empty()
            || elements.iter().any(|element| {
                !element.is("Number")
                    || element
                        .number("value")
                        .is_none_or(|value| !value.is_finite())
            })
        {
            return Err(GrammarError::syntax(
                "C compound arrays require nonempty numeric literals",
                line,
            ));
        }
        let bounds = if wide {
            -crate::meta::tree::MAX_SAFE_INTEGER..=crate::meta::tree::MAX_SAFE_INTEGER
        } else {
            f64::from(i32::MIN)..=f64::from(i32::MAX)
        };
        for element in &mut elements {
            let converted = element.number("value").unwrap_or_default().trunc();
            if !bounds.contains(&converted) {
                return Err(GrammarError::syntax(
                    "C compound array element is outside int range",
                    line,
                ));
            }
            *element = number(converted + 0.0);
        }
        Ok(array.with("elements", elements))
    }

    /// Perl: (a, b, c), and (v) x n for n copies of v.
    fn perl_list(&mut self, list_context: bool) -> Parsed {
        self.position += 1;
        let mut elements = self.element_list(")")?;
        if self.accept("x") {
            if elements.len() != 1 {
                return Err(GrammarError::syntax(
                    "Perl repetition needs a single fill value",
                    self.current().line,
                ));
            }
            let length = self.unary()?;
            return Ok(new_array(length, elements.remove(0)));
        }
        if elements.len() == 1 && !list_context {
            return Ok(elements.remove(0));
        }
        Ok(Node::new("ArrayLiteral").with("elements", elements))
    }

    pub(crate) fn unary(&mut self) -> Parsed {
        self.concrete_rule("unary", Self::concrete_unary)
    }

    fn concrete_unary(&mut self) -> Parsed {
        if let Some(value) = self.objc_prefix()? {
            return Ok(value);
        }
        // Lua: #a is the length of a.
        if self.syntax.id == "lua" && self.accept("#") {
            let array = self.unary()?;
            return Ok(Node::new("Length").with("array", array));
        }
        let value = self.plain_unary()?;
        // Rocq: negb (a =? b) is a != b.
        if self.syntax.id == "rocq" {
            return Ok(rocq_not_equal(value));
        }
        if self.syntax.family.unwrap_or(self.syntax.id) == "rust"
            && (self.syntax.id != "rattle" || value.flag("rustCharacter") == Some(true))
            && self.accept("as")
        {
            let target = self.expect_name()?;
            if value.flag("rustCharacter") == Some(true) {
                let point = u32::from(
                    value
                        .str("value")
                        .unwrap_or_default()
                        .chars()
                        .next()
                        .unwrap_or_default(),
                );
                // Narrowing an integer truncates the Unicode code point.
                let integer = match target.as_str() {
                    "u8" => f64::from(point as u8),
                    "u16" => f64::from(point as u16),
                    "i8" => f64::from(point as i8),
                    "i16" => f64::from(point as i16),
                    "u32" | "u64" | "u128" | "usize" | "i32" | "i64" | "i128" | "isize" => {
                        f64::from(point)
                    }
                    _ => {
                        return Err(GrammarError::syntax(
                            "Unsupported Rust character conversion",
                            self.current().line,
                        ));
                    }
                };
                return Ok(number(integer));
            }
            // Avoid dropping a named character conversion as a width-only cast.
            if !value.is("Number") && self.has_rust_characters {
                return Err(GrammarError::syntax(
                    "Unsupported Rust character conversion",
                    self.current().line,
                ));
            }
        }
        Ok(value)
    }

    // Casts bind after unary minus but before multiplication. Keep the
    // conversions used by the array adapter transparent.
    pub(super) fn rattle_casts(&mut self, mut value: Node) -> Parsed {
        while self.accept("as") {
            if self.accept("_") {
                value = Node::new("RattleInferredCast").with("operand", value);
                continue;
            }
            if let Some(kind) = crate::formal::rattle_contracts::cast_kind(
                self.value(0),
                self.value(1),
                self.rattle_native,
            )
            .or_else(|| {
                (self.syntax.rattle_aliases
                    && self.kind(0) == TokenType::Name
                    && crate::formal::rattle_contracts::cast_type(self.value(0)).is_none())
                .then_some("RattleNamedCast")
            }) {
                let end = if matches!(kind, "RattleNamedCast" | "RattleArrayCast") {
                    "singleCastType"
                } else {
                    "cast"
                };
                let annotation = crate::formal::rattle_contracts::type_annotation(self, end)?;
                value = Node::new(kind)
                    .with("operand", value)
                    .with("annotation", annotation);
                continue;
            }
            let target = self.expect_name()?;
            if target == "i64" && value.str("callee").is_some_and(|s| s.ends_with(".len")) {
                continue;
            }
            let Some(ty) = crate::formal::rattle_contracts::cast_type(&target) else {
                return Err(GrammarError::syntax(
                    "Unsupported Rattle conversion",
                    self.current().line,
                ));
            };
            value = Node::new("RattleNumericCast")
                .with("castType", target)
                .with("operand", value)
                .with("type", ty);
        }
        Ok(value)
    }

    /// Perl: my @name = (...).
    pub(crate) fn declaration(&mut self) -> Parsed {
        if self.syntax.id == "perl" && self.is_at("@", 1) && self.kind(2) == TokenType::Name {
            self.position += 2;
            let variable = self.expect_name()?;
            self.expect("=")?;
            let value = if self.is("(") {
                self.perl_list(true)?
            } else {
                self.expression()?
            };
            self.end_statement()?;
            return Ok(Node::new("Declaration")
                .with("name", variable)
                .with("type", "array")
                .with("value", value));
        }
        self.plain_declaration()
    }

    fn array_declaration_start(&self) -> Option<ArrayStart> {
        if self.syntax.id == "cpp"
            && ["std", "::", "vector", "<"]
                .iter()
                .enumerate()
                .all(|(offset, word)| self.is_at(word, offset))
        {
            if matches!(self.value(4), "int" | "double") && self.is_at(">", 5) {
                return Some(ArrayStart::Vector);
            }
            if ["std", "::", "int64_t", ">"]
                .iter()
                .enumerate()
                .all(|(i, word)| self.is_at(word, i + 4))
            {
                return Some(ArrayStart::WideVector);
            }
            if self.cpp_string_vector() {
                return Some(ArrayStart::TextVector);
            }
        }
        let c = ["c", "objc"].contains(&self.family());
        if c && self.is("const")
            && self.is_at("char", 1)
            && self.is_at("*", 2)
            && self.kind(3) == TokenType::Name
            && self.is_at("[", 4)
        {
            return Some(ArrayStart::Text);
        }
        if matches!(self.syntax.id, "c" | "objc")
            && self.is("long")
            && self.is_at("long", 1)
            && self.kind(2) == TokenType::Name
            && self.is_at("[", 3)
        {
            return Some(ArrayStart::Wide);
        }
        (c && (CAST_TYPES.contains(&self.value(0))
            || source_type(self.value(0)).as_deref() == Some("real"))
            && self.kind(1) == TokenType::Name
            && self.is_at("[", 2))
        .then_some(ArrayStart::C)
    }

    /// `std::vector<int> a(n, v);` is a declaration, not a prototype.
    pub(crate) fn announcement_length(&self) -> usize {
        if self.array_declaration_start().is_some() {
            return 0;
        }
        self.plain_announcement_length()
    }

    pub(crate) fn is_typed_declaration(&self) -> bool {
        self.array_declaration_start().is_some() || self.plain_is_typed_declaration()
    }

    pub(crate) fn typed_declaration(&mut self) -> Parsed {
        let Some(start) = self.array_declaration_start() else {
            return self.plain_typed_declaration();
        };
        let mut value;
        let variable;
        let mut bound = None;
        let element = self.value(if start == ArrayStart::Vector { 4 } else { 0 });
        let kind = if matches!(start, ArrayStart::Text | ArrayStart::TextVector) {
            "array<text>"
        } else if source_type(element).as_deref() == Some("real") {
            "array<real>"
        } else {
            "array"
        };
        if matches!(
            start,
            ArrayStart::Vector | ArrayStart::WideVector | ArrayStart::TextVector
        ) {
            self.position += if start != ArrayStart::Vector { 8 } else { 6 };
            variable = self.expect_name()?;
            if self.accept("(") {
                let length = self.expression()?;
                self.expect(",")?;
                let fill = self.expression()?;
                self.expect(")")?;
                value = Some(new_array(length, fill));
            } else if self.accept("{") {
                value = Some(self.array_literal("}")?);
            } else {
                value = Some(Node::new("ArrayLiteral").with("elements", Vec::<Node>::new()));
            }
        } else {
            self.position += match start {
                ArrayStart::Text => 3,
                ArrayStart::Wide => 2,
                _ => 1,
            };
            variable = self.expect_name()?;
            self.expect("[")?;
            bound = if self.is("]") {
                None
            } else {
                Some(self.expression()?)
            };
            self.expect("]")?;
            value = None;
        }
        if self.accept("=") {
            value = Some(self.expression()?);
        } else if let Some(length) = bound.take() {
            // int a[n]; holds no values until a loop fills it.
            let fill = if start == ArrayStart::Text {
                text("")
            } else {
                number(0.0)
            };
            value = Some(new_array(length, fill));
        }
        let line = self.current().line;
        self.end_statement()?;
        let declaration = Node::new("Declaration")
            .with("name", variable)
            .with("type", kind)
            .with_opt("value", value);
        match bound {
            Some(length) => c_array_initializer(declaration, length, line),
            None => Ok(declaration),
        }
    }

    pub(crate) fn simple_statement(&mut self) -> Parsed {
        if self.is_annotated_assignment() {
            return self.annotated_assignment();
        }
        match self.is_element_assignment() {
            Some(close) => self.element_assignment(close),
            None => self.plain_simple_statement(),
        }
    }

    /// name[index] = value, or name(index) = value where parentheses index.
    /// Returns the closing symbol of the index.
    pub(crate) fn is_element_assignment(&self) -> Option<&'static str> {
        // Native updates evaluate their target once and retain the written operator.
        if self.syntax.preserve_borrows || self.kind(0) != TokenType::Name {
            return None;
        }
        let (open, close) = if self.syntax.id == "matlab" && self.is_at("{", 1) {
            ("{", "}")
        } else if PARENTHESES_INDEX.contains(&self.syntax.id) {
            ("(", ")")
        } else {
            ("[", "]")
        };
        let start = if self.syntax.id == "perl" && self.is_at("->", 1) {
            2
        } else {
            1
        };
        if !self.is_at(open, start) {
            return None;
        }
        let mut depth = 0i64;
        let mut index = start;
        while self.kind(index) != TokenType::End {
            let value = self.value(index);
            if value == open {
                depth += 1;
            } else if value == close {
                depth -= 1;
            }
            if depth == 0 {
                if matches!(
                    self.syntax.id,
                    "go" | "javascript"
                        | "typescript"
                        | "c"
                        | "cpp"
                        | "objc"
                        | "java"
                        | "csharp"
                        | "d"
                        | "kotlin"
                        | "php"
                ) && matches!(self.value(index + 1), "++" | "--")
                    && self.peek(index).line == self.peek(index + 1).line
                {
                    return Some(close);
                }
                let assigned = ASSIGNMENT_SYMBOLS
                    .iter()
                    .copied()
                    .chain(self.syntax.assignment)
                    .any(|symbol| self.is_at(symbol, index + 1));
                return assigned.then_some(close);
            }
            index += 1;
        }
        None
    }

    pub(crate) fn element_assignment(&mut self, close: &str) -> Parsed {
        let php_variable = self.syntax.id == "php" && self.current().sigiled();
        let variable = self.next_value()?;
        if self.syntax.id == "perl" {
            self.accept("->");
        }
        self.position += 1;
        if php_variable && self.accept(close) {
            self.expect("=")?;
            let value = self.expression()?;
            self.end_statement()?;
            return Ok(Node::new("ArrayAppend")
                .with("array", name(variable))
                .with("value", value));
        }
        let written = self.expression()?;
        self.expect(close)?;
        let index = offset(array_operand(written), -self.syntax.array_base);
        let symbol = self.next_value()?;
        let (assignment, mut value) = match symbol.as_str() {
            "++" => ("+=", update_value(&index, self.current().line)?),
            "--" => ("-=", update_value(&index, self.current().line)?),
            other => (other, self.expression()?),
        };
        if let Some(operator) = compound_meaning(assignment) {
            value = Node::new("Binary")
                .with("operator", operator)
                .with(
                    "left",
                    Node::new("Index")
                        .with("array", name(variable.clone()))
                        .with("index", index.clone()),
                )
                .with("right", value);
        } else if symbol != "=" && Some(symbol.as_str()) != self.syntax.assignment {
            return Err(GrammarError::syntax(
                format!("Unsupported element assignment \"{symbol}\""),
                self.current().line,
            ));
        }
        self.end_statement()?;
        Ok(Node::new("IndexAssignment")
            .with("name", variable)
            .with("index", index)
            .with("value", value))
    }
}

impl Parser {
    // Array(n) has holes, but keys() visits every index. Bound the total
    // expansion so a short source cannot force allocation of a large tree.
    fn spread_indices(&mut self) -> Parsed {
        let line = self.current().line;
        self.expect("Array")?;
        self.expect("(")?;
        let size = self.next()?;
        for token in [")", ".", "keys", "(", ")", "]"] {
            self.expect(token)?;
        }
        let count = size.value.parse::<usize>().ok().filter(|n| {
            size.kind == TokenType::Number
                && n.to_string() == size.value
                && *n <= 1024 - self.expanded_indices
        });
        let shadowed = self.tokens.iter().enumerate().any(|(i, token)| {
            token.kind == TokenType::Name
                && token.value == "Array"
                && (self.tokens.get(i + 1).is_none_or(|t| t.value != "(")
                    || (i > 0 && self.tokens[i - 1].value == "function"))
        });
        let Some(count) = count.filter(|_| !shadowed) else {
            return Err(GrammarError::syntax(
                "Expected unshadowed Array with a bounded literal length",
                line,
            ));
        };
        self.expanded_indices += count;
        let elements = (0..count).map(|i| number(i as f64)).collect::<Vec<_>>();
        Ok(Node::new("ArrayLiteral").with("elements", elements))
    }
}
