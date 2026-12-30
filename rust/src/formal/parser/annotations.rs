//! Declaration annotations stay separate from parameter types.
use super::{Parsed, Parser, source_type};
use crate::formal::lexer::{TokenType, tokenize};
use crate::meta::{GrammarError, Node, walk};

pub(super) fn type_depth(value: &str) -> i64 {
    match value {
        "<" | "[" => 1,
        ">" | "]" => -1,
        "<<" => 2,
        ">>" => -2,
        _ => 0,
    }
}

impl Parser {
    pub(super) fn reject_c_array_parameter_size(
        &self,
        parameters: &[Node],
        body: &Node,
    ) -> Parsed<()> {
        if self.syntax.family.unwrap_or(self.syntax.id) != "c" {
            return Ok(());
        }
        let mut measures_pointer = false;
        if parameters.iter().any(|parameter| {
            parameter
                .str("type")
                .is_some_and(|kind| kind.starts_with("array"))
        }) {
            walk(body, |current| {
                if current.is("SizeOf")
                    && let Some(operand) = current.node("operand").filter(|item| item.is("Name"))
                {
                    measures_pointer |= parameters.iter().any(|parameter| {
                        parameter.str("name") == operand.str("name")
                            && parameter
                                .str("type")
                                .is_some_and(|kind| kind.starts_with("array"))
                    });
                }
            });
        }
        if measures_pointer {
            return Err(GrammarError::new(
                "sizeof on a C array parameter measures a pointer",
            ));
        }
        Ok(())
    }

    pub(crate) fn annotations(&mut self) -> Parsed<Vec<Node>> {
        let mut annotations = Vec::new();
        while ["java", "kotlin", "python"].contains(&self.syntax.id) && self.accept("@") {
            annotations.push(Node::new("Annotation").with("expression", self.postfix()?));
            self.skip_newlines();
        }
        Ok(annotations)
    }

    pub(crate) fn prefix_parameter(&mut self) -> Parsed {
        self.skip_newlines();
        let annotations = self.annotations()?;
        let mut words = Vec::new();
        let mut depth = 0i64;
        while depth > 0 || (!self.is(",") && !self.is(")")) {
            depth += match (self.syntax.id, self.value(0)) {
                ("c" | "d" | "dart", "(") => 1,
                ("c" | "d" | "dart", ")") => -1,
                (_, value) => type_depth(value),
            };
            if self.kind(0) == TokenType::Newline {
                self.position += 1;
            } else {
                words.push(self.next_value()?);
            }
        }
        if self.syntax.id == "c" && words.iter().any(|token| token == "(") {
            return function_pointer(&words)
                .ok_or_else(|| GrammarError::new("Unsupported C callback parameter"));
        }
        if self.syntax.family.unwrap_or(self.syntax.id) == "c"
            && let [element @ .., name, open, close] = words.as_slice()
            && open == "["
            && close == "]"
        {
            let element = element.join(" ");
            let kind = match element.as_str() {
                "const char *" if matches!(self.syntax.id, "c" | "objc") => Some("array<text>"),
                "int"
                | "const int"
                | "int const"
                | "const int const"
                | "long long"
                | "const long long"
                | "long long const"
                | "const long long const" => Some("array"),
                "double" | "const double" | "double const" | "const double const" => {
                    Some("array<real>")
                }
                _ => None,
            };
            if let Some(kind) = kind {
                return Ok(Node::new("Parameter")
                    .with("name", name.clone())
                    .with("type", kind));
            }
        }
        // In a C-family parameter list, `char *args[]` adjusts to `char **args`.
        let name = if matches!(self.syntax.id, "c" | "cpp")
            && let [base, pointer, name, open, close] = words.as_slice()
            && (
                base.as_str(),
                pointer.as_str(),
                open.as_str(),
                close.as_str(),
            ) == ("char", "*", "[", "]")
        {
            let name = name.clone();
            words.truncate(2);
            words.push("*".into());
            name
        } else {
            words.pop().unwrap_or_default()
        };
        if self.syntax.id == "cpp"
            && words.last().is_some_and(|s| s == "&")
            && !words.iter().any(|s| s == "const")
            && let Some(kind) = source_type(&words[..words.len() - 1].join(" "))
                .filter(|ty| ty.starts_with("array"))
        {
            return Ok(Node::new("Parameter")
                .with("name", name)
                .with("type", kind)
                .with("passing", "mutable-reference"));
        }
        let spelling = words.join(" ");
        let mut parameter = Node::new("Parameter")
            .with("name", name)
            .with_opt("type", super::types::prefix_type(self.syntax.id, &spelling));
        if self.syntax.id == "cpp"
            && (words
                .iter()
                .any(|word| matches!(word.as_str(), "signed" | "unsigned" | "short" | "long"))
                || (words.iter().any(|word| word == "const")
                    && words
                        .iter()
                        .any(|word| matches!(word.as_str(), "&" | "&&" | "*"))))
        {
            parameter.set("cppType", format!("source:{spelling}"));
        }
        if !annotations.is_empty() {
            parameter.set("annotations", annotations);
        }
        Ok(parameter)
    }

    pub(crate) fn type_head_length(&self) -> usize {
        if (self.syntax.id == "d" && self.is_at("delegate", 1)
            || self.syntax.id == "dart" && self.is_at("Function", 1))
            && self.is_at("(", 2)
        {
            let after = self.after_parentheses(2);
            return if self.kind(after) == TokenType::Name {
                after + 1
            } else {
                0
            };
        }
        if self.syntax.id == "csharp" && self.is("from") && self.is_at("in", 2) {
            return 0;
        }
        let mut offset = 0;
        let mut depth = 0;
        let cpp_fixed_array = self.is_cpp_fixed_array();
        let callback = self.syntax.id == "cpp"
            && self.is("std")
            && self.is_at("::", 1)
            && self.is_at("function", 2)
            && self.is_at("<", 3);
        loop {
            let value = self.value(offset);
            if self.syntax.id == "cpp"
                && matches!(value, ">>" | ">")
                && depth + type_depth(value) < 0
            {
                return offset;
            }
            if self.kind(offset) != TokenType::Name
                && !["*", "::", ".", "[", "]", "<", ">", ">>"].contains(&value)
                && !(depth > 0 && [",", "?"].contains(&value))
                && !(callback && depth == 1 && matches!(value, "(" | ")"))
                && !(cpp_fixed_array && depth > 0 && self.kind(offset) == TokenType::Number)
            {
                return offset;
            }
            depth += type_depth(value);
            offset += 1;
        }
    }

    pub(super) fn prototype_length(&self) -> usize {
        let offset = self.prefix_head_length();
        if offset < 2
            || !self.is_at("(", offset)
            || self.kind(offset - 1) != TokenType::Name
            || self.cpp_string_initializer(offset)
            || self.cpp_first_argument_is_expression(offset)
        {
            return 0;
        }
        // A dotted or namespace-qualified callee is a single declarator.
        let mut name_start = offset - 1;
        while name_start > 0 && matches!(self.value(name_start - 1), "." | "::") {
            name_start -= if name_start > 1 && self.kind(name_start - 2) == TokenType::Name {
                2
            } else {
                1
            };
        }
        let after = self.after_parentheses(offset);
        if name_start > 0 && self.is_at(";", after) {
            after + 1
        } else {
            0
        }
    }

    pub(crate) fn annotated_parameters(&mut self) -> Parsed<Vec<Node>> {
        self.expect("(")?;
        self.skip_newlines();
        let mut parameters = Vec::new();
        while !self.is(")") {
            let annotations = self.annotations()?;
            let name = self.expect_name()?;
            let kind = if self.accept(":") {
                self.type_expression()?
            } else {
                None
            };
            let mut parameter = Node::new("Parameter")
                .with("name", name)
                .with_opt("type", kind);
            if !annotations.is_empty() {
                parameter.set("annotations", annotations);
            }
            parameters.push(parameter);
            self.skip_newlines();
            if !self.accept(",") {
                break;
            }
            self.skip_newlines();
        }
        self.expect(")")?;
        Ok(parameters)
    }

    pub(crate) fn python_parameter(&mut self, name: String) -> Parsed {
        let parameter = Node::new("Parameter").with("name", name);
        // Inline metadata needs the original token kinds for string arguments.
        // Only quoted annotations require a second lexer pass.
        let mut quoted;
        let parser = if self.is("Annotated") && self.is_at("[", 1) {
            self
        } else {
            let kind = self.type_hint()?;
            let Some(hint) = kind
                .as_deref()
                .filter(|s| s.starts_with("source:Annotated["))
            else {
                return Ok(parameter.with_opt("type", kind));
            };
            quoted = Parser::new(
                tokenize(&hint["source:".len()..], &self.syntax)?,
                self.syntax.clone(),
            );
            &mut quoted
        };
        parser.expect("Annotated")?;
        parser.expect("[")?;
        let kind = parser.type_hint()?;
        let mut annotations = Vec::new();
        while parser.accept(",") {
            annotations.push(Node::new("Annotation").with("expression", parser.expression()?));
        }
        parser.expect("]")?;
        Ok(parameter
            .with_opt("type", kind)
            .with("annotations", annotations))
    }
}

// Recognize the scalar callback declarator R (*name)(T, ...). An empty
// list without void does not specify a prototype on older C compilers.
fn function_pointer(words: &[String]) -> Option<Node> {
    let scalar = |spelling: &str| match spelling {
        "int" | "long long" | "double" | "bool" => source_type(spelling),
        _ => None,
    };
    let spelling = words.join(" ");
    let (result, tail) = spelling.split_once(" ( * ")?;
    let (id, params) = tail.strip_suffix(" )")?.split_once(" ) ( ")?;
    if !id.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
        || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    {
        return None;
    }
    let params = if params == "void" {
        Vec::new()
    } else {
        params
            .split(" , ")
            .map(scalar)
            .collect::<Option<Vec<_>>>()?
    };
    let result = if result == "void" {
        "nothing".to_owned()
    } else {
        scalar(result)?
    };
    let kind = crate::meta::callables::function_type(&params, &result);
    Some(Node::new("Parameter").with("name", id).with("type", kind))
}
