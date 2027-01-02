//! Recursive-descent parser driven by the language descriptions in
//! `languages.rs`. It produces the meta tree described in `meta.rs`, keeping
//! the surface concepts (calls, imports, classes) that later rule layers
//! interpret. The parser never decides what a program means.

use std::collections::{HashMap, HashSet};

use super::dialects::shared::comment_node;
use super::dialects::{DialectState, ParserDialect, parser_dialect, rocq_comparison};
use super::languages::{Blocks, CommandCalls, ForwardDeclarations, Syntax, Typed};
use super::lexer::{Token, TokenType};
use super::numbers::{BINARY_LEVELS, GML_ARITHMETIC, arithmetic_operator};
use super::power::{left_power, power_symbol};
use crate::meta::GrammarError;
use crate::meta::{Node, Value, binary, block, decimal_integer_value, name, number, text};

/// The additive level in grammars that use range expressions.
const ADDITIVE: usize = 4;

const TYPE_WORDS: [&str; 17] = [
    "int", "long", "short", "char", "void", "bool", "boolean", "double", "float", "string",
    "String", "var", "auto", "const", "unsigned", "signed", "std",
];

const MODIFIERS: [&str; 10] = [
    "public",
    "private",
    "protected",
    "static",
    "internal",
    "final",
    "export",
    "inline",
    "async",
    "local",
];

const CONTROL_WORDS: [&str; 10] = [
    "if", "else", "while", "for", "foreach", "switch", "return", "do", "catch", "throw",
];

const ASSIGNMENT_SYMBOLS: [&str; 9] = ["=", "+=", "-=", "*=", "/=", "//=", "%=", "++", "--"];

mod annotations;
mod arrays;
mod arrows;
pub(crate) mod callbacks;
mod concrete;
pub(crate) use concrete::library_definitions;
mod cpp_template;
mod evaluation;
mod exceptions;
mod forms;
mod function_results;
mod loops;
mod python_defaults;
mod queries;
mod questions;
mod records;
mod rust_power;
mod text_literals;
mod types;
mod variadic;

pub use types::source_type;

pub(super) use loops::counting_loop;
use loops::step_operator;

pub(crate) type Parsed<T = Node> = Result<T, GrammarError>;

/// Parse a whole source text into a `SourceProgram` tree.
pub fn parse_program(source: &str, syntax: &Syntax) -> Parsed {
    if let Some(tree) = crate::meta::scalar_selections::read(source, syntax.id, syntax.version) {
        return Ok(tree);
    }
    if syntax.id == "agda"
        && let Some(tree) = crate::meta::agda_reader::read(source)
    {
        return Ok(tree);
    }
    if syntax.id == "sql"
        && let Some(tree) =
            super::regex_sql::read(source).or_else(|| super::sqlite_lookup::read(source))
    {
        return Ok(tree);
    }
    if let Some(tree) = super::real_reductions::read(source, syntax.id)? {
        return Ok(tree);
    }
    let plain = super::dart_async::read(source, syntax)?;
    concrete::parse_program(plain.as_deref().unwrap_or(source), syntax)
}

/// Binary operators by precedence level with their spellings.
type Levels = Vec<Vec<(&'static str, Vec<&'static str>)>>;

pub(crate) struct Parser {
    pub(crate) tokens: Vec<Token>,
    pub(crate) position: usize,
    /// Native method expressions can name aliases outside the scalar program.
    pub(crate) rattle_native: bool,
    pub(crate) rattle_value: bool,
    pub(crate) syntax: Syntax,
    /// The binary levels with the language's own remainder and integer
    /// division spellings added.
    levels: Levels,
    /// The statements and layout of a language with a grammar of its own.
    dialect: &'static dyn ParserDialect,
    /// What a dialect remembers while it reads (see `state`).
    state: DialectState,
    /// How many classes enclose the current item.
    class_depth: usize,
    block_operand_start: Option<usize>,
    cpp_value_scopes: Vec<HashMap<String, bool>>,
    binding_source_names: Option<HashSet<String>>,
    binding_first_uses: Option<HashMap<String, usize>>,
    literal_constants: HashMap<String, usize>,
    python_default_count: usize,
    expanded_indices: usize,
    has_rust_characters: bool,
    productions: Vec<Node>,
    source: Option<std::sync::Arc<crate::source_origins::SourceLocator>>,
}

impl Parser {
    pub(crate) fn new(tokens: Vec<Token>, syntax: Syntax) -> Self {
        let operators = syntax.operators;
        let mut levels: Levels = BINARY_LEVELS
            .iter()
            .map(|level| {
                level
                    .iter()
                    .map(|(operator, surfaces)| {
                        // Word operators such as Nim's mod and div, or
                        // Pascal's <>, join the shared symbols of their level.
                        let extra = match *operator {
                            "remainder" => operators.remainder,
                            "divide" => operators.integer_divide,
                            "and" => Some(operators.and),
                            "or" => Some(operators.or),
                            "equal" => operators.equal,
                            "notEqual" => Some(operators.not_equal),
                            _ => None,
                        }
                        .filter(|extra| !surfaces.contains(extra));
                        // Rocq spells comparisons with a question mark: <?.
                        let question = rocq_comparison(operator).filter(|_| syntax.id == "rocq");
                        (
                            *operator,
                            surfaces
                                .iter()
                                .copied()
                                // Fortran joins text with //, which divides
                                // elsewhere.
                                .filter(|surface| operators.concatenate != Some(*surface))
                                .chain(extra)
                                .chain(question)
                                .collect(),
                        )
                    })
                    .collect()
            })
            .collect();
        if syntax.id == "cpp" {
            levels.insert(
                ADDITIVE,
                vec![("stream", vec!["<<"]), ("rightShift", vec![">>"])],
            );
        }
        if matches!(syntax.id, "rust" | "rattle") {
            levels.splice(
                ADDITIVE..ADDITIVE,
                super::numbers::RUST_BIT_LEVELS.map(|level| {
                    level
                        .iter()
                        .map(|(op, symbols)| (*op, symbols.to_vec()))
                        .collect()
                }),
            );
        }
        if syntax.id == "gml" {
            levels.splice(
                ADDITIVE..,
                GML_ARITHMETIC
                    .iter()
                    .map(|(operator, surfaces)| vec![(*operator, surfaces.to_vec())]),
            );
        }
        let dialect = parser_dialect(syntax.id);
        Parser {
            has_rust_characters: syntax.id == "rust"
                && tokens.iter().any(|token| token.quote == Some('\'')),
            tokens: dialect.tokens(tokens),
            position: 0,
            rattle_native: false,
            rattle_value: false,
            syntax,
            levels,
            dialect,
            state: DialectState::default(),
            class_depth: 0,
            block_operand_start: None,
            cpp_value_scopes: Vec::new(),
            binding_source_names: None,
            binding_first_uses: None,
            literal_constants: HashMap::new(),
            python_default_count: 0,
            expanded_indices: 0,
            productions: Vec::new(),
            source: None,
        }
    }

    /// The reading state of a dialect, created on first use.
    pub(crate) fn state<T: Default + 'static>(&mut self) -> &mut T {
        self.state.get_mut()
    }

    // ---- token helpers ----

    fn assignment_follows(&self) -> bool {
        if self.syntax.id == "d" && self.is_at("~=", 1) {
            return true;
        }
        ASSIGNMENT_SYMBOLS
            .iter()
            .copied()
            .chain(self.syntax.assignment)
            .any(|symbol| self.is_at(symbol, 1))
    }

    /// Import lines: `import`, `using`, `package`, `use`, `require`,
    /// `require_once`, Rust `mod name;` and Python `from module import a`.
    pub(crate) fn is_import_start(&self, token: &Token) -> bool {
        if token.kind != TokenType::Name || self.is_at("(", 1) {
            return false;
        }
        match token.value.as_str() {
            "from" => self.is_from_import(),
            "extern" if self.syntax.id == "rust" => {
                self.is_at("crate", 1)
                    && self.kind(2) == TokenType::Name
                    && self.is_at(";", 3)
                    && self.peek(3).line == token.line
            }
            "mod" => self.peek(1).kind == TokenType::Name && self.is_at(";", 2),
            other if matches!(self.syntax.id, "rust" | "rattle") && other != "use" => false,
            other => {
                [
                    "import",
                    "using",
                    "package",
                    "use",
                    "require",
                    "require_once",
                    "require_relative",
                ]
                .contains(&other)
                    && !self.assignment_follows()
                    && ![":=", ",", "["].iter().any(|symbol| self.is_at(symbol, 1))
            }
        }
    }

    pub(crate) fn peek(&self, offset: usize) -> &Token {
        let last = self.tokens.len() - 1;
        &self.tokens[(self.position + offset).min(last)]
    }

    pub(crate) fn current(&self) -> &Token {
        self.peek(0)
    }

    pub(crate) fn kind(&self, offset: usize) -> TokenType {
        self.peek(offset).kind
    }

    pub(crate) fn value(&self, offset: usize) -> &str {
        &self.peek(offset).value
    }

    /// The current token; reading past the end is a syntax error.
    pub(crate) fn next(&mut self) -> Parsed<Token> {
        let token = self.current().clone();
        if self.position >= self.tokens.len() {
            return Err(GrammarError::syntax(
                "Unexpected end of program",
                token.line,
            ));
        }
        self.position += 1;
        Ok(token)
    }

    pub(crate) fn next_value(&mut self) -> Parsed<String> {
        Ok(self.next()?.value)
    }

    fn quoted_zig_name(&self, token: &Token) -> bool {
        self.syntax.id == "zig" && token.kind == TokenType::Name && token.quote.is_some()
    }

    /// Whether the token at `offset` is the symbol or word `value`.
    pub(crate) fn is_at(&self, value: &str, offset: usize) -> bool {
        let token = self.peek(offset);
        if token.sigiled()
            || self.quoted_zig_name(token)
            || (self.syntax.id == "sql" && token.quote.is_some())
        {
            return false;
        }
        if token.kind == TokenType::Name && self.syntax.case_insensitive {
            return token.value.eq_ignore_ascii_case(value);
        }
        matches!(token.kind, TokenType::Symbol | TokenType::Name) && token.value == value
    }

    pub(crate) fn is(&self, value: &str) -> bool {
        self.is_at(value, 0)
    }

    pub(crate) fn accept(&mut self, value: &str) -> bool {
        if self.is(value) {
            self.position += 1;
            return true;
        }
        false
    }

    pub(crate) fn expect(&mut self, value: &str) -> Parsed<()> {
        if self.accept(value) {
            return Ok(());
        }
        let token = self.current();
        Err(GrammarError::syntax(
            format!("Expected \"{value}\" but found \"{}\"", token.shown()),
            token.line,
        ))
    }

    pub(crate) fn expect_name(&mut self) -> Parsed<String> {
        let token = self.next()?;
        if token.kind != TokenType::Name {
            return Err(GrammarError::syntax(
                format!("Expected a name but found \"{}\"", token.value),
                token.line,
            ));
        }
        Ok(token.value)
    }

    pub(crate) fn skip_separators(&mut self) {
        while self.kind(0) == TokenType::Newline || self.is(";") {
            self.position += 1;
        }
    }

    pub(crate) fn skip_newlines(&mut self) {
        while self.kind(0) == TokenType::Newline {
            self.position += 1;
        }
    }

    pub(crate) fn end_statement(&mut self) -> Parsed<()> {
        if self.accept(";") || self.kind(0) == TokenType::Newline {
            self.skip_separators();
            return Ok(());
        }
        if self.current().trailing.is_some()
            || self.is("}")
            || matches!(self.kind(0), TokenType::End | TokenType::Dedent)
            || self.is("end")
        {
            return Ok(());
        }
        let token = self.current();
        Err(GrammarError::syntax(
            format!("Unexpected \"{}\" after statement", token.value),
            token.line,
        ))
    }

    /// The values of the tokens before the first of `stops`.
    pub(crate) fn words_until(&mut self, stops: &[&str]) -> Parsed<Vec<String>> {
        let mut words = Vec::new();
        while !stops.iter().any(|stop| self.is(stop)) {
            if self.kind(0) == TokenType::End {
                let token = self.current();
                return Err(GrammarError::syntax(
                    format!("Expected \"{}\" but found \"end\"", stops[0]),
                    token.line,
                ));
            }
            words.push(self.next_value()?);
        }
        Ok(words)
    }

    pub(crate) fn is_modifier(&self, offset: usize) -> bool {
        MODIFIERS.contains(&self.value(offset))
    }

    pub(crate) fn modifier_count(&self) -> usize {
        (0..).take_while(|offset| self.is_modifier(*offset)).count()
    }

    pub(crate) fn skip_modifiers(&mut self) {
        while self.is_modifier(0) {
            self.position += 1;
        }
    }

    // ---- program structure ----

    pub(crate) fn program(&mut self) -> Parsed {
        let dialect = self.dialect;
        let mut program = dialect.program(self)?;
        if matches!(self.syntax.id, "javascript" | "typescript" | "elixir")
            && self
                .tokens
                .iter()
                .any(|token| token.kind == TokenType::Regex)
        {
            super::regex_operations::resolve(&mut program, self.syntax.id);
        }
        if self.python_default_count > 0
            || (self.syntax.id == "python"
                && self
                    .tokens
                    .windows(3)
                    .any(|w| matches!(w[0].value.as_str(), "(" | ",") && w[2].value == "="))
        {
            self.complete_python_defaults(program)
        } else {
            Ok(program)
        }
    }

    pub(crate) fn base_program(&mut self) -> Parsed {
        let items = self.items(&|parser| parser.kind(0) == TokenType::End)?;
        Ok(Node::new("SourceProgram")
            .with("language", self.syntax.id)
            .with("items", items))
    }

    pub(crate) fn items(&mut self, done: &dyn Fn(&Parser) -> bool) -> Parsed<Vec<Node>> {
        let dialect = self.dialect;
        dialect.items(self, done)
    }

    pub(crate) fn base_items(&mut self, done: &dyn Fn(&Self) -> bool) -> Parsed<Vec<Node>> {
        self.with_cpp_value_scope(std::iter::empty(), |parser| parser.read_items(done))
    }

    fn read_items(&mut self, done: &dyn Fn(&Self) -> bool) -> Parsed<Vec<Node>> {
        let mut items = Vec::new();
        self.skip_separators();
        while !done(self) {
            // Concrete syntax: empty lines between two items are kept.
            let blank = self.blank_lines_before();
            if blank > 0 && !items.is_empty() {
                items.push(Node::new("Blank").with("lines", blank as f64));
            }
            // A C-style loop that is not a counting loop becomes several statements.
            let item = self.item()?;
            self.record_cpp_binding(&item);
            if item.is("Statements") {
                items.extend(item.node_list("statements"));
            } else {
                items.push(item);
            }
            self.skip_separators();
        }
        Ok(items)
    }

    /// Empty lines right before the current token.
    pub(crate) fn blank_lines_before(&self) -> usize {
        for token in self.tokens[..self.position.min(self.tokens.len())]
            .iter()
            .rev()
        {
            if token.kind == TokenType::Newline {
                return token.blank;
            }
            if !["indent", "dedent", ";"].contains(&token.value.as_str())
                && !matches!(token.kind, TokenType::Indent | TokenType::Dedent)
            {
                return 0;
            }
        }
        0
    }

    pub(crate) fn item(&mut self) -> Parsed {
        self.concrete_rule("item", Self::concrete_item)
    }

    fn concrete_item(&mut self) -> Parsed {
        let annotations = self.annotations()?;
        let dialect = self.dialect;
        let item = dialect.item(self)?;
        Ok(if annotations.is_empty() {
            item
        } else {
            item.with("annotations", annotations)
        })
    }

    pub(crate) fn base_item(&mut self) -> Parsed {
        if let Some(interface) = self.java_interface()? {
            return Ok(interface);
        }
        let token = self.current().clone();
        match token.kind {
            TokenType::Comment => {
                self.position += 1;
                return Ok(comment_node(self, &token));
            }
            TokenType::Directive => {
                self.position += 1;
                return Ok(Node::new("Import").with("text", token.value));
            }
            TokenType::Name
                if self.syntax.id == "go" && self.is("import") && self.is_at("(", 1) =>
            {
                return self.go_imports();
            }
            TokenType::Name if self.is_import_start(&token) => {
                return self.import_statement();
            }
            _ => {}
        }
        if self.syntax.id == "rust"
            && (self.is("struct") || (self.is("pub") && self.is_at("struct", 1)))
        {
            return self.rust_record();
        }
        if self.is_namespace_or_class() {
            return self.class_definition();
        }
        let announcement = self.announcement_length();
        if announcement > 0 {
            // `int male(int index);` only announces a function defined later.
            self.position += announcement;
            return Ok(Node::new("Statements").with("statements", Vec::<Node>::new()));
        }
        if self.is_function_start() {
            return self.function_definition();
        }
        if self.is_arrow_function_start() {
            return self.arrow_function_definition();
        }
        if self.is_static_method_start() {
            return self.static_method_definition();
        }
        self.statement()
    }

    // Go inserts semicolons after import paths even inside parentheses.
    fn go_imports(&mut self) -> Parsed {
        self.position += 2;
        let mut statements = Vec::new();
        while !self.accept(")") {
            if self.kind(0) == TokenType::Comment {
                statements.push(self.item()?);
                continue;
            }
            let path = self.next()?;
            if path.kind != TokenType::Text
                || (!self.accept(";") && !self.is(")") && self.current().line == path.line)
            {
                return Err(GrammarError::syntax(
                    "Expected a Go import path on its own line",
                    path.line,
                ));
            }
            statements.push(Node::new("Import").with("text", format!("import \"{}\"", path.value)));
        }
        self.end_statement()?;
        Ok(Node::new("Statements").with("statements", statements))
    }

    pub(crate) fn import_statement(&mut self) -> Parsed {
        let mut parts = Vec::new();
        let mut line = self.current().line;
        let mut bindings = false;
        while self.kind(0) != TokenType::End
            && !self.is(";")
            && (bindings || (self.kind(0) != TokenType::Newline && self.current().line == line))
        {
            let token = self.next()?;
            if token.kind == TokenType::Newline {
                continue;
            }
            if parts.first().is_some_and(|word| word == "import")
                && matches!(self.syntax.id, "javascript" | "typescript")
            {
                bindings = token.value == "{" || (bindings && token.value != "}");
            }
            line = token.line;
            parts.push(if token.kind == TokenType::Text {
                format!("\"{}\"", token.value)
            } else {
                token.value
            });
        }
        self.end_statement()?;
        let joined = parts.join(" ").replace(" . ", ".").replace(" :: ", "::");
        Ok(Node::new("Import").with("text", joined))
    }

    pub(crate) fn is_function_start(&self) -> bool {
        if self.syntax.assigned_functions {
            return self.kind(0) == TokenType::Name
                && self.is_at(self.syntax.assignment.unwrap_or("="), 1)
                && self.is_at("function", 2);
        }
        match self.syntax.function_keyword {
            Some(keyword) => self.is_keyword_function_start(keyword),
            None => self.is_prefix_function_start(),
        }
    }

    /// `[modifiers] function-keyword name`
    pub(crate) fn is_keyword_function_start(&self, keyword: &str) -> bool {
        let offset = self.modifier_count();
        self.is_at(keyword, offset) && self.kind(offset + 1) == TokenType::Name
    }

    /// Prefix-typed languages: `[modifiers] [type] name ( ... ) {`
    pub(crate) fn is_prefix_function_start(&self) -> bool {
        let offset = self.prefix_head_length();
        offset > 0
            && self.is_at("(", offset)
            && self.kind(offset - 1) == TokenType::Name
            && self
                .java_throws_end(self.after_parentheses(offset))
                .is_some_and(|body| self.is_at("{", body))
    }

    /// The number of tokens that announce a function defined later, or 0:
    /// `int male(int index);`, `proc male(index: int): int` or `local male`
    /// followed by `function male`.
    fn plain_announcement_length(&self) -> usize {
        match self.syntax.forward_declarations {
            ForwardDeclarations::None => 0,
            ForwardDeclarations::Prototype => self.prototype_length(),
            ForwardDeclarations::Heading => self.heading_length(),
            ForwardDeclarations::Local => {
                let announced = self.value(1);
                let alone = self.is("local")
                    && self.kind(1) == TokenType::Name
                    && matches!(self.kind(2), TokenType::Newline | TokenType::End);
                let keyword = self.syntax.function_keyword.unwrap_or("function");
                let defined = self
                    .tokens
                    .windows(2)
                    .any(|pair| pair[0].value == keyword && pair[1].value == announced);
                if alone && defined { 2 } else { 0 }
            }
        }
    }

    /// A function heading whose line ends before the body marker.
    pub(crate) fn heading_length(&self) -> usize {
        let keyword = self.syntax.function_keyword;
        if !keyword.is_some_and(|keyword| self.is_keyword_function_start(keyword)) {
            return 0;
        }
        let mut index = 0;
        while !matches!(self.kind(index), TokenType::Newline | TokenType::End) {
            if self
                .syntax
                .body_after
                .is_some_and(|symbol| self.is_at(symbol, index))
            {
                return 0;
            }
            index += 1;
        }
        index
    }

    /// How many tokens of a type and a name come before `(`.
    pub(crate) fn prefix_head_length(&self) -> usize {
        if CONTROL_WORDS.contains(&self.value(0)) {
            return 0;
        }
        self.type_head_length()
    }

    /// The index after the parentheses opening at `offset` and any newlines.
    pub(crate) fn after_parentheses(&self, offset: usize) -> usize {
        let mut depth = 0i64;
        let mut index = offset;
        while self.kind(index) != TokenType::End {
            depth += match (self.kind(index), self.value(index)) {
                (TokenType::Symbol, "(") => 1,
                (TokenType::Symbol, ")") => -1,
                _ => 0,
            };
            if depth == 0 {
                break;
            }
            index += 1;
        }
        if self.kind(index) == TokenType::End {
            return index;
        }
        let mut after = index + 1;
        while self.kind(after) == TokenType::Newline {
            after += 1;
        }
        after
    }

    pub(crate) fn function_definition(&mut self) -> Parsed {
        let dialect = self.dialect;
        self.concrete_rule("functionDefinition", |parser| {
            dialect.function_definition(parser)
        })
    }

    pub(crate) fn base_function_definition(&mut self) -> Parsed {
        self.skip_modifiers();
        let mut return_type = None;
        let function_name = if self.syntax.assigned_functions {
            let function_name = self.expect_name()?;
            self.expect(self.syntax.assignment.unwrap_or("="))?;
            self.expect("function")?;
            function_name
        } else if let Some(keyword) = self.syntax.function_keyword {
            self.expect(keyword)?;
            self.expect_name()?
        } else {
            // Callable results have their own parameter list before the function name.
            let mut words = if matches!(self.syntax.id, "cpp" | "d" | "dart") {
                (0..self.type_head_length())
                    .map(|_| self.next_value())
                    .collect::<Parsed<Vec<_>>>()?
            } else {
                self.words_until(&["("])?
            };
            let last = words.pop().unwrap_or_default();
            if !words.is_empty() {
                return_type = types::prefix_type(self.syntax.id, &words.join(" "));
            }
            last
        };
        if self.syntax.preserve_borrows {
            self.skip_newlines();
        }
        // Ruby and Perl may leave out the parentheses of a parameter list.
        let rest = self.rest_parameter(&function_name)?;
        let mut parameters = if let Some(id) = &rest {
            vec![
                Node::new("Parameter")
                    .with("name", id.clone())
                    .with_opt("type", (self.syntax.id == "go").then_some("array")),
            ]
        } else if self.is("(") {
            self.parameter_list()?
        } else {
            Vec::new()
        };
        let enclosing = self.begin_results();
        if self.accept("->")
            || (self.syntax.return_arrow == Some(":") && self.accept(":"))
            || (self.syntax.typed == Typed::Suffix && !self.is("{"))
        {
            return_type = if self.syntax.id == "rattle" && function_name == "main" && !self.is("u8")
            {
                self.rattle_entry_type()?
            } else {
                self.result_type()?
            };
        }
        // Scala: def name(...): Type = { ... }
        if let Some(symbol) = self.syntax.body_after
            && self.syntax.blocks != Blocks::Indentation
        {
            self.accept(symbol);
        }
        self.position += self.java_throws_end(0).unwrap_or_default();
        let body_start = self.position;
        let mut body = self.with_cpp_value_scope(
            std::iter::once(function_name.as_str()).chain(
                parameters
                    .iter()
                    .filter_map(|parameter| parameter.str("name")),
            ),
            Self::block,
        )?;
        self.close_keyword_block()?;
        self.reject_c_array_parameter_size(&parameters, &body)?;
        self.check_rest_body(rest.as_deref(), body_start, &body)?;
        self.finish_results(enclosing, &function_name, parameters.len(), &body)?;
        if let Some(unpacked) = self.body_parameters(&mut body, &parameters) {
            parameters = unpacked;
        }
        Ok(Node::new("Function")
            .with("name", function_name)
            .with("parameters", parameters)
            .with_opt("returnType", return_type)
            .with("body", body))
    }

    // Only the complete sequence of forced formals in declaration order
    // represents the R eager-evaluation prologue. Perl unpacks its formals.
    fn body_parameters(&self, body: &mut Node, formals: &[Node]) -> Option<Vec<Node>> {
        if self.syntax.id == "r" && !formals.is_empty() {
            let statements = body.nodes("statements");
            let forced = |(formal, entry): (&Node, &Node)| {
                let Some(call) = entry.node("expression") else {
                    return false;
                };
                entry.is("Evaluate")
                    && call.is("Call")
                    && call.str("callee") == Some("base::force")
                    && matches!(call.nodes("arguments").as_slice(), [arg]
                        if arg.is("Name") && arg.str("name") == formal.str("name"))
            };
            if statements.len() >= formals.len() && formals.iter().zip(statements).all(forced) {
                let mut statements = body.node_list("statements");
                statements.drain(..formals.len());
                body.set("statements", statements);
            }
            return None;
        }
        if !body.nodes("statements").first()?.is("Parameters") {
            return None;
        }
        let mut statements = body.node_list("statements");
        let parameters = statements
            .remove(0)
            .texts("names")
            .into_iter()
            .map(|parameter| Node::new("Parameter").with("name", parameter))
            .collect();
        body.set("statements", statements);
        Some(parameters)
    }

    pub(crate) fn parameter_list(&mut self) -> Parsed<Vec<Node>> {
        if self.syntax.id == "kotlin" {
            return self.annotated_parameters();
        }
        self.expect("(")?;
        self.skip_newlines();
        if matches!(self.syntax.id, "c" | "cpp" | "objc") && self.is("void") && self.is_at(")", 1) {
            self.position += 1;
        }
        let mut parameters = Vec::new();
        let mut pending_names = Vec::new();
        let parameter = |name: String, kind: Option<String>| {
            Node::new("Parameter")
                .with("name", name)
                .with_opt("type", kind)
        };
        while !self.is(")") {
            match self.syntax.typed {
                Typed::Prefix => {
                    parameters.push(self.prefix_parameter()?);
                }
                Typed::Suffix => {
                    pending_names.push(self.expect_name()?);
                    if !self.is(",") && !self.is(")") {
                        let kind = self.type_expression()?;
                        for pending in pending_names.drain(..) {
                            parameters.push(parameter(pending, kind.clone()));
                        }
                    }
                }
                _ => {
                    let legacy_inout = self.syntax.id == "swift" && self.is("inout");
                    if self.syntax.id == "swift" && self.kind(1) == TokenType::Name {
                        self.position += 1; // argument label such as "_"
                    } else if self.syntax.id == "rust" && !self.syntax.preserve_borrows {
                        self.accept("mut");
                    }
                    let attributes = super::rattle_contracts::outer_attributes(self)?;
                    let mutable = self.syntax.preserve_borrows && self.accept("mut");
                    let php_reference = self.syntax.id == "php" && self.accept("&");
                    let pattern = if self.syntax.preserve_borrows
                        && (self.kind(0) == TokenType::MacroTree
                            || self.is("[")
                            || self.is("(")
                            || self.is("&")
                            || self.is("ref")
                            || (self.is("pin") && self.kind(1) == TokenType::Name)
                            || ["(", "{", "::", "@"].iter().any(|word| self.is_at(word, 1)))
                    {
                        Some(super::rattle_contracts::read_pattern(self, 0)?)
                    } else {
                        None
                    };
                    let parameter_name = match &pattern {
                        Some(p) => super::rattle_contracts::pattern_text(p)?,
                        None => self.expect_name()?,
                    };
                    let annotated = self.accept(":");
                    let rust_borrow = annotated
                        && self.syntax.id == "rust"
                        && self.is("&")
                        && self.is_at("mut", 1)
                        && self.is_at("Vec", 2);
                    if rust_borrow {
                        self.position += 2;
                    }
                    let by_reference = legacy_inout
                        || php_reference
                        || rust_borrow
                        || (annotated && self.syntax.id == "swift" && self.accept("inout"))
                        || (annotated && self.syntax.id == "nim" && self.accept("var"));
                    let mut argument = if annotated && self.syntax.id == "python" {
                        self.python_parameter(parameter_name)?
                    } else {
                        let kind = if annotated {
                            self.type_expression()?
                        } else {
                            None
                        };
                        let kind = match (self.syntax.id, kind.as_deref()) {
                            ("crystal", Some("source:Int64")) => Some("integer".to_owned()),
                            _ => kind,
                        };
                        parameter(parameter_name, kind)
                    };
                    if let Some(pattern) = pattern {
                        argument.set("pattern", pattern);
                    }
                    if let Some(attrs) = attributes {
                        argument.set("attributes", attrs);
                    }
                    if mutable {
                        argument.set("mutable", true);
                    }
                    if by_reference {
                        argument.set("passing", "mutable-reference");
                    }
                    if self.syntax.id == "python" && self.accept("=") {
                        self.python_default_count += 1;
                        argument.set("defaultValue", self.expression()?);
                    }
                    parameters.push(argument);
                }
            }
            if !self.accept(",") {
                break;
            }
            self.skip_newlines();
        }
        self.expect(")")?;
        Ok(parameters)
    }

    pub(crate) fn type_expression(&mut self) -> Parsed<Option<String>> {
        let dialect = self.dialect;
        dialect.type_expression(self)
    }

    pub(crate) fn base_type_expression(&mut self) -> Parsed<Option<String>> {
        if self.syntax.id == "python" {
            return self.type_hint();
        }
        if let Some(callback) = self.scalar_callback_type() {
            return Ok(Some(callback));
        }
        if self.reads_callable_type() {
            return self.callable_type().map(Some);
        }
        let mut words = Vec::new();
        let mut depth = 0i64;
        let mut parens = 0i64;
        let mut brackets = 0i64;
        loop {
            let token = self.current();
            // Inside arrays, shifts in the length cannot open or close a generic.
            if brackets == 0 || matches!(token.value.as_str(), "[" | "]") {
                depth += annotations::type_depth(&token.value);
            }
            let stops = token.kind == TokenType::Newline
                || ["{", "=", "=>", ",", ")", ";"].contains(&token.value.as_str());
            if (depth == 0 && parens == 0 && stops) || token.kind == TokenType::End {
                break;
            }
            if self.syntax.preserve_borrows {
                match token.value.as_str() {
                    "(" => parens += 1,
                    ")" => parens -= 1,
                    "[" => brackets += 1,
                    "]" => brackets -= 1,
                    _ => {}
                }
            }
            if self.syntax.id == "rattle" && token.kind == TokenType::Text {
                words.push(format!("{:?}", self.next_value()?));
            } else {
                words.push(self.next_value()?);
            }
        }
        if self.syntax.id == "rattle"
            && words.len() == 1
            && words[0] != "String"
            && words[0].starts_with(|c: char| c.is_ascii_uppercase())
        {
            return Ok(Some(format!("source:{}", words[0])));
        }
        if self.syntax.preserve_borrows
            && (words
                .iter()
                .any(|word| matches!(word.as_str(), "(" | "mut" | "*" | "pin" | "="))
                || words.iter().any(|word| word == "'static")
                || words == ["String"]
                || (words.first().is_some_and(|word| word == "&")
                    && words.iter().any(|word| word == "[" || word == "Vec")))
        {
            return Ok(Some(format!("source:{}", words.join(" "))));
        }
        Ok(source_type(&words.join(" ")))
    }

    // ---- blocks ----

    pub(crate) fn block(&mut self) -> Parsed {
        match self.syntax.blocks {
            Blocks::Braces => {
                self.skip_newlines();
                self.expect("{")?;
                let statements = self.items(&|parser| parser.is("}"))?;
                self.expect("}")?;
                Ok(block(statements))
            }
            Blocks::Indentation => {
                // Nim: proc name(...): Type = <indented body>
                if !self
                    .syntax
                    .body_after
                    .is_some_and(|symbol| self.accept(symbol))
                {
                    self.expect(":")?;
                }
                while self.kind(0) == TokenType::Comment {
                    self.position += 1;
                }
                if self.syntax.id == "python"
                    && !matches!(self.kind(0), TokenType::Newline | TokenType::End)
                {
                    return self.inline_suite();
                }
                if self.kind(0) != TokenType::Newline {
                    return Err(GrammarError::syntax(
                        "Expected a new line after \":\"",
                        self.current().line,
                    ));
                }
                self.skip_separators();
                if self.next()?.kind != TokenType::Indent {
                    return Err(GrammarError::syntax(
                        "Expected an indented block",
                        self.current().line,
                    ));
                }
                let statements = self.items(&|parser| {
                    matches!(parser.kind(0), TokenType::Dedent | TokenType::End)
                })?;
                self.position += 1;
                Ok(block(statements))
            }
            Blocks::End => {
                // Keyword-delimited blocks (Ruby, Lua) stop at end / else / elsif.
                self.accept("then");
                self.accept("do");
                let statements = self.items(&|parser| {
                    ["end", "else", "elsif", "elseif"]
                        .iter()
                        .any(|word| parser.is(word))
                })?;
                Ok(block(statements))
            }
            Blocks::Keywords => Err(GrammarError::syntax(
                "Keyword blocks are read by the language's dialect",
                self.current().line,
            )),
        }
    }

    // A Python suite may contain several simple statements. end_statement
    // consumes separators, including the final logical newline.
    fn inline_suite(&mut self) -> Parsed {
        let mut statements = Vec::new();
        loop {
            if self.is(";")
                || ["if", "while", "for", "def", "class", "try", "with", "async"]
                    .iter()
                    .any(|word| self.is(word))
            {
                return Err(GrammarError::syntax(
                    "Expected a simple statement",
                    self.current().line,
                ));
            }
            let item = self.item()?;
            if item.is("Statements") {
                statements.extend(item.node_list("statements"));
            } else {
                statements.push(item);
            }
            self.skip_separators();
            if self.tokens[self.position - 1].kind == TokenType::Newline
                || self.kind(0) == TokenType::End
            {
                return Ok(block(statements));
            }
        }
    }

    pub(crate) fn close_keyword_block(&mut self) -> Parsed<()> {
        if self.syntax.blocks == Blocks::End {
            self.expect("end")?;
        }
        Ok(())
    }

    // ---- statements ----

    pub(crate) fn statement(&mut self) -> Parsed {
        let dialect = self.dialect;
        self.concrete_rule("statement", |parser| dialect.statement(parser))
    }

    pub(crate) fn base_statement(&mut self) -> Parsed {
        if self.syntax.id == "perl"
            && let Some(output) = super::standard_error::read_perl_standard_error(self)
        {
            return output;
        }
        if self.kind(0) == TokenType::InlineText {
            let token = self.next()?;
            return Ok(Node::new("Print")
                .with("value", text(&token.value))
                .with("newline", false));
        }
        if self.is_exception_start() {
            return self.exception_statement();
        }
        let word = if self.kind(0) == TokenType::Name
            && !self.current().sigiled()
            && !self.quoted_zig_name(self.current())
        {
            self.value(0).to_owned()
        } else {
            String::new()
        };
        if self.syntax.id == "lua"
            && word == "do"
            && self.value(1) == "break"
            && self.value(2) == "end"
        {
            self.position += 3;
            self.end_statement()?;
            return Ok(Node::new("LoopControl").with("action", "break"));
        }
        if let Some(action) =
            super::loop_control::action(self.syntax.family.unwrap_or(self.syntax.id), &word)
        {
            self.position += 1;
            self.end_statement()?;
            return Ok(Node::new("LoopControl").with("action", action));
        }
        if (word == "loop" && self.syntax.family.unwrap_or(self.syntax.id) == "rust")
            || (word == "for" && matches!(self.syntax.id, "go" | "kova") && self.is_at("{", 1))
        {
            self.position += 1;
            return Ok(Node::new("While")
                .with("condition", Node::new("Boolean").with("value", true))
                .with("body", self.block()?));
        }
        match word.as_str() {
            "if" => return self.if_statement(),
            "while" => return self.while_statement(),
            "do" if matches!(
                self.syntax.id,
                "c" | "cpp" | "csharp" | "java" | "javascript" | "typescript"
            ) =>
            {
                return self.do_while_statement();
            }
            "for" => return self.for_statement(),
            "foreach"
                if self
                    .syntax
                    .for_each
                    .is_some_and(|each| each.starts_with("foreach")) =>
            {
                return self.foreach_statement();
            }
            "return" => return self.return_statement(),
            "echo" if self.syntax.id != "rattle" => return self.echo_statement(),
            _ => {}
        }
        if self.syntax.family.unwrap_or(self.syntax.id) == "ruby"
            && let Some(method) = self.ruby_loop_method()
        {
            return self.ruby_loop(method);
        }
        if !word.is_empty() && self.syntax.declarations.contains(&word.as_str()) {
            return self.declaration();
        }
        if self.syntax.typed == Typed::Prefix && self.is_typed_declaration() {
            return self.typed_declaration();
        }
        self.simple_statement()
    }

    pub(crate) fn return_statement(&mut self) -> Parsed {
        self.position += 1;
        if self.has_conditional_return() {
            let result = self.conditional_return(0)?;
            self.end_statement()?;
            return Ok(result);
        }
        // R leaves a function without a value by calling `return(invisible())`
        // (or `return()`, which prints NULL at the top level).
        // An empty parameter list can also start a returned arrow function.
        let bare = [&["(", "invisible", "(", ")", ")"][..], &["(", ")"][..]]
            .into_iter()
            .find(|tokens| {
                (tokens.len() == 2 || self.syntax.id == "r")
                    && !matches!(self.value(tokens.len()), "=>" | "->")
                    && tokens
                        .iter()
                        .enumerate()
                        .all(|(at, value)| self.value(at) == *value)
            });
        if let Some(tokens) = bare {
            self.position += tokens.len();
            self.end_statement()?;
            return Ok(Node::new("Return"));
        }
        let value = if self.is_statement_end() {
            None
        } else {
            Some(self.result_value()?)
        };
        self.end_statement()?;
        Ok(Node::new("Return").with_opt("value", value))
    }

    pub(crate) fn is_statement_end(&self) -> bool {
        matches!(
            self.kind(0),
            TokenType::Newline | TokenType::End | TokenType::Dedent
        ) || self.is(";")
            || self.is("}")
    }

    fn plain_is_typed_declaration(&self) -> bool {
        let offset = self.type_head_length();
        if self.cpp_direct_initializer(offset) {
            return true;
        }
        offset >= 2
            && self.kind(offset - 1) == TokenType::Name
            && (self.is_at("=", offset)
                || self.is_at(";", offset)
                || self.cpp_list_initializer(offset)
                || self.cpp_string_initializer(offset))
            && (TYPE_WORDS.contains(&self.value(0))
                || self.kind(1) == TokenType::Name
                || self.is_at("<", 1)
                || self.qualified_callback_type()
                || (self.syntax.id == "java" && self.is_at("[", 1) && self.is_at("]", 2)))
    }

    fn plain_typed_declaration(&mut self) -> Parsed {
        let head = self.type_head_length();
        let direct_string = self.cpp_string_initializer(head);
        let direct = !direct_string && self.cpp_direct_initializer(head);
        let fixed_array = self.is_cpp_fixed_array();
        let mut words = (0..head)
            .map(|_| self.next_value())
            .collect::<Parsed<Vec<_>>>()?;
        let variable = words.pop().unwrap_or_default();
        let spelling = words.join(" ");
        let kind = types::prefix_type(self.syntax.id, &spelling);
        let cpp_template = cpp_template::is_cpp_template_declaration(self.syntax.id, &words);
        let value = if direct_string {
            Some(self.read_cpp_string_initializer()?)
        } else if direct {
            Some(self.read_cpp_direct_initializer()?)
        } else if cpp_template && self.is("{") {
            Some(self.read_cpp_initializer_list(true)?)
        } else if self.accept("=") {
            Some(if cpp_template && self.is("{") {
                self.read_cpp_initializer_list(false)?
            } else {
                self.copy_initializer(&spelling)?
            })
        } else if self.syntax.id == "cpp" && matches!(spelling.as_str(), "std :: string" | "string")
        {
            Some(text(""))
        } else {
            None
        };
        self.end_statement()?;
        let cpp_kind = cpp_template::cpp_declaration_type(
            self.syntax.id,
            &words,
            kind.as_deref(),
            value.as_ref(),
        );
        let cpp_template = cpp_kind.is_some().then_some(true);
        Ok(Node::new("Declaration")
            .with("name", variable)
            .with_opt("type", cpp_kind.or(kind))
            .with_opt("cppType", direct.then(|| format!("source:{spelling}")))
            .with_opt("cppTemplateType", cpp_template)
            .with_opt("cppFixedArray", fixed_array.then_some(true))
            .with_opt("value", value)
            .with("mutable", !words.iter().any(|word| word == "const")))
    }

    fn plain_declaration(&mut self) -> Parsed {
        if self.starts_list_declaration() {
            return self.multiple_assignment();
        }
        if self.syntax.unpacked_parameters && self.is_at("(", 1) {
            return self.unpacked_parameters();
        }
        let keyword = self.next_value()?;
        let mutable = if self.accept("mut") {
            true
        } else {
            !["const", "val", "let"].contains(&keyword.as_str())
                || self.syntax.id == "javascript"
                || self.syntax.id == "typescript"
        };
        let writable = keyword != "const" && mutable;
        let start = self.position;
        let first = self.declarator(writable)?;
        if !matches!(self.syntax.id, "javascript" | "typescript") || !self.is(",") {
            self.end_statement()?;
            return Ok(first);
        }
        let mut names =
            std::collections::HashSet::from([first.str("name").unwrap_or_default().to_owned()]);
        // Only a list assigns separate ranges to its individual declarators.
        let mut statements = vec![self.locate_rule("declarator", start, first)];
        while self.accept(",") {
            self.skip_newlines();
            let next = self.concrete_rule("declarator", |parser| parser.declarator(writable))?;
            if keyword != "var" && !names.insert(next.str("name").unwrap_or_default().to_owned()) {
                return Err(GrammarError::syntax(
                    "Duplicate lexical declaration",
                    self.current().line,
                ));
            }
            statements.push(next);
        }
        if keyword == "const" && statements.iter().any(|item| item.node("value").is_none()) {
            return Err(GrammarError::syntax(
                "Expected a constant initializer",
                self.current().line,
            ));
        }
        self.end_statement()?;
        Ok(Node::new("Statements").with("statements", statements))
    }

    fn declarator(&mut self, mutable: bool) -> Parsed {
        let variable = self.expect_name()?;
        let mut kind = None;
        if self.accept(":") || (self.syntax.typed == Typed::Suffix && !self.is("=")) {
            kind = self.type_expression()?;
        }
        let value = if self.accept("=") {
            if self.syntax.preserve_borrows || matches!(self.syntax.id, "javascript" | "typescript")
            {
                self.skip_newlines();
            }
            Some(self.expression()?)
        } else {
            None
        };
        Ok(Node::new("Declaration")
            .with("name", variable)
            .with_opt("type", kind)
            .with_opt("value", value)
            .with("mutable", mutable))
    }

    /// Perl passes arguments in `@_`; a function names them by unpacking it.
    pub(crate) fn unpacked_parameters(&mut self) -> Parsed {
        self.position += 1;
        self.expect("(")?;
        let mut names = vec![self.expect_name()?];
        while self.accept(",") {
            names.push(self.expect_name()?);
        }
        self.expect(")")?;
        self.expect("=")?;
        self.expect("@")?;
        self.expect("_")?;
        self.end_statement()?;
        Ok(Node::new("Parameters").with("names", names))
    }

    fn plain_simple_statement(&mut self) -> Parsed {
        if matches!(self.syntax.id, "go" | "rust") && self.is("const") {
            return self.literal_constant();
        }
        let starts_with_name = self.kind(0) == TokenType::Name;
        let offset = usize::from(self.syntax.id == "python" && self.is("("));
        if matches!(self.syntax.id, "python" | "go")
            && self.kind(offset) == TokenType::Name
            && self.is_at(",", offset + 1)
        {
            return self.multiple_assignment();
        }
        if starts_with_name && self.is_at(":=", 1) {
            return self.short_declaration();
        }
        if (self.is("++") || self.is("--")) && self.kind(1) == TokenType::Name {
            return self.prefix_step();
        }
        if starts_with_name && self.assignment_follows() {
            return self.assignment();
        }
        if self.syntax.id == "nim"
            && self.is("stdout")
            && self.is_at(".", 1)
            && self.is_at("write", 2)
            && self.is_command_call(2)
        {
            self.position += 2;
            return self.command_call(Some("stdout.write"));
        }
        if self.is_command_call(0) {
            return self.command_call(None);
        }
        // A block at statement start ends before an infix operator.
        // In particular, a following '*' can begin a dereference assignment.
        let expression = if (self.syntax.id == "rattle" && self.is("{"))
            || (self.syntax.preserve_borrows && crate::formal::rattle_contracts::labelled(self))
        {
            self.postfix()?
        } else {
            self.expression()?
        };
        let mut expression = self.question_suffix(expression)?;
        if expression.is("RattleUpdate") {
            self.end_statement()?;
            expression.kind = "RattleStore".to_owned();
            return Ok(expression);
        }
        if self.accept("=") {
            return self.property_assignment(expression);
        }
        let terminated = self.is(";");
        if terminated || !(expression.is("RattleBlock") || expression.is("RattleMatch")) {
            self.end_statement()?;
        }
        if self.syntax.id == "rust" && !terminated && self.is("}") {
            return Ok(Node::new("Return")
                .with("value", expression)
                .with("implicit", true));
        }
        Ok(Node::new("Evaluate").with("expression", expression))
    }

    /// Go: `name := value`
    pub(crate) fn short_declaration(&mut self) -> Parsed {
        let variable = self.next_value()?;
        self.position += 1;
        let value = self.expression()?;
        self.end_statement()?;
        Ok(Node::new("Declaration")
            .with("name", variable)
            .with("value", value)
            .with("mutable", true))
    }

    /// `++name` and `--name`
    pub(crate) fn prefix_step(&mut self) -> Parsed {
        let operator = step_operator(&self.next_value()?).unwrap_or("+=");
        let variable = self.next_value()?;
        self.end_statement()?;
        Ok(assignment(variable, operator, number(1.0)))
    }

    /// `name = value`, `name += value`, `name++` ...
    pub(crate) fn assignment(&mut self) -> Parsed {
        let variable = self.next_value()?;
        let written = self.next_value()?;
        if self.syntax.preserve_borrows && step_operator(&written).is_none() {
            self.skip_newlines();
        }
        let (operator, value) = match step_operator(&written) {
            Some(operator) => (operator.to_owned(), number(1.0)),
            None if Some(written.as_str()) == self.syntax.assignment => {
                ("=".to_owned(), self.expression()?)
            }
            None => (written, self.expression()?),
        };
        self.end_statement()?;
        if self.syntax.id == "d" && operator == "~=" {
            let elements = value.nodes("elements");
            if !value.is("ArrayLiteral") || elements.len() != 1 {
                return Err(GrammarError::syntax(
                    "Expected a singleton array after ~=",
                    self.current().line,
                ));
            }
            return Ok(Node::new("ArrayAppend")
                .with("array", name(&variable))
                .with("value", elements[0].clone()));
        }
        Ok(assignment(variable, &operator, value))
    }

    /// Calls written without parentheses: `puts value`, `echo value`. The
    /// callee is the current word unless given.
    pub(crate) fn command_call(&mut self, callee: Option<&str>) -> Parsed {
        let written = self.next_value()?;
        let callee = callee.map_or(written, str::to_owned);
        // A bare `print` (Python 2) has no values.
        let ends = matches!(self.kind(0), TokenType::Newline | TokenType::End);
        let mut values = Vec::new();
        if !ends {
            values.push(self.expression()?);
            while self.accept(",") {
                values.push(self.expression()?);
            }
        }
        self.end_statement()?;
        Ok(Node::new("Evaluate").with(
            "expression",
            Node::new("Call")
                .with("callee", callee)
                .with("arguments", values),
        ))
    }

    /// Ruby allows calls without parentheses, such as `puts "Hello"`.
    fn is_command_call(&self, offset: usize) -> bool {
        let head = self.peek(offset);
        if head.kind != TokenType::Name {
            return false;
        }
        match self.syntax.command_calls {
            CommandCalls::No => return false,
            CommandCalls::Only(names) if !names.contains(&head.value.as_str()) => {
                return false;
            }
            // A bare `print` prints an empty line.
            CommandCalls::Only(_)
                if matches!(self.kind(offset + 1), TokenType::Newline | TokenType::End) =>
            {
                return true;
            }
            _ => {}
        }
        let following = self.peek(offset + 1);
        // A space distinguishes Ruby puts (x) * y from puts(x) * y.
        // Python 2's print statement keeps the operator either way.
        let spaced = matches!((head.raw_span, following.raw_span),
            (Some((_, end)), Some((start, _))) if start > end);
        if following.kind == TokenType::Symbol
            && following.value == "("
            && following.line == head.line
            && ((self.syntax.family.unwrap_or(self.syntax.id) == "ruby"
                && spaced
                && matches!(head.value.as_str(), "puts" | "print"))
                || (self.syntax.print_statement && head.value == "print"))
        {
            let after = self.after_parentheses(offset + 1);
            return self.kind(after - 1) != TokenType::Newline
                && matches!(self.kind(after), TokenType::Symbol | TokenType::Name)
                && (power_symbol(self.syntax.id) == Some(self.value(after))
                    || self
                        .levels
                        .iter()
                        .flatten()
                        .any(|(_, surfaces)| surfaces.contains(&self.value(after))));
        }
        (matches!(
            following.kind,
            TokenType::Text | TokenType::Number | TokenType::Name
        ) || (following.value == "-"
            && (self.syntax.print_line == head.value
                || self.syntax.print_calls.is_some_and(|print| {
                    print.line.contains(&head.value.as_str())
                        || print.text.contains(&head.value.as_str())
                }))))
            && following.line == head.line
            && !["do", "then", "if"].contains(&following.value.as_str())
    }

    pub(crate) fn echo_statement(&mut self) -> Parsed {
        self.command_call(Some("echo"))
    }

    // The outer braces of a condition, match or for belong to its body.
    // Record constructors inside calls and other delimiters stay available.
    pub(crate) fn block_operand(&mut self, range_start: bool) -> Parsed {
        let previous = self.block_operand_start.replace(self.position);
        let result = if range_start {
            self.binary(0)
        } else {
            self.expression()
        };
        self.block_operand_start = previous;
        result
    }

    pub(crate) fn at_block_boundary(&self) -> bool {
        let Some(start) = self.block_operand_start else {
            return false;
        };
        self.tokens[start..self.position]
            .iter()
            .map(|t| match (t.kind, t.value.as_str()) {
                (TokenType::Symbol, "(" | "[" | "{") => 1,
                (TokenType::Symbol, ")" | "]" | "}") => -1,
                _ => 0,
            })
            .sum::<i32>()
            == 0
    }

    pub(crate) fn condition(&mut self) -> Parsed {
        if self.syntax.preserve_borrows {
            return self.block_operand(false);
        }
        // Dart's if/while parentheses can't start a block lambda.
        if self.syntax.id == "dart" {
            self.expect("(")?;
            let test = self.expression()?;
            self.expect(")")?;
            return Ok(test);
        }
        let value = self.expression()?;
        if self.syntax.blocks == Blocks::End {
            self.accept("then");
            self.accept("do");
        }
        Ok(value)
    }

    pub(crate) fn if_statement(&mut self) -> Parsed {
        self.position += 1;
        let condition = self.condition()?;
        let then = self.control_body()?;
        let result = |otherwise: Option<Node>| {
            Node::new("If")
                .with("condition", condition.clone())
                .with("then", then.clone())
                .with_opt("otherwise", otherwise)
        };
        self.skip_blank_lines_before_else();
        let else_if = if self.syntax.id == "python" {
            Some("elif")
        } else {
            self.syntax.else_if
        };
        if else_if.is_some_and(|word| self.is(word)) {
            return Ok(result(Some(self.if_statement()?)));
        }
        let mut otherwise = None;
        if self.accept("else") {
            if self.is("if") {
                return Ok(result(Some(self.if_statement()?)));
            }
            let arm = self.control_body()?;
            // In Elixir the else-if spelling is a single nested conditional.
            otherwise = Some(
                if self.syntax.id == "elixir"
                    && let [nested] = arm.nodes("statements").as_slice()
                    && nested.is("If")
                {
                    (*nested).clone()
                } else {
                    arm
                },
            );
        }
        self.close_keyword_block()?;
        Ok(result(otherwise))
    }

    pub(crate) fn skip_blank_lines_before_else(&mut self) {
        let mut offset = 0;
        while self.kind(offset) == TokenType::Newline {
            offset += 1;
        }
        if ["else", "elif", "elsif", "elseif"]
            .iter()
            .any(|word| self.is_at(word, offset))
        {
            self.position += offset;
        }
    }

    pub(crate) fn while_statement(&mut self) -> Parsed {
        let dialect = self.dialect;
        dialect.while_statement(self)
    }

    pub(crate) fn base_while_statement(&mut self) -> Parsed {
        self.position += 1;
        let condition = self.condition()?;
        let body = self.control_body()?;
        self.close_keyword_block()?;
        Ok(Node::new("While")
            .with("condition", condition)
            .with("body", body))
    }

    // ---- expressions ----

    pub(crate) fn expression(&mut self) -> Parsed {
        self.concrete_rule("expression", |parser| {
            let dialect = parser.dialect;
            if !parser.syntax.preserve_borrows {
                return dialect.expression(parser);
            }
            if let Some(attributes) = super::rattle_contracts::outer_attributes(parser)? {
                return Ok(Node::new("RattleAttributed")
                    .with("attributes", attributes)
                    .with("value", parser.expression()?));
            }
            let mut range = Node::new("RattleRange");
            if !parser.is("..") && !parser.is("..=") {
                let start = dialect.expression(parser)?;
                if !parser.is("..") && !parser.is("..=") {
                    return parser.native_update(start);
                }
                range.set("start", start);
            }
            let inclusive = parser.accept("..=");
            if !inclusive {
                parser.expect("..")?;
            }
            if inclusive
                || ![")", "]", "}", ";", ","]
                    .iter()
                    .any(|token| parser.is(token))
            {
                range.set("end", parser.binary(0)?);
            }
            Ok(range.with("inclusive", inclusive))
        })
    }

    pub(crate) fn base_expression(&mut self) -> Parsed {
        self.value_expression(false)
    }

    /// In Rust and Rattle a line break is whitespace around an operator.
    /// Leave it for the statement reader if no operator follows.
    fn binary_operator(&self, level: usize) -> Option<&'static str> {
        let mut offset = 0;
        if matches!(self.syntax.id, "rust" | "rattle") {
            while self.kind(offset) == TokenType::Newline
                || (self.syntax.preserve_borrows && self.kind(offset) == TokenType::Comment)
            {
                offset += 1;
            }
        }
        let token = self.peek(offset);
        if self.quoted_zig_name(token) || !matches!(token.kind, TokenType::Symbol | TokenType::Name)
        {
            return None;
        }
        self.levels[level]
            .iter()
            .find(|(_, surfaces)| surfaces.contains(&token.value.as_str()))
            .map(|(operator, _)| *operator)
    }

    fn operator_comments(&mut self) -> Parsed<Vec<Node>> {
        if matches!(self.syntax.id, "rust" | "rattle") {
            self.skip_newlines();
        }
        self.rust_comments()
    }

    pub(crate) fn binary(&mut self, level: usize) -> Parsed {
        self.concrete_rule("binary", |parser| parser.concrete_binary(level))
    }

    fn concrete_binary(&mut self, level: usize) -> Parsed {
        if level == self.levels.len() {
            let value = self.unary()?;
            return if self.syntax.id == "rattle" {
                self.rattle_casts(value)
            } else {
                Ok(value)
            };
        }
        let start = self.position;
        let mut left = self.binary(level + 1)?;
        let mut chained = false;
        loop {
            // The outer rule observes only the final node of a binary chain.
            if left.kind == "Binary" && left.origin.is_none() {
                left = self.locate_rule("binary", start, left);
            }
            let Some(operator) = self.binary_operator(level) else {
                let token = self.current();
                // PHP joins text with ".".
                let surface = if level != ADDITIVE {
                    None
                } else if token.kind == TokenType::Symbol
                    && Some(token.value.as_str()) == self.syntax.operators.concatenate
                {
                    Some("concatenate")
                } else if token.value == "<<" && self.syntax.id != "cpp" {
                    Some("stream")
                } else {
                    None
                };
                let Some(operator) = surface else {
                    return Ok(left);
                };
                self.position += 1;
                let right = self.binary(level + 1)?;
                left = binary(operator, left, right);
                continue;
            };
            let before = self.operator_comments()?;
            if self.value(0) == ".." && self.syntax.id != "lua" {
                return Ok(left);
            }
            if self.value(0) == ".." {
                // Lua's `..` joins text, numbers included. It binds looser
                // than `+` and `-`, to the right: `"a" .. 1 + 2` is "a3".
                self.position += 1;
                let right = self.binary(level)?;
                return Ok(binary("concatenate", left, right));
            }
            // `/` is true division or integer division, depending on the language.
            let operator = arithmetic_operator(&self.syntax, self.value(0), operator);
            let slash = operator == "floorDivide" && self.value(0) == "/";
            self.position += 1;
            let after = self.operator_comments()?;
            let right = self.binary(level + 1)?;
            left = binary(operator, left, right);
            if chained {
                left.set("rattleChain", true);
            }
            chained = self.syntax.id == "rattle"
                && matches!(
                    operator,
                    "less" | "lessOrEqual" | "greater" | "greaterOrEqual" | "equal" | "notEqual"
                );
            if !before.is_empty() {
                left.set("beforeOperator", before);
            }
            if !after.is_empty() {
                left.set("afterOperator", after);
            }
            if slash {
                left.set("slashDivision", true);
            }
        }
    }

    fn plain_unary(&mut self) -> Parsed {
        if self.accept("-") {
            return Ok(negate_operand(self.unary()?));
        }
        let not = self.syntax.operators.not;
        if self.accept("!") || self.accept("not") || self.accept(not) {
            let operand = self.unary()?;
            return Ok(Node::new("Unary")
                .with("operator", "not")
                .with("operand", operand));
        }
        // Read the legacy 32-bit truncation spelling ~~(a / b).
        if self.is("~") && self.is_at("~", 1) {
            self.position += 2;
            let operand = self.unary()?;
            return Ok(Node::new("Call")
                .with("callee", "~~")
                .with("arguments", vec![operand]));
        }
        self.power_expression()
    }

    fn power_expression(&mut self) -> Parsed {
        let id = self.syntax.id;
        let mut left = self.postfix()?;
        let Some(power) = power_symbol(id) else {
            return Ok(left);
        };
        if power != "**" && id != "r" && self.is("**") {
            return Err(GrammarError::syntax(
                format!("Expected \"{power}\" for exponentiation in {id}"),
                self.current().line,
            ));
        }
        while self.accept(power) || (id == "r" && self.accept("**")) {
            let right = self.exponent(id)?;
            left = binary("power", left, right);
            if !left_power(id) {
                break;
            }
        }
        Ok(left)
    }

    fn exponent(&mut self, id: &str) -> Parsed {
        if left_power(id) {
            let start = self.position;
            return if self.accept("-") {
                let exponent = negate_operand(self.postfix()?);
                Ok(self.locate_rule("exponent", start, exponent))
            } else {
                self.postfix()
            };
        }
        if id != "ada" {
            return self.unary();
        }
        let right = self.postfix()?;
        if self.is("**") {
            return Err(GrammarError::syntax(
                "Parenthesize chained powers in ada",
                self.current().line,
            ));
        }
        Ok(right)
    }

    pub(crate) fn postfix(&mut self) -> Parsed {
        self.concrete_rule("postfix", |parser| {
            // Rust map/filter may be lazy iterators or methods on other types.
            let value = parser.dialect.postfix(parser)?;
            let value = if parser.syntax.id == "rust" {
                value
            } else {
                queries::query_call(value, parser.syntax.id)
            };
            parser.objc_postfix(value)
        })
    }

    fn call_arguments(&mut self) -> Parsed<Vec<Node>> {
        // A sole Python generator argument shares the call parentheses.
        if self.syntax.id == "python"
            && let Some(generator) = self.query_primary()?
        {
            return Ok(vec![generator]);
        }
        self.expect("(")?;
        let mut values = Vec::new();
        while !self.is(")") {
            // The inout parameter already carries the passing convention.
            if self.syntax.id == "swift" {
                self.accept("&");
            }
            // Where "=" compares (Pascal, Ada, Visual Basic),
            // `f(a = b)` passes a truth value, not a named argument.
            // Swift and Dart label an argument with ":", print(x,
            // terminator: "").
            if self.kind(0) == TokenType::Name
                && ((self.syntax.operators.equal != Some("=") && self.is_at("=", 1))
                    || (matches!(self.syntax.id, "swift" | "dart") && self.is_at(":", 1)))
            {
                let label = self.next_value()?;
                self.position += 1;
                let value = self.expression()?;
                values.push(
                    Node::new("NamedArgument")
                        .with("name", label)
                        .with("value", value),
                );
            } else {
                values.push(self.expression()?);
            }
            if !self.accept(",") {
                break;
            }
        }
        self.expect(")")?;
        Ok(values)
    }

    pub(crate) fn base_postfix(&mut self) -> Parsed {
        let start = self.position;
        let mut expression = self.primary()?;
        loop {
            let end = self.position;
            let mut offset = 0;
            while self.kind(offset) == TokenType::Newline {
                offset += 1;
            }
            if self.syntax.blocks == Blocks::Braces && self.is_at(".", offset) {
                self.position += offset;
            }
            let indexable = if self.syntax.preserve_borrows {
                matches!(
                    expression.kind.as_str(),
                    "Name" | "Method" | "RattleInvocation" | "Binary" | "RattleBlock"
                ) || crate::formal::arrays::computed_array(&expression.kind)
            } else {
                self.syntax.id == "cpp" && matches!(expression.kind.as_str(), "Call" | "Index")
            };
            if indexable && self.accept("[") {
                if self.syntax.preserve_borrows {
                    expression = self.rattle_index(expression)?;
                    continue;
                }
                expression = Node::new("Index")
                    .with("array", expression)
                    .with("index", self.expression()?);
                self.expect("]")?;
                continue;
            }
            if self.syntax.preserve_borrows && self.accept("?") {
                expression = Node::new("RattleTry").with("operand", expression);
                continue;
            }
            if self.syntax.preserve_borrows && self.is(".") && self.kind(1) == TokenType::Number {
                expression = self.tuple_projection(expression)?;
                continue;
            }
            let member = (self.is(".") && self.syntax.operators.concatenate != Some("."))
                || self.is("::")
                || (self.syntax.id == "php" && self.is("->"));
            if member && self.kind(1) == TokenType::Name {
                if let Some(power) = self.rust_power(start, end, &expression)? {
                    expression = power;
                    continue;
                }
                let separator = self.next_value()?.replace("->", ".");
                let member = self.next_value()?;
                if self.syntax.preserve_borrows
                    && separator == "."
                    && self.is("(")
                    && (matches!(member.as_str(), "clone" | "len") || self.is_at("&", 1))
                {
                    expression = Node::new("RattleMethodCall")
                        .with("receiver", expression)
                        .with("method", member)
                        .with("arguments", self.call_arguments()?);
                    continue;
                }
                if !expression.is("Name")
                    || (self.syntax.preserve_borrows
                        && separator == "."
                        && self.is("::")
                        && matches!(self.value(1), "<" | "<<"))
                {
                    expression = Node::new("Method")
                        .with("receiver", expression)
                        .with("name", member);
                    continue;
                }
                expression = name(format!("{}{separator}{member}", callee_name(&expression)?));
                continue;
            }
            if self.syntax.id == "perl"
                && (expression.is("Call") || expression.is("Invoke"))
                && self.is_at("(", 1)
            {
                self.accept("->");
            }
            if self.syntax.preserve_borrows && self.is("::") && matches!(self.value(1), "<" | "<<")
            {
                let types = super::rattle_contracts::call_types(self)?;
                let mut members = Vec::new();
                while self.is("::") && self.kind(1) == TokenType::Name {
                    self.position += 1;
                    members.push(self.expect_name()?);
                }
                let record = self.is("{")
                    && expression.is("Name")
                    && (start == 0
                        || !matches!(
                            self.tokens[start - 1].value.as_str(),
                            "if" | "while" | "match" | "in"
                        ));
                expression = Node::new("RattleGenericCall")
                    .with("target", expression)
                    .with("typeArguments", types)
                    .with_opt("members", (!members.is_empty()).then_some(members));
                if record {
                    expression = self
                        .record_fields(Node::new("RattleRecord").with("genericPath", expression))?;
                } else if self.is("(") {
                    expression.set("arguments", self.call_arguments()?);
                }
                continue;
            }
            let type_arguments = self.cpp_template_arguments(&expression);
            let pointer_argument = type_arguments
                .is_none()
                .then(|| self.cpp_string_pointer_argument(&expression))
                .flatten();
            if self.is("(") {
                if let Some(target) = self.callable_field(&expression) {
                    expression = target;
                }
                let mut values = self.direct_arguments(&expression)?;
                if let Some(argument) = pointer_argument {
                    if argument.is("Text") {
                        expression = argument;
                        continue;
                    }
                    values[0] = argument;
                }
                if !expression.is("Name") && !expression.is("Method") {
                    expression = Node::new("Invoke")
                        .with("target", expression)
                        .with("arguments", values);
                    continue;
                }
                let (callee, values) = if expression.is("Method") {
                    let method = expression.str("name").unwrap_or_default();
                    let receiver = expression.node("receiver").cloned();
                    (
                        format!(".{method}"),
                        receiver.into_iter().chain(values).collect(),
                    )
                } else {
                    (callee_name(&expression)?, values)
                };
                if self.syntax.id == "nim"
                    && callee == "system.int"
                    && let [literal] = values.as_slice()
                    && literal.is("Number")
                    && literal.str("type") != Some("real")
                    && literal
                        .number("value")
                        .is_some_and(|n| n.fract() == 0.0 && n.abs() <= 9_007_199_254_740_991.0)
                {
                    expression = literal.clone();
                    continue;
                }
                // The portable writer cannot recover nested String constructors.
                let owned = self.syntax.preserve_borrows
                    && matches!(callee.as_str(), "String::new" | "String::from");
                expression = Node::new(if type_arguments.is_some() {
                    "CppTemplateCall"
                } else {
                    "Call"
                })
                .with("callee", callee)
                .with("arguments", values)
                .with_opt("type", owned.then_some("source:String"))
                .with_opt("typeArguments", type_arguments);
                continue;
            }
            // Lua: a call with one text argument needs no parentheses, f "x".
            if self.syntax.id == "lua"
                && expression.is("Name")
                && self.kind(0) == TokenType::Text
                && self.position > 0
                && self.current().line == self.tokens[self.position - 1].line
            {
                let token = self.next()?;
                let argument = self.text_literal(&token)?;
                expression = Node::new("Call")
                    .with("callee", callee_name(&expression)?)
                    .with("arguments", vec![argument]);
                continue;
            }
            return Ok(expression);
        }
    }

    pub(crate) fn primary(&mut self) -> Parsed {
        self.concrete_rule("primary", |parser| {
            if let Some(query) = parser.query_primary()? {
                return Ok(query);
            }
            let dialect = parser.dialect;
            dialect.primary(parser)
        })
    }

    fn plain_primary(&mut self) -> Parsed {
        if let Some(callback) = self.callback_primary()? {
            return Ok(callback);
        }
        let token = self.next()?;
        match token.kind {
            TokenType::Number
                if matches!(self.syntax.id, "python" | "c" | "cpp" | "objc" | "rattle")
                    && !token.value.contains(['.', 'e', 'E']) =>
            {
                // Preserve the original token for rules such as C++ throw
                // typing. Real literals never take the octal path.
                if matches!(self.syntax.id, "c" | "cpp" | "objc")
                    && token.value.len() > 1
                    && token.value.starts_with('0')
                {
                    let value = u64::from_str_radix(&token.value, 8).map_err(|_| {
                        GrammarError::syntax("Unsupported C octal integer", token.line)
                    })?;
                    return Ok(Node::new("Number")
                        .with("value", decimal_integer_value(&value.to_string())));
                }
                return Ok(Node::new("Number")
                    .with("value", decimal_integer_value(&token.value))
                    .with_opt("rattleSuffix", token.rust_integer_suffix));
            }
            TokenType::Number if self.syntax.id == "rattle" => {
                let mut literal = number_literal(&token.value)
                    .with_opt("rattleSuffix", token.rust_integer_suffix);
                // An f64 approximation can cross an f32 rounding boundary.
                if super::numbers::retain_rattle_decimal(&token.value, &literal) {
                    literal.set("rattleDecimal", token.value);
                }
                return Ok(literal);
            }
            TokenType::Number => return Ok(number_literal(&token.value)),
            TokenType::Text => return self.text_literal(&token),
            TokenType::Regex => {
                let pattern = crate::meta::regex_pattern::parse_regex_pattern(&token.value)
                    .map_err(|message| GrammarError::syntax(message, token.line))?;
                return Ok(Node::new("RegexLiteral").with("value", pattern.javascript));
            }
            TokenType::Name if token.sigiled() || self.quoted_zig_name(&token) => {
                return Ok(name(token.value));
            }
            TokenType::Name => {
                if token.value == "fmt"
                    && let Some(literal) = self.nim_template()?
                {
                    return Ok(literal);
                }
                if token.value == "String"
                    && let Some(literal) = self.raw_template()?
                {
                    return Ok(literal);
                }
                return Ok(match token.value.as_str() {
                    "true" => Node::new("Boolean").with("value", true),
                    "false" => Node::new("Boolean").with("value", false),
                    word => match self.syntax.words {
                        Some((yes, _)) if yes == word => Node::new("Boolean").with("value", true),
                        Some((_, no)) if no == word => Node::new("Boolean").with("value", false),
                        _ => name(token.value),
                    },
                });
            }
            TokenType::Symbol if token.value == "(" => {
                return self.evaluation_parenthesized();
            }
            _ => {}
        }
        Err(GrammarError::syntax(
            format!("Unexpected \"{}\" in expression", token.shown()),
            token.line,
        ))
    }
}

fn assignment(variable: String, operator: &str, value: Node) -> Node {
    Node::new("Assignment")
        .with("name", variable)
        .with("operator", operator)
        .with("value", value)
}

fn callee_name(expression: &Node) -> Parsed<String> {
    match expression.str("name") {
        Some(identifier) if expression.is("Name") => Ok(identifier.to_owned()),
        _ => Err(GrammarError::syntax(
            "Only named functions can be called",
            0,
        )),
    }
}

/// A number as written: 1.5, 2.0 and 1e3 are reals, 7 is an integer.
pub fn number_literal(written: &str) -> Node {
    let literal = number(written.parse().unwrap_or(0.0));
    if written.contains(['.', 'e', 'E']) {
        literal.with("type", "real")
    } else {
        literal
    }
}

fn negate_operand(mut operand: Node) -> Node {
    if !operand.is("Number") {
        return Node::new("Unary")
            .with("operator", "negate")
            .with("operand", operand);
    }
    let value = match operand.str("value") {
        Some(digits) => Value::Text(
            digits
                .strip_prefix('-')
                .map_or_else(|| format!("-{digits}"), str::to_owned),
        ),
        None => Value::Number(-operand.number("value").unwrap_or(0.0)),
    };
    // Folding replaces the operand. Let the enclosing unary or exponent
    // production locate the new number, including the minus sign.
    operand.origin = None;
    operand.with("value", value)
}
