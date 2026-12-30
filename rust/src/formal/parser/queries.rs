//! Comprehensions, LINQ clauses and expression lambdas retain their scopes.
use super::{Parsed, Parser};
use crate::formal::lexer::TokenType;
use crate::formal::questions::DOCUMENTATION_PROPERTY;
use crate::meta::map_selections::map_projection;
use crate::meta::queries::{captures_range, query, rewrite_free, row_members};
use crate::meta::{GrammarError, Node, name, walk};

fn pure(expression: &Node) -> bool {
    let mut result = true;
    walk(expression, |current| {
        if ![
            "Number",
            "Text",
            "Boolean",
            "Name",
            "Index",
            "Binary",
            "Unary",
            "ArrayLiteral",
        ]
        .contains(&current.kind.as_str())
        {
            result = false;
        }
    });
    result
}

fn single_statement<'a>(block: &'a Node, kind: &str) -> Option<&'a Node> {
    let statements = block.nodes("statements");
    let [statement] = statements.as_slice() else {
        return None;
    };
    (block.is("Block") && statement.is(kind)).then_some(*statement)
}

fn returned_elements(block: &Node) -> Option<Vec<&Node>> {
    let value = single_statement(block, "Return")?.node("value")?;
    value.is("ArrayLiteral").then(|| value.nodes("elements"))
}

// Only one level is flattened, so a projected array or null remains one value.
fn single_pass_query(source: Node, arguments: &[Node]) -> Option<Node> {
    let [lambda] = arguments else { return None };
    if !lambda.is("BlockLambda")
        || lambda.get("parameterTypes").is_some()
        || lambda.get("returnType").is_some()
    {
        return None;
    }
    let parameters = lambda.texts("parameters");
    let [row] = parameters.as_slice() else {
        return None;
    };
    let branch = single_statement(lambda.node("body")?, "If")?;
    let selected = returned_elements(branch.node("then")?)?;
    let [value] = selected.as_slice() else {
        return None;
    };
    if !returned_elements(branch.node("otherwise")?)?.is_empty() {
        return None;
    }
    let members = |expr: &Node| row_members(expr.clone(), row, Some(*DOCUMENTATION_PROPERTY));
    Some(query(
        source,
        row,
        members(value),
        Some(members(branch.node("condition")?)),
        true,
    ))
}

fn chunk_index<'a>(value: &'a Node, row: &str) -> Option<&'a Node> {
    let array = value.node("array")?;
    if value.is("Index") && array.is("Name") && array.str("name") == Some(row) {
        value.node("index")
    } else {
        None
    }
}

fn unpacks_chunks(source: &Node, row: &str, projection: &Node) -> bool {
    source.is("Call")
        && source.str("callee").is_some_and(|c| c.ends_with(".map"))
        && chunk_index(projection, row)
            .is_some_and(|i| i.is("Number") && i.number("value") == Some(0.0))
}

pub(super) fn query_call(expression: Node, language: &str) -> Node {
    read_call(expression, language, false)
}

fn read_call(expression: Node, language: &str, flatten_map: bool) -> Node {
    if !expression.is("Call") {
        return expression;
    }
    let Some((receiver, method)) = expression
        .str("callee")
        .and_then(|callee| callee.rsplit_once('.'))
    else {
        return expression;
    };
    let mut arguments = expression.node_list("arguments");
    let source = if receiver.is_empty() {
        if arguments.is_empty() {
            return expression;
        }
        arguments.remove(0)
    } else {
        name(receiver)
    };
    let source = query_call(source, language);
    if matches!(language, "javascript" | "typescript")
        && (method == "flatMap" || (flatten_map && method == "map"))
    {
        return single_pass_query(source, &arguments).unwrap_or(expression);
    }
    if ["ToArray", "AsEnumerable"].contains(&method) && arguments.is_empty() && source.is("Query") {
        return source.with("eager", method == "ToArray");
    }
    if !["filter", "map"].contains(&method) || arguments.len() != 1 || !arguments[0].is("Lambda") {
        return expression;
    }
    let lambda = &arguments[0];
    let parameters = lambda.texts("parameters");
    if parameters.len() != 1 {
        return expression;
    }
    let variable = &parameters[0];
    let Some(body) = lambda.node("body") else {
        return expression;
    };
    let body = row_members(body.clone(), variable, Some(*DOCUMENTATION_PROPERTY));
    if method == "filter" {
        return query(source, variable, name(variable), Some(body), true);
    }
    let range = source.str("variable").unwrap_or_default().to_owned();
    let identity = source
        .node("projection")
        .is_some_and(|p| p.is("Name") && p.str("name") == Some(&range));
    if !source.is("Query")
        || !identity
        || !source.node("condition").is_some_and(pure)
        || !pure(&body)
        || captures_range(&body, variable, &range)
    {
        return query(source, variable, body, None, true);
    }
    let projection = rewrite_free(body, variable, &mut |current| {
        if current.is("Name") && current.str("name") == Some(variable) {
            name(&range)
        } else {
            current
        }
    });
    if matches!(language, "javascript" | "typescript")
        && source
            .node("condition")
            .and_then(|c| chunk_index(c, &range))
            .is_some_and(|i| i.is("Text") && i.str("value") == Some("length"))
        && let Some(mapped) = source.node("source")
        && unpacks_chunks(mapped, &range, &projection)
    {
        let result = read_call(mapped.clone(), language, true);
        if result.is("Query") {
            return result;
        }
    }
    source.with("projection", projection)
}

impl Parser {
    // Keep the short-circuit order of successive Python and LINQ filters.
    fn query_filters(&mut self, keyword: &str) -> Parsed<Option<Node>> {
        let mut condition = None;
        while self.accept(keyword) {
            let next = if keyword == "if" {
                self.concrete_rule("expression", |p| p.value_expression(true))?
            } else {
                self.expression()?
            };
            condition = Some(match condition {
                None => next,
                Some(previous) => crate::meta::binary("and", previous, next),
            });
        }
        Ok(condition)
    }

    fn linq_projection(&mut self) -> Parsed {
        let initializer = ["new", "object", "[", "]", "{"];
        if initializer
            .iter()
            .enumerate()
            .all(|(i, token)| self.is_at(token, i))
        {
            self.position += initializer.len();
            return Ok(Node::new("ArrayLiteral").with("elements", self.element_list("}")?));
        }
        self.expression()
    }

    fn query_tokens(&mut self, tokens: &[&str]) -> Parsed<()> {
        for token in tokens {
            self.expect(token)?;
        }
        Ok(())
    }

    fn sigiled_query_name(&mut self) -> Parsed<String> {
        if !self.peek(0).sigiled() {
            return Err(GrammarError::new("Expected a sigiled variable"));
        }
        self.expect_name()
    }

    fn php_map(&mut self, eager: bool) -> Parsed<Node> {
        if eager {
            self.query_tokens(&["array_values", "(", "array_map", "(", "function", "("])?;
        } else {
            self.query_tokens(&["(", "function", "("])?;
            if self.sigiled_query_name()? != "_values" {
                return Err(GrammarError::new("Expected the generator input"));
            }
            self.query_tokens(&[")", "{", "foreach", "("])?;
            if self.sigiled_query_name()? != "_values" {
                return Err(GrammarError::new("Expected the captured input"));
            }
            self.expect("as")?;
        }
        let variable = self.sigiled_query_name()?;
        self.query_tokens(&[")", "{", if eager { "return" } else { "yield" }])?;
        let projection = self.keyed_projection(&variable)?;
        self.query_tokens(&[";", "}"])?;
        if eager {
            self.expect(",")?;
        } else {
            self.query_tokens(&["}", ")", "("])?;
        }
        let source = name(self.sigiled_query_name()?);
        self.expect(")")?;
        if eager {
            self.expect(")")?;
        }
        Ok(query(source, &variable, projection, None, eager))
    }

    fn pull_map(&mut self, php: bool) -> Parsed<Node> {
        self.map_tokens(if php {
            "call_user_func ( function ( $_values ) { $_index = 0 ; return function ( ) use ( $_values , & $_index ) { if ( $_index >= count ( $_values ) ) { return array ( false ) ; }"
        } else {
            "( function ( _values ) { var _index = 0 ; return { next : function ( ) { if ( _index >= _values . length ) { _values = [ ] ; return { done : true } ; } var"
        })?;
        let variable = if php {
            self.sigiled_query_name()?
        } else {
            self.expect_name()?
        };
        if variable == "_index" {
            return Err(GrammarError::new("Cannot shadow the projection index"));
        }
        self.map_tokens(if php {
            "= $_values [ $_index ++ ] ; return array ( true ,"
        } else {
            "= _values [ _index ++ ] ; return { done : false , value :"
        })?;
        let projection = if php {
            self.keyed_projection(&variable)?
        } else {
            self.expression()?
        };
        self.map_tokens(if php {
            ") ; } ; } , array_values ("
        } else {
            "} ; } } ; } ) ("
        })?;
        let source = if php {
            self.sigiled_query_name()?
        } else {
            self.expect_name()?
        };
        self.map_tokens(if php { ") )" } else { ")" })?;
        Ok(query(name(source), &variable, projection, None, false))
    }

    fn generator_map(&mut self) -> Parsed<Node> {
        self.query_tokens(&["(", "function", "*", "(", "_values"])?;
        let annotation = if self.syntax.id == "typescript" {
            self.query_tokens(&[":", "typeof"])?;
            Some(self.expect_name()?)
        } else {
            None
        };
        self.query_tokens(&[")", "{", "for", "(", "const"])?;
        let variable = self.expect_name()?;
        self.query_tokens(&["of", "_values", ")", "{", "yield"])?;
        let projection = self.expression()?;
        self.query_tokens(&[";", "}", "}", ")", "("])?;
        let source = self.expect_name()?;
        self.expect(")")?;
        if annotation.is_some_and(|ty| ty != source) {
            return Err(GrammarError::new("Expected the generator input type"));
        }
        Ok(query(name(source), &variable, projection, None, false))
    }

    fn callback_map(&mut self) -> Parsed<Option<Node>> {
        let id = self.syntax.id;
        let starts = |tokens: &[&str]| tokens.iter().enumerate().all(|(i, t)| self.is_at(t, i));
        let mapped = match id {
            "php"
                if starts(&["call_user_func", "(", "function", "("])
                    && self.value(4) == "_values"
                    && self.value(7) == "_index" =>
            {
                self.pull_map(true)?
            }
            "javascript"
                if starts(&["(", "function", "(", "_values", ")", "{", "var", "_index"]) =>
            {
                self.pull_map(false)?
            }
            "php" if starts(&["array_values", "(", "array_map", "(", "function", "("]) => {
                self.php_map(true)?
            }
            "php"
                if starts(&["(", "function", "("])
                    && self.value(3) == "_values"
                    && self.is_at("foreach", 6) =>
            {
                self.php_map(false)?
            }
            "javascript" | "typescript" if starts(&["(", "function", "*", "(", "_values"]) => {
                self.generator_map()?
            }
            _ => return Ok(None),
        };
        let variable = mapped.str("variable").unwrap_or_default();
        if variable == "_values"
            || !mapped
                .node("projection")
                .is_some_and(|p| map_projection(p, variable, id))
        {
            return Err(GrammarError::new("Expected a direct collection projection"));
        }
        Ok(Some(mapped))
    }

    fn lua_projection(&mut self, variable: &str) -> Parsed<Node> {
        if self.accept("{") {
            self.query_tokens(&["n", "="])?;
            let width = self.next()?;
            let mut elements = Vec::new();
            while self.accept(",") {
                elements.push(self.lua_projection(variable)?);
            }
            self.expect("}")?;
            if width.kind != TokenType::Number || width.value != elements.len().to_string() {
                return Err(GrammarError::new("Expected the packed projection width"));
            }
            return Ok(Node::new("ArrayLiteral").with("elements", elements));
        }
        self.direct_projection(variable)
    }

    fn direct_projection(&mut self, variable: &str) -> Parsed<Node> {
        self.expect(variable)?;
        if !self.accept("[") {
            return Ok(name(variable));
        }
        let r = self.syntax.id == "r";
        if r {
            self.expect("[")?;
        }
        let index = self.expression()?;
        if r {
            self.expect("]")?;
        }
        self.expect("]")?;
        Ok(Node::new("Index")
            .with("array", name(variable))
            .with("index", index))
    }

    fn checked_projection(&mut self, variable: &str) -> Parsed<Node> {
        let projection = self.direct_projection(variable)?;
        if !map_projection(&projection, variable, self.syntax.id) {
            return Err(GrammarError::new("Expected a direct collection projection"));
        }
        Ok(projection)
    }

    fn gml_map(&mut self) -> Parsed<Option<Node>> {
        if self.syntax.id != "gml" {
            return Ok(None);
        }
        let eager = self.is("array_map") && self.is_at("_ut_index", 8);
        if !eager && !(self.is("method") && self.is_at("_ut_rows", 3)) {
            return Ok(None);
        }
        self.map_tokens(if eager {
            "array_map ("
        } else {
            "method ( { _ut_rows :"
        })?;
        let source = name(self.expect_name()?);
        if eager {
            self.map_tokens(", function (")?;
        } else {
            self.map_tokens(", _ut_index : 0 } , function ( ) {")?;
            self.map_tokens("if ( self . _ut_index >= array_length ( self . _ut_rows ) )")?;
            self.map_tokens("{ return [ false , undefined ] ; } var")?;
        }
        let variable = self.expect_name()?;
        self.map_tokens(if eager {
            ", _ut_index ) { return"
        } else {
            "= self . _ut_rows [ self . _ut_index ] ; self . _ut_index += 1 ; return [ true ,"
        })?;
        let result = self.expression()?;
        let projection = if result.is("Call")
            && result.str("callee") == Some("struct_get")
            && result.nodes("arguments").len() == 2
        {
            let args = result.nodes("arguments");
            Node::new("Index")
                .with("array", args[0].clone())
                .with("index", args[1].clone())
        } else if result.is("Name") {
            result
        } else {
            return Err(GrammarError::new("Expected a direct GML struct projection"));
        };
        if variable.starts_with('_') || !map_projection(&projection, &variable, "gml") {
            return Err(GrammarError::new("Expected a direct GML struct projection"));
        }
        self.map_tokens(if eager { "; } )" } else { "] ; } )" })?;
        Ok(Some(query(source, &variable, projection, None, eager)))
    }

    fn typed_map(&mut self) -> Parsed<Option<Node>> {
        let id = self.syntax.id;
        if id == "rust"
            && self.is_at("iter", 2)
            && self.is_at("map", 6)
            && self.is_at("|", 8)
            && (self.is_at("clone", 16) || self.is_at("clone", 13))
        {
            let source = name(self.expect_name()?);
            self.map_tokens(". iter ( ) . map ( |")?;
            let variable = self.expect_name()?;
            self.expect("|")?;
            let projection = self.checked_projection(&variable)?;
            self.map_tokens(". clone ( ) )")?;
            let eager = self.is(".") && self.is_at("collect", 1);
            if eager {
                self.map_tokens(". collect :: < Vec < _ >> ( )")?;
            }
            return Ok(Some(query(source, &variable, projection, None, eager)));
        }
        if id != "go"
            || !self.is("(")
            || !self.is_at("func", 1)
            || !(self.is_at("_rows", 10) || self.is_at("_rows", 15))
        {
            return Ok(None);
        }
        self.expect("(")?;
        let eager = self.is_at("[", 3);
        self.map_tokens(if eager {
            "func ( ) [ ] interface { } { _rows :="
        } else {
            "func ( ) func ( ) ( interface { } , bool ) { _rows :="
        })?;
        let source = name(self.expect_name()?);
        self.map_tokens(if eager {"; _values := make ( [ ] interface { } , len ( _rows ) ) ; for _i ,"} else {"; _i := 0 ; return func ( ) ( interface { } , bool ) { if _i >= len ( _rows ) { return nil , false } ;"})?;
        let variable = self.expect_name()?;
        self.map_tokens(if eager {
            ":= range _rows { _values [ _i ] ="
        } else {
            ":= _rows [ _i ] ; _i ++ ; return"
        })?;
        let projection = self.checked_projection(&variable)?;
        self.map_tokens(if eager {
            "} ; return _values } ) ( )"
        } else {
            ", true } } ) ( )"
        })?;
        Ok(Some(query(source, &variable, projection, None, eager)))
    }

    fn functional_map(&mut self) -> Parsed<Option<Node>> {
        let id = self.syntax.id;
        let (source, variable, eager, projection);
        if id == "julia"
            && self.is("Base")
            && self.is_at(".", 1)
            && (self.is_at("map", 2) || self.is_at("Generator", 2))
            && self.is_at("->", 5)
        {
            eager = self.is_at("map", 2);
            self.map_tokens(if eager {
                "Base . map ("
            } else {
                "Base . Generator ("
            })?;
            variable = self.expect_name()?;
            self.expect("->")?;
            projection = self.checked_projection(&variable)?;
            self.expect(",")?;
            source = name(self.expect_name()?);
            self.expect(")")?;
        } else if id == "r"
            && self.is_at("(", 1)
            && ((self.is("lapply") && self.is_at("function", 4))
                || (self.is("local") && self.is_at("Rows", 3)))
        {
            eager = self.is("lapply");
            self.map_tokens(if eager {
                "lapply ("
            } else {
                "local ( { Rows <-"
            })?;
            source = name(self.expect_name()?);
            self.map_tokens(if eager {", function ("} else {"; Cursor <- 0 ; function ( ) { if ( Cursor >= length ( Rows ) ) return ( list ( done = TRUE ) ) ; Cursor << - Cursor + 1 ;"})?;
            variable = self.expect_name()?;
            self.map_tokens(if eager {
                ")"
            } else {
                "<- Rows [ [ Cursor ] ] ; list ( done = FALSE , value ="
            })?;
            projection = self.checked_projection(&variable)?;
            self.map_tokens(if eager { ")" } else { ") } } )" })?;
        } else {
            return Ok(None);
        }
        Ok(Some(query(source, &variable, projection, None, eager)))
    }

    fn map_tokens(&mut self, syntax: &str) -> Parsed<()> {
        for part in syntax.split_whitespace() {
            if let Some(expected) = part.strip_prefix('$') {
                if self.sigiled_query_name()? != expected {
                    return Err(GrammarError::new("Unexpected projection variable"));
                }
            } else if matches!(part, "0" | "1") {
                let token = self.next()?;
                if token.kind != TokenType::Number || token.value != part {
                    return Err(GrammarError::new("Invalid projection index"));
                }
            } else {
                self.expect(part)?;
            }
        }
        Ok(())
    }

    fn lua_map(&mut self) -> Parsed<Option<Node>> {
        if self.syntax.id != "lua"
            || !["(", "function", "(", "_values", ")", "local"]
                .iter()
                .enumerate()
                .all(|(i, word)| self.is_at(word, i))
        {
            return Ok(None);
        }
        self.position += 6;
        let eager = self.is("_result");
        self.map_tokens(if eager {
            "_result = { n = # _values } ; for _index = 1 , # _values do"
        } else {
            "_index = 0 ; return function ( ) if _index < # _values then _index = _index + 1 ;"
        })?;
        self.expect("local")?;
        let variable = self.expect_name()?;
        self.map_tokens("= _values [ _index ] ;")?;
        self.map_tokens(if eager {
            "_result [ _index ] ="
        } else {
            "return _index ,"
        })?;
        let projection = self.lua_projection(&variable)?;
        if variable.starts_with('_') || !map_projection(&projection, &variable, "lua") {
            return Err(GrammarError::new("Expected a direct collection projection"));
        }
        self.map_tokens(if eager {
            "end ; return _result"
        } else {
            "end end"
        })?;
        self.map_tokens("end ) (")?;
        let source = self.expect_name()?;
        self.expect(")")?;
        Ok(Some(query(
            name(source),
            &variable,
            projection,
            None,
            eager,
        )))
    }

    fn keyed_projection(&mut self, variable: &str) -> Parsed<Node> {
        let perl = self.syntax.id == "perl";
        let php = self.syntax.id == "php";
        let bracketed = (perl || php) && self.accept("[");
        if bracketed || (!perl && self.accept(if php { "array" } else { "List" })) {
            if !bracketed {
                self.expect("(")?;
            }
            let mut elements = Vec::new();
            loop {
                elements.push(self.keyed_projection(variable)?);
                if !self.accept(",") {
                    break;
                }
            }
            self.expect(if bracketed { "]" } else { ")" })?;
            return Ok(Node::new("ArrayLiteral").with("elements", elements));
        }
        let row = if perl || php {
            self.sigiled_query_name()?
        } else {
            self.expect_name()?
        };
        if row != variable {
            return Err(GrammarError::new("Expected the bound query variable"));
        }
        if !self.accept(if perl {
            "->"
        } else if php {
            "["
        } else {
            "("
        }) {
            return Ok(name(variable));
        }
        if perl {
            self.expect("{")?;
        }
        let index = self.expression()?;
        self.expect(if perl {
            "}"
        } else if php {
            "]"
        } else {
            ")"
        })?;
        Ok(Node::new("Index")
            .with("array", name(variable))
            .with("index", index))
    }

    fn perl_map(&mut self) -> Parsed<Option<Node>> {
        let eager =
            self.is("[") && self.is_at("map", 1) && self.is_at("{", 2) && self.is_at("my", 3);
        let lazy = self.is("do")
            && self.is_at("{", 1)
            && self.is_at("my", 2)
            && self.peek(3).value == "_values";
        if !eager && !lazy {
            return Ok(None);
        }
        let source = if eager {
            self.map_tokens("[ map { my")?;
            None
        } else {
            self.map_tokens("do { my $_values =")?;
            let input = self.sigiled_query_name()?;
            self.map_tokens("; my $_index = 0 ; sub { return if $_index >= @ { $_values } ; my")?;
            Some(input)
        };
        let variable = self.sigiled_query_name()?;
        self.map_tokens(if eager {
            "= $_ ;"
        } else {
            "= $_values -> [ $_index ++ ] ; return ("
        })?;
        let projection = self.keyed_projection(&variable)?;
        let source = if let Some(input) = source {
            self.map_tokens(") ; } }")?;
            input
        } else {
            self.map_tokens("} @ {")?;
            let input = self.sigiled_query_name()?;
            self.map_tokens("} ]")?;
            input
        };
        if variable.starts_with('_') || !map_projection(&projection, &variable, "perl") {
            return Err(GrammarError::new("Expected a direct collection projection"));
        }
        Ok(Some(query(
            name(source),
            &variable,
            projection,
            None,
            eager,
        )))
    }

    fn method_map(&mut self) -> Parsed<Option<Node>> {
        let id = self.syntax.id;
        if id == "perl" {
            return self.perl_map();
        }
        if self.kind(0) != TokenType::Name || !self.is_at(".", 1) {
            return Ok(None);
        }
        let starts = |pattern: &str| {
            pattern
                .split_whitespace()
                .enumerate()
                .all(|(index, t)| self.is_at(t, index + 2))
        };
        let (prefix, binding, end) = match id {
            "dart" if starts("map ( (") => ("map ( (", ") =>", ")"),
            "scala" if starts("iterator . map {") => ("iterator . map {", "=>", "}"),
            "groovy" if starts("collect {") => ("collect {", "->", "}"),
            "groovy" if starts("stream ( ) . map {") => ("stream ( ) . map {", "->", "}"),
            _ => return Ok(None),
        };
        let source = name(self.expect_name()?);
        self.expect(".")?;
        self.map_tokens(prefix)?;
        let variable = self.expect_name()?;
        self.map_tokens(binding)?;
        let projection = if id == "scala" {
            self.keyed_projection(&variable)?
        } else {
            self.expression()?
        };
        self.expect(end)?;
        let mut eager = prefix == "collect {";
        if id != "groovy" && self.is(".") && self.is_at("toList", 1) {
            self.map_tokens(if id == "dart" {
                ". toList ( )"
            } else {
                ". toList"
            })?;
            eager = true;
        }
        if !map_projection(&projection, &variable, id) {
            return Err(GrammarError::new("Expected a direct collection projection"));
        }
        Ok(Some(query(source, &variable, projection, None, eager)))
    }

    fn collection_map(&mut self) -> Parsed<Option<Node>> {
        let id = self.syntax.id;
        if !matches!(id, "ruby" | "kotlin" | "swift") || self.kind(0) != TokenType::Name {
            return Ok(None);
        }
        let lazy: &[&str] = if id == "kotlin" {
            &[".", "asSequence", "(", ")"]
        } else {
            &[".", "lazy"]
        };
        let matches = |tokens: &[&str], offset| {
            tokens
                .iter()
                .enumerate()
                .all(|(i, token)| self.is_at(token, i + offset))
        };
        // Swift 1 wraps the source with the global lazy(collection) function.
        let wrapped =
            id == "swift" && matches(&["lazy", "("], 0) && matches(&[")", ".", "map", "{"], 3);
        let (source, eager) = if wrapped {
            self.position += 2;
            let source = name(self.expect_name()?);
            self.position += 4;
            (source, false)
        } else {
            let eager = !matches(lazy, 1);
            let offset = if eager { 1 } else { lazy.len() + 1 };
            if !matches(&[".", "map", "{"], offset) {
                return Ok(None);
            }
            let source = name(self.expect_name()?);
            self.position += offset + 2;
            (source, eager)
        };
        if id == "ruby" {
            self.expect("|")?;
        }
        let variable = self.expect_name()?;
        self.expect(match id {
            "ruby" => "|",
            "kotlin" => "->",
            _ => "in",
        })?;
        let projection = self.expression()?;
        self.expect("}")?;
        if !map_projection(&projection, &variable, id) {
            return Err(GrammarError::new("Expected a direct collection projection"));
        }
        Ok(Some(query(source, &variable, projection, None, eager)))
    }

    pub(super) fn query_primary(&mut self) -> Parsed<Option<Node>> {
        if let Some(mapped) = self.gml_map()? {
            return Ok(Some(mapped));
        }
        if let Some(mapped) = self.typed_map()? {
            return Ok(Some(mapped));
        }
        if let Some(mapped) = self.functional_map()? {
            return Ok(Some(mapped));
        }
        if let Some(mapped) = self.method_map()? {
            return Ok(Some(mapped));
        }
        if let Some(mapped) = self.lua_map()? {
            return Ok(Some(mapped));
        }
        if let Some(mapped) = self.callback_map()? {
            return Ok(Some(mapped));
        }
        if let Some(mapped) = self.collection_map()? {
            return Ok(Some(mapped));
        }
        if self.syntax.id == "csharp" && self.is("from") && self.is_at("in", 2) {
            self.position += 1;
            let mut variable = self.expect_name()?;
            self.expect("in")?;
            let mut source = self.expression()?;
            // A continuation binds the preceding deferred projection as a new range.
            loop {
                let condition = self.query_filters("where")?;
                self.expect("select")?;
                let projection = self.linq_projection()?;
                source = query(
                    source,
                    &variable,
                    row_members(projection, &variable, None),
                    condition.map(|c| row_members(c, &variable, None)),
                    false,
                );
                if !self.accept("into") {
                    return Ok(Some(source));
                }
                variable = self.expect_name()?;
            }
        }
        if self.syntax.id == "python" && (self.is("(") || self.is("[")) {
            let eager = self.is("[");
            let closing = if eager { "]" } else { ")" };
            if self.contains_for(closing) {
                self.position += 1;
                let projection = self.expression()?;
                self.expect("for")?;
                let variable = self.expect_name()?;
                self.expect("in")?;
                let source = self.concrete_rule("expression", |p| p.value_expression(true))?;
                let condition = self.query_filters("if")?;
                self.expect(closing)?;
                return Ok(Some(query(
                    source,
                    &variable,
                    row_members(projection, &variable, Some(*DOCUMENTATION_PROPERTY)),
                    condition.map(|c| row_members(c, &variable, Some(*DOCUMENTATION_PROPERTY))),
                    eager,
                )));
            }
        }
        Ok(None)
    }

    fn contains_for(&self, closing: &str) -> bool {
        let mut depth = 0i64;
        for token in self.tokens.iter().skip(self.position + 1) {
            if token.kind == TokenType::End
                || (depth == 0 && token.kind == TokenType::Symbol && token.value == closing)
            {
                return false;
            }
            if depth == 0 && token.kind == TokenType::Name && token.value == "for" {
                return true;
            }
            if token.kind != TokenType::Symbol {
                continue;
            }
            if ["(", "[", "{"].contains(&token.value.as_str()) {
                depth += 1;
            } else if [")", "]", "}"].contains(&token.value.as_str()) {
                depth -= 1;
            }
        }
        false
    }
}
