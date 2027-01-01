//! How the shared emitter writes arrays of integers in each language: the
//! literal, the array of n equal values, an element, the length, the type
//! and, where an array is declared differently from other values (C and C++),
//! the declaration. Languages without a filled array constructor get
//! the array and a fill loop from `expand_array_fills` (arrays.rs) instead,
//! and languages that count from 1 add 1 to every index here.
//!
//! Small C arrays expose their length through sizeof. The storage and
//! length passes carry counts for heap buffers and array parameters.

use super::arrays::{c_real_elements, go_fill_function, kotlin_text_fill, offset};
use super::dialects::rust::array_text;
use super::emitter::{Emitter, Result, field};
use super::numbers::{real_number_text, real_value};
use crate::meta::{GrammarError, Node};

/// An array literal of the written elements.
fn literal(id: &str, version: Option<&str>, elements: &str, real: bool) -> Option<String> {
    // The [...] spelling of an array came with PHP 5.4.
    if (id, version) == ("php", Some("5")) {
        return Some(format!("array({elements})"));
    }
    Some(match id {
        "blood" | "javascript" | "typescript" | "python" | "ruby" | "crystal" | "elixir"
        | "php" | "swift" | "dart" | "julia" | "groovy" | "d" | "pascal" | "fortran" | "matlab"
        | "gml" => {
            format!("[{elements}]")
        }
        "lua" | "c" | "cpp" | "csharp" | "java" | "vb" => format!("{{{elements}}}"),
        "go" if real => format!("[]float64{{{elements}}}"),
        "go" => format!("[]int{{{elements}}}"),
        "rust" => format!("vec![{elements}]"),
        "kova" if elements.is_empty() => {
            let ty = if real { "f64" } else { "i64" };
            format!("List<{ty}>.new()")
        }
        "kova" if real => format!("List<f64>.from([{elements}])"),
        "kova" => format!("List<i64>.from([{elements}])"),
        "kotlin" if real => format!("doubleArrayOf({elements})"),
        "kotlin" => format!("intArrayOf({elements})"),
        "perl" => format!("[{elements}]"),
        "scala" => format!("Array({elements})"),
        "r" => format!("c({elements})"),
        "nim" => format!("@[{elements}]"),
        "zig" if elements.is_empty() => ".{}".into(),
        "zig" => format!(".{{ {elements} }}"),
        _ => return None,
    })
}

/// The array of `length` values `fill`, both written.
fn create(id: &str, version: Option<&str>, length: &str, fill: &str, real: bool) -> Option<String> {
    // Array.prototype.fill is ES6: the array is created, then filled by a
    // loop.
    if (id, version) == ("javascript", Some("es5")) {
        return Some(format!("new Array({length})"));
    }
    if (id, version) == ("swift", Some("1")) {
        let element = if real { "Double" } else { "Int" };
        return Some(format!(
            "[{element}](count: {length}, repeatedValue: {fill})"
        ));
    }
    if real {
        match id {
            "csharp" | "java" | "d" => return Some(format!("new double[{length}]")),
            "go" => return Some(format!("make([]float64, {length})")),
            "kotlin" => return Some(format!("DoubleArray({length}) {{ {fill} }}")),
            "swift" => return Some(format!("[Double](repeating: {fill}, count: {length})")),
            _ => {}
        }
    }
    Some(match id {
        "javascript" | "typescript" => format!("new Array({length}).fill({fill})"),
        "python" | "groovy" => format!("[{fill}] * {length}"),
        "blood" if !length.bytes().all(|c| c.is_ascii_digit()) => {
            format!("Vec.filled(({length}).to_u64(), {fill})")
        }
        "blood" => format!("Vec.filled({length}, {fill})"),
        "kova" if real => format!("List<f64>.filled(usize({length}), {fill})"),
        "kova" => format!("List<i64>.filled(usize({length}), {fill})"),
        "elixir" => format!("List.duplicate({fill}, {length})"),
        "ruby" | "crystal" => format!("Array.new({length}, {fill})"),
        "php" => format!("array_fill(0, {length}, {fill})"),
        "csharp" | "java" => format!("new int[{length}]"),
        "go" => format!("make([]int, {length})"),
        "rust" => format!("vec![{fill}; {length} as usize]"),
        "kotlin" => format!("IntArray({length}) {{ {fill} }}"),
        "swift" => format!("[Int](repeating: {fill}, count: {length})"),
        "perl" => format!("[({fill}) x {length}]"),
        "dart" => format!("List.filled({length}, {fill}, growable: true)"),
        "scala" => format!("Array.fill({length}.toInt)({fill})"),
        "julia" => format!("fill({fill}, {length})"),
        "r" => format!("rep({fill}, {length})"),
        "nim" => format!("newSeqWith({length}, {fill})"),
        "d" => format!("new long[{length}]"),
        "fortran" => format!("spread({fill}, 1, {length})"),
        "matlab" => format!("repmat({fill}, 1, {length})"),
        "gml" => format!("array_create({length}, {fill})"),
        _ => return None,
    })
}

/// The binding of a created array that is an operation: `[0] * n`.
fn create_parent(id: &str) -> Option<f64> {
    matches!(id, "python" | "groovy").then_some(7.0)
}

/// The binding the length takes inside a conversion: `n as usize`.
fn conversion_parent(id: &str) -> Option<f64> {
    matches!(id, "rust" | "scala").then_some(8.0)
}

/// The conversion of a written index to the language's index type.
fn converted_index(id: &str, index: &str) -> Option<String> {
    match id {
        "rust" => Some(format!("{index} as usize")),
        "blood" => Some(format!("({index}).to_u64()")),
        "kova" => Some(format!("usize({index})")),
        "scala" => Some(format!("{index}.toInt")),
        "zig" => Some(format!("@intCast({index})")),
        _ => None,
    }
}

/// The length of the written array, binding like a unary operation or
/// tighter unless `loose` says it needs parentheses as an operand.
fn length(id: &str, array: &str) -> String {
    match id {
        "python" | "go" => format!("len({array})"),
        "lua" => format!("#{array}"),
        "php" => format!("count({array})"),
        "c" => format!("(int) (sizeof {array} / sizeof {array}[0])"),
        "cpp" => format!("(int) {array}.size()"),
        "csharp" | "vb" => format!("{array}.Length"),
        "rust" => format!("{array}.len() as i64"),
        "blood" => format!("{array}.len().to_i64()"),
        "kova" => format!("i64({array}.len())"),
        "kotlin" | "crystal" => format!("{array}.size"),
        "swift" => format!("{array}.count"),
        "perl" => format!("scalar(@{{{array}}})"),
        "julia" | "r" | "elixir" => format!("length({array})"),
        "groovy" => format!("{array}.size()"),
        "nim" => format!("{array}.len"),
        "d" => format!("cast(long) {array}.length"),
        "pascal" => format!("Length({array})"),
        "bash" => format!("${{#{array}[@]}}"),
        "ada" => format!("{array}'Length"),
        "zig" => format!("@as(i64, @intCast({array}.len))"),
        "fortran" => format!("size({array}, kind=8)"),
        "matlab" => format!("numel({array})"),
        "gml" => format!("array_length({array})"),
        _ => format!("{array}.length"),
    }
}

fn loose(id: &str) -> bool {
    matches!(id, "c" | "cpp" | "rust" | "d")
}

/// The symbols around an index.
fn brackets(id: &str) -> (&'static str, &'static str) {
    match id {
        "scala" | "vb" | "fortran" | "matlab" => ("(", ")"),
        "ada" => (" (", ")"),
        "perl" => ("->[", "]"),
        _ => ("[", "]"),
    }
}

/// The type of an array where a declaration or signature names it.
fn array_type(id: &str, real: bool) -> Option<&'static str> {
    if real {
        return Some(match id {
            "typescript" => "number[]",
            "cpp" => "std::vector<double>",
            "csharp" | "java" | "d" => "double[]",
            "go" => "[]float64",
            "rust" => "Vec<f64>",
            "kotlin" => "DoubleArray",
            "swift" => "[Double]",
            "dart" => "List<double>",
            "scala" => "Array[Double]",
            "groovy" => "List<Double>",
            "nim" => "seq[float]",
            "pascal" => "array of Double",
            "vb" => "Double()",
            "lean" => "Array Float",
            "rocq" => "list float",
            _ => return None,
        });
    }
    Some(match id {
        "typescript" => "number[]",
        "cpp" => "std::vector<int>",
        "csharp" | "java" => "int[]",
        "go" => "[]int",
        "rust" => "Vec<i64>",
        "kotlin" => "IntArray",
        "swift" => "[Int]",
        "dart" => "List<int>",
        "scala" => "Array[Long]",
        "groovy" => "List<Long>",
        "nim" => "seq[int]",
        "d" => "long[]",
        "pascal" => "array of Int64",
        "vb" => "Long()",
        "lean" => "Array Int",
        "rocq" => "list Z",
        _ => return None,
    })
}

/// Languages that declare an array whose elements change like a variable
/// that changes: `let mut`, `var`.
const MUTABLE_CONTAINERS: [&str; 3] = ["rust", "swift", "nim"];

/// Whether a declaration declares an array.
pub(crate) fn is_array_declaration(statement: &Node) -> bool {
    statement.is("Declaration")
        && (statement.flag("fileBuffer") == Some(true)
            || matches!(statement.str("type"), Some("array" | "array<real>"))
            || statement
                .node("value")
                .is_some_and(|value| value.is("ArrayLiteral") || value.is("NewArray")))
}

/// Languages written with another language's tables that spell arrays
/// their own way.
const OWN_ARRAYS: [&str; 2] = ["gml", "crystal"];

impl Emitter {
    /// The language whose array spellings this one uses: its own, or those
    /// of its family.
    fn array_id(&self) -> &'static str {
        if OWN_ARRAYS.contains(&self.syntax.id) {
            self.syntax.id
        } else {
            self.id()
        }
    }

    /// The array type of the language, or `None` where arrays have no
    /// written type.
    pub(crate) fn array_type_name(&mut self, kind: &str) -> Option<String> {
        let written = match (kind, self.id()) {
            ("array", "cpp")
                if self
                    .syntax
                    .types
                    .is_some_and(|t| t.integer == "std::int64_t") =>
            {
                "std::vector<std::int64_t>"
            }
            ("array", "java" | "csharp")
                if self.syntax.types.is_some_and(|t| t.integer == "long") =>
            {
                "long[]"
            }
            ("array", "kotlin") if self.syntax.number_suffix == Some("L") => "LongArray",
            ("array", id) => array_type(id, false)?,
            ("array<real>", id) => array_type(id, true)?,
            ("array<text>", "cpp") => {
                self.uses.insert("string");
                "std::vector<std::string>"
            }
            ("array<text>", "java") => "String[]",
            ("array<text>", "go") => "[]string",
            ("array<text>", "rust") => "Vec<String>",
            ("array<text>", "kotlin") => "Array<String>",
            ("array<text>", "csharp" | "d") => "string[]",
            ("array<text>", "scala") => "Array[String]",
            ("array<text>", "dart" | "groovy") => "List<String>",
            ("array<text>", "nim") => "seq[string]",
            ("array<text>", "zig") => "[]const []const u8",
            ("array<text>", "vb") => "String()",
            ("array<text>", "pascal") => "array of UTF8String",
            ("array<text>", "swift") => "[String]",
            ("array<text>", "lean") => "Array String",
            ("array<text>", "rocq") => "list string",
            _ => return None,
        };
        if self.id() == "cpp" {
            self.uses.insert("vector");
        }
        Some(written.to_owned())
    }

    /// The array expressions, or `None` for any other expression.
    pub(crate) fn array_expression(
        &mut self,
        expression: &Node,
        parent: f64,
    ) -> Option<Result<String>> {
        Some(match expression.kind.as_str() {
            "ArrayLiteral" => self.array_literal(expression),
            "NewArray" => self.new_array(expression, parent),
            "Index" => self.indexed(expression),
            "Length" => self.length_of(expression, parent),
            _ => return None,
        })
    }

    pub(crate) fn array_value(&mut self, value: &Node, real: bool) -> Result<String> {
        // Keep small literals in the same element type as [] of Int64.
        if self.array_id() == "crystal" && !real && value.str("type") == Some("integer") {
            let written = self.expression(value)?;
            if value.is("Number") && written.ends_with("_i64") {
                return Ok(written);
            }
            let digits = written.strip_prefix('-').unwrap_or(&written);
            if !digits.is_empty() && digits.bytes().all(|c| c.is_ascii_digit()) {
                return Ok(format!("{written}_i64"));
            }
            return Ok(format!("Int64.new({written})"));
        }
        if self.id() == "python"
            && value.is("Number")
            && value.origin.as_ref().is_some_and(|o| o.python_integer)
        {
            return self.expression(&value.clone().with("type", "integer"));
        }
        if real
            && value.is("Number")
            && matches!(
                self.id(),
                "javascript" | "typescript" | "lua" | "matlab" | "gml"
            )
        {
            return Ok(real_number_text(value));
        }
        let converted = real
            .then(|| real_value(value, "real", &self.syntax))
            .flatten();
        self.expression(converted.as_ref().unwrap_or(value))
    }

    fn stored_element(&mut self, element: &Node, kind: Option<&str>) -> Result<String> {
        if self.id() == "rust" && kind == Some("text") {
            let value = array_text(self, element);
            return self.expression(&value);
        }
        self.array_value(element, kind == Some("real"))
    }

    pub(super) fn array_element_value(&mut self, array: &Node, element: &Node) -> Result<String> {
        let kind = match array.str("type") {
            Some("array<text>") => Some("text"),
            Some("array<real>") => Some("real"),
            _ => None,
        };
        self.stored_element(element, kind)
    }

    fn array_literal(&mut self, expression: &Node) -> Result<String> {
        let real = expression.str("type") == Some("array<real>");
        let text = expression.str("type") == Some("array<text>");
        let written = expression
            .nodes("elements")
            .iter()
            .map(|element| self.array_element_value(expression, element))
            .collect::<Result<Vec<_>>>()?
            .join(", ");
        if self.array_id() == "crystal" && written.is_empty() {
            let element = if text {
                "String"
            } else if real {
                "Float64"
            } else {
                "Int64"
            };
            return Ok(format!("[] of {element}"));
        }
        if text && self.id() == "kova" {
            return Ok(if written.is_empty() {
                "List<String>.new()".to_owned()
            } else {
                format!("List<String>.from([{written}])")
            });
        }
        if text && self.id() == "matlab" {
            return Ok(format!("{{{written}}}"));
        }
        if self.id() == "kotlin" {
            if text {
                return Ok(format!("arrayOf({written})"));
            }
            if !real && self.syntax.number_suffix == Some("L") {
                return Ok(format!("longArrayOf({written})"));
            }
        }
        if text && self.id() == "go" {
            return Ok(format!("[]string{{{written}}}"));
        }
        literal(self.array_id(), self.syntax.version, &written, real).ok_or_else(|| {
            GrammarError::new(format!("{} cannot write an array literal", self.syntax.id))
        })
    }

    pub(crate) fn array_call_argument(&mut self, argument: &Node) -> Result<String> {
        if self.id() == "swift"
            && matches!(
                argument.str("passing"),
                Some("mutable-reference" | "reborrow")
            )
        {
            return Ok(format!("&{}", self.expression(argument)?));
        }
        // Bare braces only work as a declaration initializer in Java and C#.
        if matches!(self.id(), "java" | "csharp") && argument.is("ArrayLiteral") {
            let array_type = self.type_name(argument.str("type").unwrap_or("array"));
            return Ok(format!("new {array_type}{}", self.expression(argument)?));
        }
        if self.id() == "c" && argument.is("ArrayLiteral") {
            let real = argument.str("type") == Some("array<real>");
            let elements = argument.nodes("elements");
            if argument.str("type") == Some("array<text>") {
                if elements.is_empty() || elements.iter().any(|e| !e.is("Text")) {
                    return Err(GrammarError::new(
                        "C compound arrays require nonempty text literals",
                    ));
                }
                return Ok(format!("(const char *[]){}", self.expression(argument)?));
            }
            if real {
                if !c_real_elements(elements.iter().copied())
                    || elements
                        .iter()
                        .any(|e| !e.is("Number") && e.str("type") != Some("real"))
                {
                    return Err(GrammarError::new(
                        "C compound arrays require independent real elements",
                    ));
                }
                return Ok(format!("(double[]){}", self.expression(argument)?));
            }
            let element_type = self.type_name("integer");
            let bounds = if element_type == "long long" {
                -crate::meta::tree::MAX_SAFE_INTEGER..=crate::meta::tree::MAX_SAFE_INTEGER
            } else {
                f64::from(i32::MIN)..=f64::from(i32::MAX)
            };
            if elements.is_empty()
                || elements.iter().any(|element| {
                    !element.is("Number")
                        || element.str("type") != Some("integer")
                        || element
                            .number("value")
                            .is_none_or(|value| value.fract() != 0.0 || !bounds.contains(&value))
                })
            {
                return Err(GrammarError::new(
                    "C compound arrays require nonempty numeric literals",
                ));
            }
            return Ok(format!("({element_type}[]){}", self.expression(argument)?));
        }
        self.expression(argument)
    }

    fn new_array(&mut self, expression: &Node, parent: f64) -> Result<String> {
        let id = self.array_id();
        let version = self.syntax.version;
        let real = expression.str("type") == Some("array<real>");
        if create(id, version, "", "", real).is_none() {
            return Err(GrammarError::new(format!(
                "{} cannot write a filled array",
                self.syntax.id
            )));
        }
        if id == "nim" {
            self.uses.insert("sequtils");
        }
        let binding = if id == "perl" {
            7.0
        } else {
            conversion_parent(id).or(create_parent(id)).unwrap_or(0.0)
        };
        let length = self.expression_in(field(expression, "length")?, binding)?;
        if id == "go" {
            let fill = field(expression, "fill")?;
            let zero = fill.is_number(0.0) || (fill.is("Text") && fill.str("value") == Some(""));
            if !zero {
                let element = match expression.str("type") {
                    Some("array<real>") => "float64",
                    Some("array<text>") => "string",
                    _ => "int",
                };
                let helper = go_fill_function(element);
                let value = self.array_value(fill, real)?;
                return Ok(format!("{helper}({length}, {value})"));
            }
        }
        if matches!(id, "java" | "csharp")
            && !real
            && expression.str("type") != Some("array<text>")
            && self.syntax.types.is_some_and(|t| t.integer == "long")
        {
            return Ok(format!("new long[{length}]"));
        }
        let fill = if expression.str("type") == Some("array<text>") {
            if matches!(id, "java" | "csharp") {
                if !field(expression, "fill")?.is("Null") {
                    return Err(GrammarError::new(format!(
                        "{} needs a declaration to fill a text array",
                        self.syntax.label
                    )));
                }
                return Ok(format!("new {}[{length}]", self.type_name("text")));
            }
            if id == "kotlin" {
                let fill = field(expression, "fill")?;
                if !kotlin_text_fill(fill) {
                    return Err(GrammarError::new("Expected a constant string initializer"));
                }
                let value = self.stored_element(fill, Some("text"))?;
                return Ok(format!("Array<String>({length}) {{ {value} }}"));
            }
            if matches!(id, "go" | "d") {
                let fill = field(expression, "fill")?;
                if !fill.is("Text") || fill.str("value") != Some("") {
                    return Err(GrammarError::new(format!(
                        "{} needs a declaration to fill nonempty strings",
                        self.syntax.label
                    )));
                }
                if id == "d" {
                    return Ok(format!("new string[{length}]"));
                }
                return Ok(format!("make([]string, {length})"));
            }
            self.stored_element(field(expression, "fill")?, Some("text"))?
        } else {
            self.array_value(field(expression, "fill")?, real)?
        };
        if id == "swift" && expression.str("type") == Some("array<text>") {
            return Ok(if version == Some("1") {
                format!("[String](count: {length}, repeatedValue: {fill})")
            } else {
                format!("[String](repeating: {fill}, count: {length})")
            });
        }
        if id == "matlab" && expression.str("type") == Some("array<text>") {
            return Ok(format!("repmat({{{fill}}}, 1, {length})"));
        }
        if id == "kova" && expression.str("type") == Some("array<text>") {
            return Ok(format!("List<String>.filled(usize({length}), {fill})"));
        }
        if id == "kotlin" && !real && self.syntax.number_suffix == Some("L") {
            return Ok(format!("LongArray({length}) {{ {fill} }}"));
        }
        let result = create(id, version, &length, &fill, real).unwrap_or_default();
        Ok(if create_parent(id).is_some() && parent > 6.0 {
            format!("({result})")
        } else {
            result
        })
    }

    /// The written index of an element: counted from 1 where arrays start
    /// at 1.
    fn written_index(&mut self, index: &Node) -> Result<String> {
        let id = self.id();
        let shifted = offset(index.clone(), self.syntax.array_base);
        let written = self.expression_in(&shifted, conversion_parent(id).unwrap_or(0.0))?;
        // A number needs no conversion: a[0], not a[0 as usize].
        if shifted.is("Number") {
            return Ok(written);
        }
        Ok(converted_index(id, &written).unwrap_or(written))
    }

    pub(crate) fn element(&mut self, array: &str, index: &Node) -> Result<String> {
        let (open, close) = brackets(self.id());
        let written = self.written_index(index)?;
        if self.id() == "elixir" {
            return Ok(format!("Enum.fetch!({array}, {written})"));
        }
        Ok(format!("{}{open}{written}{close}", self.variable(array)))
    }

    fn indexed(&mut self, expression: &Node) -> Result<String> {
        let receiver = field(expression, "array")?;
        if crate::formal::arrays::computed_array(&receiver.kind) {
            let target = self.expression(receiver)?;
            let index = self.written_index(field(expression, "index")?)?;
            let (open, close) = brackets(self.id());
            return Ok(if self.id() == "elixir" {
                format!("Enum.fetch!({target}, {index})")
            } else {
                format!("{target}{open}{index}{close}")
            });
        }
        let array = receiver.str("name").unwrap_or_default();
        // A cell subscript returns the text, while parentheses retain the cell.
        if self.id() == "matlab" && receiver.str("type") == Some("array<text>") {
            let index = self.written_index(field(expression, "index")?)?;
            return Ok(format!("{}{{{index}}}", self.variable(array)));
        }
        if self.id() == "r"
            && expression.str("type") == Some("text")
            && self.uses.contains("input-lines")
        {
            let index = self.written_index(field(expression, "index")?)?;
            return Ok(format!("{}[[{index}]]", self.variable(array)));
        }
        self.element(array, field(expression, "index")?)
    }

    fn length_of(&mut self, expression: &Node, parent: f64) -> Result<String> {
        let array = field(expression, "array")?.str("name").unwrap_or_default();
        let id = self.array_id();
        let owner = self.variable(array);
        let result = if self.python_names.contains("len") {
            format!("{owner}.__len__()")
        } else {
            length(id, &owner)
        };
        if id == "kotlin" && self.syntax.number_suffix == Some("L") {
            return Ok(format!("{result}.toLong()"));
        }
        Ok(if loose(id) && parent > 7.0 {
            format!("({result})")
        } else {
            result
        })
    }

    /// Element assignments and array declarations, or `None` for any other
    /// statement.
    pub(crate) fn array_statement(&mut self, statement: &Node) -> Option<Result<()>> {
        let line = if statement.is("IndexAssignment") {
            self.index_assignment(statement)
        } else if is_array_declaration(statement)
            // A returned text array can need a mutable binding even without a literal.
            || (statement.is("Declaration")
                && statement.str("type") == Some("array<text>")
                && statement.flag("elementsAssigned") == Some(true)
                && matches!(self.id(), "swift" | "nim"))
        {
            self.array_declaration(statement)
        } else {
            return None;
        };
        Some(line.map(|line| self.line(&line)))
    }

    pub(crate) fn index_assignment(&mut self, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        if self.id() == "matlab"
            && statement.str("type").or_else(|| value.str("type")) == Some("text")
        {
            let name = self.variable(statement.str("name").unwrap_or_default());
            let index = self.written_index(field(statement, "index")?)?;
            let value = self.expression(value)?;
            return Ok(format!("{name}{{{index}}} = {value};"));
        }
        if self.id() == "elixir" {
            let name = statement.str("name").unwrap_or_default();
            let index = self.written_index(field(statement, "index")?)?;
            let value = self.expression(field(statement, "value")?)?;
            return Ok(format!(
                "{name} = List.replace_at({name}, {index}, {value})"
            ));
        }
        let operator = self.syntax.assignment.unwrap_or("=");
        let element = self.element(
            statement.str("name").unwrap_or_default(),
            field(statement, "index")?,
        )?;
        let mut stored = self.stored_element(value, statement.str("type"))?;
        if matches!(self.id(), "blood" | "kova")
            && value.is("Index")
            && statement.str("type").or_else(|| value.str("type")) == Some("text")
        {
            stored.push_str(".clone()");
        }
        Ok(format!(
            "{element} {operator} {stored}{}",
            self.terminator()
        ))
    }

    fn array_declaration(&mut self, statement: &Node) -> Result<String> {
        let name = statement.str("name").unwrap_or_default();
        let value = field(statement, "value")?;
        let created = value.is("NewArray");
        let real = statement.str("type") == Some("array<real>");
        let kind = statement
            .str("type")
            .filter(|kind| matches!(*kind, "array<text>" | "array<real>"))
            .unwrap_or("array");
        let element = if kind == "array<text>" {
            self.type_name("text")
        } else if real {
            self.type_name("real")
        } else {
            self.type_name("integer")
        };
        let mutable = statement.flag("mutable").unwrap_or(false);
        let changes = mutable || statement.flag("elementsAssigned").unwrap_or(false);
        if matches!(self.id(), "swift" | "nim")
            && changes
            && value.is("ArrayLiteral")
            && value.nodes("elements").is_empty()
        {
            return Ok(format!(
                "var {name}: {} = {}",
                self.type_name(kind),
                self.expression(value)?
            ));
        }
        match self.id() {
            "c" if statement.flag("fileBuffer") == Some(true) => {
                let buffer = if kind == "array<text>" {
                    "ut_file_lines"
                } else {
                    "ut_file_bytes"
                };
                return Ok(format!("{buffer} {name} = {};", self.expression(value)?));
            }
            "c" if created => {
                let length = self.expression(field(value, "length")?)?;
                return Ok(format!("{element} {name}[{length}];"));
            }
            "c" => return Ok(format!("{element} {name}[] = {};", self.expression(value)?)),
            "cpp" if created => {
                self.uses.insert("vector");
                let length = self.expression(field(value, "length")?)?;
                let fill = self.expression(field(value, "fill")?)?;
                return Ok(format!(
                    "{} {name}({length}, {fill});",
                    self.type_name(kind)
                ));
            }
            // Pascal hoists locals out of loops. SetLength alone preserves old elements.
            "pascal" if created => {
                let length = self.expression(field(value, "length")?)?;
                return Ok(format!("{name} := nil; SetLength({name}, {length});"));
            }
            // The bound in a VB declaration is the last index, inclusive.
            "vb" if created => {
                let last = offset(field(value, "length")?.clone(), -1);
                let last = self.expression(&last)?;
                return Ok(format!("Dim {name}({last}) As {element}"));
            }
            "rust" => {
                if self.syntax.id == "rattle" && value.flag("rattleFixed") == Some(true) {
                    return Ok(format!(
                        "let {}{name} = {};",
                        if changes { "mut " } else { "" },
                        self.expression(value)?
                    ));
                }
                return Ok(format!(
                    "let {}{name}: {} = {};",
                    if changes { "mut " } else { "" },
                    self.type_name(kind),
                    self.expression(value)?
                ));
            }
            _ => {}
        }
        let declared = statement.clone().with("type", kind).with(
            "mutable",
            mutable || (changes && MUTABLE_CONTAINERS.contains(&self.id())),
        );
        self.declaration(&declared)
    }

    /// The prelude lines arrays need: `#include <vector>` after the other
    /// includes, `import std/sequtils` after the other imports.
    pub(crate) fn array_prelude(&self, lines: &mut Vec<String>) {
        let extra: [(&str, &str, &[&str]); 3] = [
            ("cstdint", "#include <cstdint>", &["#include ", "#import "]),
            ("vector", "#include <vector>", &["#include ", "#import "]),
            ("sequtils", "import std/sequtils", &["import "]),
        ];
        for (used, line, starts) in extra {
            if !self.uses.contains(used) || lines.iter().any(|written| written == line) {
                continue;
            }
            let last = lines
                .iter()
                .rposition(|written| starts.iter().any(|start| written.starts_with(start)));
            match last {
                Some(last) => lines.insert(last + 1, line.to_owned()),
                None => {
                    lines.insert(0, String::new());
                    lines.insert(0, line.to_owned());
                }
            }
        }
    }
}
