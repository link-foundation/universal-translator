mod constant_writes;
mod python_recovery;

use super::{Parsed, Parser};
use crate::formal::objpak_reader::LibrarySource;
use crate::formal::{
    c_array_lengths,
    languages::Syntax,
    lexer::{TokenType, tokenize},
    objpak, objpak_reader, stepped_range,
};
use crate::meta::{GrammarError, Node};

#[derive(Default)]
struct ClosureHandles;

impl Parser {
    pub(crate) fn has_closure_handles(&self) -> bool {
        self.state.get::<ClosureHandles>().is_some()
    }

    pub(crate) fn token_node(&mut self, mut node: Node, token: &super::Token) -> Node {
        if let Some((start, end)) = token.raw_span {
            node.origin = self.source.as_ref().map(|source| source.range(start, end));
            self.productions.push(
                Node::new("Production")
                    .with("rule", "comment")
                    .with("concept", node.kind.clone())
                    .with("start", start as f64)
                    .with("end", end as f64),
            );
        }
        node
    }

    pub(super) fn with_source(mut self, source: &str) -> Self {
        self.source = Some(crate::source_origins::SourceLocator::new(source).into());
        self
    }

    pub(in crate::formal) fn concrete_rule(
        &mut self,
        rule: &str,
        parse: impl FnOnce(&mut Self) -> Parsed,
    ) -> Parsed {
        let start = self.position;
        let result = parse(self)?;
        Ok(self.locate_rule(rule, start, result))
    }

    pub(super) fn locate_rule(&mut self, rule: &str, start: usize, mut result: Node) -> Node {
        let consumed = &self.tokens[start..self.position];
        let first = consumed.iter().find_map(|token| token.raw_span);
        let last = consumed.iter().rev().find_map(|token| token.raw_span);
        if result.origin.is_none()
            && let (Some((start, _)), Some((_, end))) = (first, last)
        {
            result.origin = self.source.as_ref().map(|source| source.range(start, end));
            self.productions.push(
                Node::new("Production")
                    .with("rule", rule)
                    .with("concept", result.kind.clone())
                    .with("start", start as f64)
                    .with("end", end as f64),
            );
        }
        result
    }
}

struct Libraries {
    sql_library: LibrarySource,
    between_bindings: Vec<String>,
    in_bindings: Vec<String>,
    real_library: LibrarySource,
    binary64: LibrarySource,
    text_library: LibrarySource,
    runtime_operations: LibrarySource,
    range_library: LibrarySource,
    library: LibrarySource,
    array_lengths: LibrarySource,
    closures: LibrarySource,
    definitions: Vec<(usize, usize)>,
}

fn source_libraries(source: &str, syntax: &Syntax) -> Result<Libraries, GrammarError> {
    let (sql_library, between_bindings, in_bindings) =
        crate::formal::sql_values::prepare_source(source, syntax);
    let real_library = crate::formal::real_printing::prepare_source(source, syntax);
    let binary64 = crate::formal::real_printing::prepare_binary64_source(source, syntax);
    let text_library = crate::formal::text_building::prepare_source(source, syntax);
    let runtime_operations =
        crate::formal::runtime_operations::prepare_source(source, syntax, &text_library.bindings);
    let range_library = stepped_range::prepare_source(source, syntax);
    let library = objpak_reader::prepare(source, syntax);
    let mut array_lengths = c_array_lengths::prepare_source(source, syntax);
    let closures = crate::formal::subprogram_closures::prepare(source, syntax)?;
    if matches!(syntax.id, "c" | "objc") {
        crate::formal::c_array_storage::prepare(source, &mut array_lengths)?;
        crate::formal::c_closures::prepare(source, &mut array_lengths)?;
    }
    let definitions = library
        .definitions
        .iter()
        .chain(&array_lengths.definitions)
        .chain(&closures.definitions)
        .chain(&sql_library.definitions)
        .chain(&real_library.definitions)
        .chain(&binary64.definitions)
        .chain(&text_library.definitions)
        .chain(&runtime_operations.definitions)
        .chain(&range_library.definitions)
        .copied()
        .collect::<Vec<_>>();
    Ok(Libraries {
        sql_library,
        between_bindings,
        in_bindings,
        real_library,
        binary64,
        text_library,
        runtime_operations,
        range_library,
        library,
        array_lengths,
        closures,
        definitions,
    })
}

pub(crate) fn library_definitions(source: &str, syntax: &Syntax) -> Vec<(usize, usize)> {
    // A partial editing buffer may contain an incomplete library.
    source_libraries(source, syntax)
        .map(|libs| libs.definitions)
        .unwrap_or_default()
}

// Parsing and library contracts share one lossless concrete source record.
pub(super) fn parse_program(source: &str, syntax: &Syntax) -> Parsed {
    let Libraries {
        sql_library,
        between_bindings,
        in_bindings,
        real_library,
        binary64,
        text_library,
        runtime_operations,
        range_library,
        library,
        array_lengths,
        closures,
        definitions,
    } = source_libraries(source, syntax)?;
    let masked = objpak_reader::mask_definitions(source, &definitions);
    // Retry syntax errors only. Keep all library and array validations.
    let retry = |error| {
        if definitions.is_empty() {
            crate::formal::c_pointers::read(source, syntax).ok_or(error)
        } else {
            Err(error)
        }
    };
    let tokens = match tokenize(&masked, syntax) {
        Ok(tokens) => tokens,
        Err(error) => return retry(error),
    };
    let pointers = crate::formal::pointer_aliases::lower(&tokens, syntax.id);
    let input = pointers
        .as_ref()
        .map_or(tokens.as_slice(), |(input, _)| input.as_slice());
    let normalized = crate::formal::rectangular_arrays::flatten(input, syntax.id)?;
    let normalized = if syntax.id == "python" {
        python_recovery::recover(normalized)
    } else {
        normalized
    };
    let normalized = crate::formal::scalar::reader::normalize(normalized, syntax.id)?;
    let normalized = crate::formal::named_parameters::lower(normalized, syntax.id)?;
    let normalized = crate::formal::closure_lists::lower(normalized, syntax.id)?;
    let normalized = crate::formal::stateful_closures::thread_state(normalized, syntax.id)?;
    let mut parser = Parser::new(normalized, syntax.clone()).with_source(source);
    if !closures.bindings.is_empty() {
        parser.state::<ClosureHandles>();
    }
    if syntax.id == "bash" {
        crate::formal::dialects::set_random_draw_bindings(
            &mut parser,
            &runtime_operations.bindings,
        );
    }
    let mut tree = match parser.program() {
        Ok(tree) => tree,
        Err(error) => return retry(error),
    };
    if syntax.id == "c"
        && source.trim() == "continue;"
        && let Some(unit) = crate::formal::c_pointers::read(source, syntax)
    {
        return Ok(unit);
    }
    if let Some((_, bindings)) = pointers {
        tree.set("pointerBindings", bindings);
    }
    parser.validate_results()?;
    parser.validate_rest_calls()?;
    parser.validate_d_references(&tree)?;
    parser.bind_crystal_references(&mut tree)?;
    if syntax.id == "d" && tokens.iter().any(|token| token.value == "~=") {
        crate::formal::c_array_growth::validate_d_appends(&tree)?;
    }
    constant_writes::validate_literals(&tree, &parser.literal_constants, &tokens)?;
    if crate::formal::runtime_operations::requires_complete_draws(syntax.id) {
        let draws = runtime_operations
            .bindings
            .iter()
            .filter(|binding| crate::formal::runtime_operations::is_random_binding(binding))
            .collect::<Vec<_>>();
        if !draws.is_empty() {
            let is_draw_name =
                |callee: &str| draws.iter().any(|name| callee.eq_ignore_ascii_case(name));
            // The Ada reader discards output layout arguments.
            let source_draws = (syntax.id == "ada").then(|| {
                tokens
                    .iter()
                    .filter(|token| token.kind == TokenType::Name && is_draw_name(&token.value))
                    .count()
            });
            crate::formal::runtime_operations::assert_complete_draws(
                &tree,
                syntax.id,
                |node| node.is("Call") && node.str("callee").is_some_and(is_draw_name),
                source_draws,
            )?;
        }
    }
    crate::meta::loop_control::validate(&tree, false)?;
    if matches!(syntax.id, "javascript" | "typescript") {
        constant_writes::validate(&tree)?;
    }
    if !library.bindings.is_empty() {
        tree.set("objpakBindings", library.bindings.clone());
    }
    if !sql_library.bindings.is_empty() {
        tree.set("sqlValueBindings", sql_library.bindings.clone());
    }
    if !between_bindings.is_empty() {
        tree.set("sqlBetweenBindings", between_bindings);
    }
    if !in_bindings.is_empty() {
        tree.set("sqlInBindings", in_bindings);
    }
    if !real_library.bindings.is_empty() {
        tree.set("realPrintingBindings", real_library.bindings.clone());
    }
    if !binary64.bindings.is_empty() {
        tree.set("binary64Bindings", binary64.bindings.clone());
    }
    if !text_library.bindings.is_empty() {
        tree.set("textBuildingBindings", text_library.bindings.clone());
    }
    if !runtime_operations.bindings.is_empty() {
        tree.set("textOperationBindings", runtime_operations.bindings.clone());
    }
    if !range_library.bindings.is_empty() {
        tree.set("steppedRangeBindings", range_library.bindings.clone());
    }
    crate::formal::sql_values::validate_bindings(&tree)?;
    crate::formal::real_printing::validate(&tree, syntax)?;
    crate::formal::real_printing::validate_binary64(&tree)?;
    if syntax.id == "objc" {
        objpak::validate_entries(&tree)?;
    }
    crate::source_origins::register_origins(&mut tree);
    let concrete = objpak_reader::concrete(
        source,
        syntax.id,
        &tokens,
        parser.productions,
        [
            (&library, "objpakLibrary"),
            (&array_lengths, "cArrayLengthLibrary"),
            (&closures, "subprogramClosureLibrary"),
            (&sql_library, "sqlValueLibrary"),
            (&real_library, "realPrintingLibrary"),
            (&binary64, "binary64Library"),
            (&text_library, "textBuildingLibrary"),
            (&runtime_operations, "textOperationLibrary"),
            (&range_library, "steppedRangeLibrary"),
        ],
    );
    let tree = c_array_lengths::read(tree, &array_lengths.bindings)?;
    let tree = crate::formal::subprogram_closures::read(tree, &closures, syntax.id)?;
    Ok(tree.with("syntax", concrete))
}
