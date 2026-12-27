//! Grammar-based translation pipeline:
//!
//! ```text
//! source text --parse--> source tree --understanding rules--> meta program
//!   --type inference--> typed meta program --meaning rules-->
//!   --custom meta layers--> --context rules--> --emit--> target text
//! ```
//!
//! Machine targets (assembly for x86-64 and ARM64, CIL, JVM bytecode, LLVM IR
//! and WebAssembly text) replace the last
//! step: the adapted meta program is lowered to stack machine code and
//! written in the target's assembler syntax. Machine code is also read
//! back: its instructions are lifted into the meta language and continue
//! through type inference and the meaning rules.
//!
//! Every rule list is ordinary data, so callers can add, remove, reorder or
//! decorate rules, and a trace hook sees the tree after every stage.

pub use crate::Mode;
use crate::formal::{common_library, languages, rules};
use crate::meta::{self, GrammarError, Node, Rule, Settings, Trace, Value, apply_rules, library};
use crate::natural;
use crate::questions::dialect as lookup_dialect;
use std::sync::{Arc, LazyLock};

use crate::comment_language::{self, CommentTranslator};
use crate::custom_rules::CustomRules;
pub use crate::detect::Detection;
use crate::formal::versions::{PYTHON_UTF8_DECLARATION, Version, split_version, versions_of};
use crate::formal::{
    lowering::LoweredProgram, machine_reader_jvm_class::read_jvm_class,
    machine_reader_wasm_binary::read_wasm_binary,
};
use crate::fragments;
pub use crate::fragments::{Fragment, FragmentKind};
pub use crate::partial::{PartError, PartStatus, PartialReading, PartialTranslation};
use crate::stages::{
    EmitStage, InferStage, LiftStage, ParseStage, ReadMachineStage, ReadNaturalStage, Stages,
};
use crate::style::{Style, apply_style};

/// How a translation is written.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Options {
    pub mode: Mode,
    /// Print through the calls of the common library in `common-library/`.
    pub common_library: bool,
    /// The required binding for a lookup question. See [`Options::with_question_api`].
    pub question_api: Option<&'static str>,
    /// The natural language to translate the comments to. When the source
    /// and the target are the same programming language, only the comments
    /// change, in place. Set it with [`Options::with_comment_language`].
    pub comment_language: Option<&'static str>,
    /// The natural language the comments are written in (detected when
    /// absent).
    pub comment_from: Option<&'static str>,
    /// The natural language to translate the declared names to. When the
    /// source and the target are the same programming language, only the
    /// names change, in place. Set it with
    /// [`Options::with_identifier_language`].
    pub identifier_language: Option<&'static str>,
    /// The natural language the declared names are written in (detected
    /// when absent).
    pub identifier_from: Option<&'static str>,
    /// Whose layout a partial translation between programming languages
    /// keeps (see [`crate::layout`]).
    pub layout: TextLayout,
    /// The brace placement and indent width the target is written in (as
    /// its emitter writes it when unset); see [`crate::style`].
    pub style: Style,
}

pub use crate::layout::TextLayout;

/// Give a partial translation between programming languages the layout of
/// its source and the map of its lines.
fn with_layout(
    mut result: PartialTranslation,
    source: &str,
    from: &str,
    to: &str,
    options: Options,
) -> Result<PartialTranslation, GrammarError> {
    if natural::is_natural_language(from)
        || natural::is_natural_language(to)
        || lookup_dialect(from)
        || lookup_dialect(to)
    {
        return Ok(result);
    }
    let (from_syntax, to_syntax) = (
        languages::language_syntax(from)?,
        languages::language_syntax(to)?,
    );
    if from_syntax.machine || to_syntax.machine {
        return Ok(result);
    }
    let layout = crate::layout::transfer_layout(
        source,
        &result.text,
        &crate::layout::Marks::of(&from_syntax),
        &crate::layout::Marks::of(&to_syntax),
        options.layout == TextLayout::Source
            && !options.style.is_set()
            && !(from == to
                && options.comment_language.is_some()
                && options.identifier_language.is_none()),
        split_version(to).0,
    );
    if !options.style.is_set() {
        result.text = layout.text;
        result.line_map = layout.lines;
        return Ok(result);
    }
    // A style lays the target out anew: each line of the map (from 0) moves
    // to the line it starts at (from 1).
    let styled = apply_style(&layout.text, &to_syntax, options.style)?;
    result.line_map = layout
        .lines
        .into_iter()
        .map(|(line, target)| (line, styled.starts[target] - 1))
        .collect();
    result.text = styled.text;
    Ok(result)
}

/// Keep the declaration above source-layout whitespace and encode fragments
/// whose non-ASCII code was extracted from a synthetic wrapper.
fn python2_output(
    text: &mut String,
    target: &str,
    line_map: &mut Vec<(usize, usize)>,
    semantic: &mut [(usize, usize)],
) {
    if target != "python@2" {
        return;
    }
    let lines: Vec<&str> = text.split('\n').collect();
    let Some(start) = lines.iter().position(|line| !line.trim().is_empty()) else {
        return;
    };
    let declaration = start + usize::from(lines[start].starts_with("#!"));
    let existing = lines
        .get(declaration)
        .is_some_and(|line| line.trim_end() == PYTHON_UTF8_DECLARATION);
    if !existing && text.is_ascii() {
        return;
    }
    let body = declaration + usize::from(existing);
    let mut header = lines[start..declaration].to_vec();
    let ending = if lines[start].ends_with('\r') {
        "\r"
    } else {
        ""
    };
    let inserted = format!("{PYTHON_UTF8_DECLARATION}{ending}");
    header.push(if existing {
        lines[declaration]
    } else {
        &inserted
    });
    let authored = semantic.iter().any(|&(_, to)| to == declaration);
    line_map.retain(|&(_, to)| !existing || to != declaration || authored);
    for (_, to) in line_map.iter_mut().chain(semantic) {
        *to = if *to < start {
            *to + header.len()
        } else if *to < body {
            *to - start
        } else {
            *to + usize::from(!existing)
        };
    }
    let mut output = header;
    output.extend_from_slice(&lines[..start]);
    output.extend_from_slice(&lines[body..]);
    *text = output.join("\n");
}

/// A whole translation written in the style asked for.
fn styled(mut text: String, to: &str, style: Style) -> Result<String, GrammarError> {
    if style.is_set() && !natural::is_natural_language(to) && !lookup_dialect(to) {
        let syntax = languages::language_syntax(to)?;
        if !syntax.machine {
            text = apply_style(&text, &syntax, style)?.text;
        }
    }
    python2_output(&mut text, to, &mut Vec::new(), &mut []);
    Ok(text)
}

impl Options {
    /// The options that also translate the comments to the natural language
    /// `to`, from `from` (detected when `None`).
    pub fn with_comment_language(
        mut self,
        to: &str,
        from: Option<&str>,
    ) -> Result<Self, GrammarError> {
        let known = |id: &str| {
            natural::natural_language(id)
                .map(|language| language.id.as_str())
                .map_err(GrammarError::new)
        };
        self.comment_language = Some(known(to)?);
        self.comment_from = from.map(known).transpose()?;
        Ok(self)
    }

    /// The options that also translate the declared names to the natural
    /// language `to`, from `from` (detected when `None`).
    pub fn with_identifier_language(
        mut self,
        to: &str,
        from: Option<&str>,
    ) -> Result<Self, GrammarError> {
        let known = |id: &str| {
            natural::natural_language(id)
                .map(|language| language.id.as_str())
                .map_err(GrammarError::new)
        };
        self.identifier_language = Some(known(to)?);
        self.identifier_from = from.map(known).transpose()?;
        Ok(self)
    }
}

/// The grammar translator with its rule layers.
#[derive(Clone)]
pub struct Translator {
    pub understanding: Vec<Rule>,
    pub meaning: Vec<Rule>,
    pub context: Vec<Rule>,
    /// Custom meta-to-meta layers that run before the context rules.
    pub layers: Vec<Vec<Rule>>,
    pub trace: Option<Trace>,
    /// Rules given as data (see [`crate::custom_rules`]).
    pub rules: Arc<CustomRules>,
    /// Translates comments to a comment language (the comment dictionary
    /// when absent).
    pub comment_translator: Option<CommentTranslator>,
    /// The replaceable stages (parser, readers, emitters) with their
    /// decorators; see the `decorate_*` methods.
    pub stages: Stages,
}

impl Default for Translator {
    fn default() -> Self {
        Translator {
            understanding: rules::understanding_rules(),
            meaning: rules::meaning_rules(),
            context: rules::context_rules(),
            layers: Vec::new(),
            trace: None,
            rules: Arc::default(),
            comment_translator: None,
            stages: Stages::default(),
        }
    }
}

impl Translator {
    /// A translator with the default rule layers.
    pub fn new() -> Self {
        Self::default()
    }

    /// The translator with a trace hook.
    pub fn with_trace(mut self, trace: impl Fn(&str, &Node) + Send + Sync + 'static) -> Self {
        self.trace = Some(Arc::new(trace));
        self
    }

    /// The translator with one more custom meta layer.
    pub fn with_layer(mut self, layer: Vec<Rule>) -> Self {
        self.layers.push(layer);
        self
    }

    /// The same translator with other data rules.
    pub fn with_rules(mut self, rules: CustomRules) -> Self {
        self.rules = Arc::new(rules);
        self
    }

    /// The same translator with another comment translator, such as a
    /// machine translation service: `(text, from, to) -> text`.
    pub fn with_comment_translator(
        mut self,
        translate: impl Fn(&str, &str, &str) -> Result<String, String> + Send + Sync + 'static,
    ) -> Self {
        self.comment_translator = Some(Arc::new(translate));
        self
    }

    /// The translator with a decorator around the parser: it receives the
    /// inner parser and returns the wrapped one. Decorators compose in the
    /// order they are added; the last added is the outermost.
    pub fn decorate_parse(mut self, decorator: impl FnOnce(ParseStage) -> ParseStage) -> Self {
        self.stages.parse = decorator(self.stages.parse.clone());
        self
    }

    /// The translator with a decorator around type inference.
    pub fn decorate_infer(mut self, decorator: impl FnOnce(InferStage) -> InferStage) -> Self {
        self.stages.infer = decorator(self.stages.infer.clone());
        self
    }

    /// The translator with a decorator around lifting machine instructions
    /// to the meta language.
    pub fn decorate_lift(mut self, decorator: impl FnOnce(LiftStage) -> LiftStage) -> Self {
        self.stages.lift = decorator(self.stages.lift.clone());
        self
    }

    /// The translator with a decorator around the machine code reader.
    pub fn decorate_read_machine(
        mut self,
        decorator: impl FnOnce(ReadMachineStage) -> ReadMachineStage,
    ) -> Self {
        self.stages.read_machine = decorator(self.stages.read_machine.clone());
        self
    }

    /// The translator with a decorator around the natural language reader.
    pub fn decorate_read_natural(
        mut self,
        decorator: impl FnOnce(ReadNaturalStage) -> ReadNaturalStage,
    ) -> Self {
        self.stages.read_natural = decorator(self.stages.read_natural.clone());
        self
    }

    /// The translator with a decorator around the programming language
    /// emitter.
    pub fn decorate_emit(mut self, decorator: impl FnOnce(EmitStage) -> EmitStage) -> Self {
        self.stages.emit = decorator(self.stages.emit.clone());
        self
    }

    /// The translator with a decorator around the machine code emitter.
    pub fn decorate_emit_machine(mut self, decorator: impl FnOnce(EmitStage) -> EmitStage) -> Self {
        self.stages.emit_machine = decorator(self.stages.emit_machine.clone());
        self
    }

    /// The translator with a decorator around the natural language writer.
    pub fn decorate_write_natural(
        mut self,
        decorator: impl FnOnce(EmitStage) -> EmitStage,
    ) -> Self {
        self.stages.write_natural = decorator(self.stages.write_natural.clone());
        self
    }

    pub(crate) fn comment_translator(&self) -> CommentTranslator {
        self.comment_translator
            .clone()
            .unwrap_or_else(comment_language::dictionary_translator)
    }

    /// The comments can be in a natural language of their own.
    fn in_comment_language(&self, program: Node, options: Options) -> Result<Node, GrammarError> {
        match options.comment_language {
            Some(to) => comment_language::translate_program_comments(
                program,
                options.comment_from,
                to,
                &self.comment_translator(),
            ),
            None => Ok(program),
        }
    }

    /// The declared names can be words of a natural language of their own
    /// too.
    fn in_identifier_language(
        &self,
        program: Node,
        options: Options,
    ) -> Result<Node, GrammarError> {
        match options.identifier_language {
            Some(to) => crate::identifier_language::translate_program_identifiers(
                program,
                options.identifier_from,
                to,
                &self.comment_translator(),
            ),
            None => Ok(program),
        }
    }

    /// Same code, other comment or identifier language: change only the
    /// comments and the declared names, in place, so every other character
    /// of the code stays. `None` when only the meta program can rename.
    fn in_place(
        &self,
        source: &str,
        language: &str,
        options: Options,
    ) -> Result<Option<String>, GrammarError> {
        let mut text = source.to_owned();
        if let Some(to) = options.identifier_language {
            let declared = crate::formal::names::declared_names(&self.to_meta(source, language)?);
            match crate::identifier_language::translate_identifiers(
                &text,
                language,
                &declared,
                options.identifier_from,
                to,
                &self.comment_translator(),
            )? {
                Some(renamed) => text = renamed,
                None => return Ok(None),
            }
        }
        match options.comment_language {
            Some(to) => self
                .translate_comments(&text, language, options.comment_from, to)
                .map(Some),
            None => Ok(Some(text)),
        }
    }

    /// Translate the comments of a source text in place, keeping every
    /// other character. `from` is detected when absent.
    pub fn translate_comments(
        &self,
        source: &str,
        language: &str,
        from: Option<&str>,
        to: &str,
    ) -> Result<String, GrammarError> {
        comment_language::translate_comments_with(
            source,
            language,
            from,
            to,
            &self.comment_translator(),
        )
    }

    fn report(&self, stage: &str, tree: &Node) {
        if let Some(trace) = &self.trace {
            trace(stage, tree);
        }
    }

    /// Read a source text into a typed meta program, with what its reading
    /// lost marked.
    pub fn to_meta(&self, text: &str, from: &str) -> Result<Node, GrammarError> {
        crate::emission_map::source_records(|| self.read_source(text, from))
            .map(crate::meta::imprecision::mark_imprecision)
            .map(|tree| meta::source_layout::retain(tree, text, from))
    }

    /// Read the supported WebAssembly version 1 binary instructions.
    pub fn to_meta_wasm(&self, bytes: &[u8]) -> Result<Node, GrammarError> {
        self.type_binary(&read_wasm_binary(bytes)?, "wat")
    }

    /// Read the supported straight-line JVM class file instructions.
    pub fn to_meta_jvm_class(&self, bytes: &[u8]) -> Result<Node, GrammarError> {
        self.type_binary(&read_jvm_class(bytes)?, "jvm")
    }

    fn type_binary(&self, machine: &LoweredProgram, from: &str) -> Result<Node, GrammarError> {
        let settings = Settings {
            from: from.to_owned(),
            to: from.to_owned(),
            target: from.to_owned(),
            mode: Mode::default(),
        };
        self.type_machine(machine, None, &settings)
            .map(crate::meta::imprecision::mark_imprecision)
    }

    fn type_machine(
        &self,
        machine: &LoweredProgram,
        source: Option<&str>,
        settings: &Settings,
    ) -> Result<Node, GrammarError> {
        let decoded = crate::formal::machine_closures::read((self.stages.lift)(machine)?)?;
        let raw = meta::for_each::raise_for_each(crate::formal::machine_workers::read(
            crate::formal::machine_objects::read(decoded)?,
        )?);
        let lifted = rules::infer_mutability(crate::formal::c_array_growth::raise_inferred(raw));
        // The concrete record here is only for an active trace.
        if let (Some(source), Some(trace)) = (source, &self.trace) {
            trace(
                "parsed",
                &crate::source_syntax::source_tree(source, &settings.from, &lifted),
            );
        }
        self.report("lifted", &lifted);
        let typed = apply_rules((self.stages.infer)(lifted), &self.meaning, settings);
        self.report("typed", &typed);
        Ok(typed)
    }

    fn read_source(&self, text: &str, from: &str) -> Result<Node, GrammarError> {
        let source = &self.rules.source(text, from);
        if let Some(lookup) = crate::questions::read_source(source, from, self.trace.as_ref()) {
            return Ok(lookup);
        }
        if natural::is_natural_language(from) {
            // Sentence reading supplies semantics alongside the concrete record.
            let language = match self.rules.natural_language(from) {
                Some(language) => language,
                None => natural::natural_language(from).map_err(GrammarError::new)?,
            };
            let read = (self.stages.read_natural)(source, from, language)?;
            let read = rules::infer_mutability(read);
            if let Some(trace) = &self.trace {
                trace(
                    "parsed",
                    &crate::source_syntax::source_tree(source, from, &read),
                );
            }
            self.report("read", &read);
            let settings = Settings {
                from: from.to_owned(),
                to: from.to_owned(),
                target: from.to_owned(),
                mode: Mode::default(),
            };
            let typed = apply_rules((self.stages.infer)(read), &self.meaning, &settings);
            self.report("typed", &typed);
            return Ok(typed);
        }
        let syntax = languages::language_syntax(from)?;
        // The reading rules see the version: `swift@1` reads `print` as
        // output without a line end, like the JavaScript reader.
        let settings = Settings {
            from: from.to_owned(),
            to: from.to_owned(),
            target: from.to_owned(),
            mode: Mode::default(),
        };
        if syntax.machine {
            // Instruction reading and lifting retain the concrete source record.
            let machine = (self.stages.read_machine)(source, from)?;
            return self.type_machine(&machine, Some(source), &settings);
        }
        let source_tree = (self.stages.parse)(source, &syntax)?;
        self.report("parsed", &source_tree);
        let concrete = (source == text)
            .then(|| source_tree.node("syntax").cloned())
            .flatten();
        let meta = apply_rules(source_tree, &self.understanding, &settings);
        self.report("understood", &meta);
        let meta = meta.with("memberLanguage", from);
        let inferred = self.infer_formal(meta, from);
        let inferred = if matches!(syntax.id, "c" | "objc" | "java") {
            crate::formal::wide_accumulators::check_casts(inferred, syntax.id)?
        } else if syntax.id == "python" {
            crate::formal::runtime_operations::check_python_slices(inferred, from)?
        } else if matches!(syntax.id, "javascript" | "typescript") {
            crate::formal::arrays::check_filled_array_lengths(inferred)?
        } else {
            inferred
        };
        let typed = apply_rules(inferred, &self.meaning, &settings);
        let typed = if matches!(syntax.id, "c" | "objc") {
            crate::meta::evaluation_order::raise_arrays(typed)
        } else {
            typed
        };
        let typed = if crate::formal::objects::syntax(from).closures
            && crate::formal::machine_closures::encoded(&typed)
        {
            self.infer_formal(crate::formal::machine_closures::read(typed)?, from)
        } else {
            typed
        };
        let typed = if crate::formal::objects::syntax(from).handle.is_some() {
            crate::formal::machine_objects::read(typed)?
        } else {
            typed
        };
        self.report("typed", &typed);
        let mut typed = typed;
        typed.syntax = concrete.map(Arc::new);
        Ok(typed)
    }

    /// Write a meta program in a language or machine target. `from` names
    /// the source language (the target itself when absent).
    pub fn from_meta(
        &self,
        meta: &Node,
        to: &str,
        from: Option<&str>,
        mode: Mode,
    ) -> Result<String, GrammarError> {
        let options = Options {
            mode,
            ..Options::default()
        };
        self.from_meta_with(meta, to, from, options)
    }

    /// [`Translator::from_meta`] with all translation options.
    pub fn from_meta_with(
        &self,
        meta: &Node,
        to: &str,
        from: Option<&str>,
        options: Options,
    ) -> Result<String, GrammarError> {
        let complete = self.complete_meta(meta, to, from);
        let adapted = self.adapt(&complete, to, from, options)?;
        self.write_with(&adapted, to, from, options)
    }

    /// A meta program given from outside may be written in its general
    /// form (calls to the standard library), hold the readings of its
    /// nested texts and leave out empty lists and types.
    fn complete_meta(&self, meta: &Node, to: &str, from: Option<&str>) -> Node {
        if meta.is("SequenceProgram") {
            return self.complete_meta(&meta.to_dictionary(), to, from);
        }
        let mut special =
            rules::infer_compound_mutability(library::specialize(crate::nesting::unnest(meta)));
        if special.is("Program") {
            for field in ["comments", "imports", "functions"] {
                if special.get(field).is_none() {
                    special.set(field, Value::List(Vec::new()));
                }
            }
        }
        let settings = Settings {
            from: split_version(from.unwrap_or(to)).0.to_owned(),
            to: split_version(to).0.to_owned(),
            target: to.to_owned(),
            mode: Mode::default(),
        };
        apply_rules(
            self.infer_formal(special, &settings.from),
            &self.meaning,
            &settings,
        )
    }

    fn infer_formal(&self, mut program: Node, from: &str) -> Node {
        if meta::runtime_operations::uses_native_byte_text(split_version(from).0) {
            program.set("nativeByteText", true);
        }
        (self.stages.infer)(program)
    }

    /// The settings of the rules for a target: the rules adapt to the
    /// language; only writing depends on its version.
    fn settings_of(
        to: &str,
        from: Option<&str>,
        options: Options,
    ) -> Result<Settings, GrammarError> {
        let natural = natural::is_natural_language(to);
        if natural && options.common_library {
            return Err(GrammarError::new(format!(
                "Natural languages have no common library ({to})"
            )));
        }
        let syntax = if natural || lookup_dialect(to) {
            None
        } else {
            Some(languages::language_syntax(to)?)
        };
        let machine = syntax.as_ref().is_some_and(|syntax| syntax.machine);
        if options.common_library && languages::language_syntax(to).is_ok_and(|s| s.id == "sql") {
            return Err(GrammarError::new(format!(
                "Query targets have no common library ({to})"
            )));
        }
        if options.common_library
            && syntax
                .as_ref()
                .is_some_and(|s| languages::SCALAR_LANGUAGE_IDS.contains(&s.id))
        {
            return Err(GrammarError::new(format!(
                "Scalar targets have no common library ({to})"
            )));
        }
        if options.common_library && machine {
            return Err(GrammarError::new(format!(
                "Machine targets have no common library ({to})"
            )));
        }
        // Words carry no syntax of their own, so a program read from words
        // is adapted as if it had been written in the target language.
        let from = from.filter(|from| !natural::is_natural_language(from));
        Ok(Settings {
            from: split_version(from.unwrap_or(to)).0.to_owned(),
            to: split_version(to).0.to_owned(),
            target: to.to_owned(),
            mode: options.mode,
        })
    }

    /// The program after the custom layers and the meta layers: meta -> meta
    /// transformations, which see the target independent program before the
    /// context rules adapt it to the target.
    fn transform(&self, meta: &Node, settings: &Settings) -> Node {
        self.layers
            .iter()
            .chain(&self.rules.layers())
            .fold(meta.clone(), |current, layer| {
                apply_rules(current, layer, settings)
            })
    }

    /// Refuse a program the common library route cannot write faithfully.
    fn require_route_support(transformed: &Node, to: &str) -> Result<(), GrammarError> {
        meta::ontology::require_concept_support(
            transformed,
            to,
            support_groups(),
            meta::ontology::COMMON_LIBRARY_ROUTE,
        )
    }

    /// Run the custom layers and the context rules for a target. A natural
    /// target receives the transformed program, since it has no syntax to
    /// adapt to.
    pub fn adapt(
        &self,
        meta: &Node,
        to: &str,
        from: Option<&str>,
        options: Options,
    ) -> Result<Node, GrammarError> {
        let natural = natural::is_natural_language(to);
        if lookup_dialect(to)
            && (crate::questions::lookup(meta).is_none() || options.common_library)
        {
            return Err(GrammarError::new(format!(
                "Expected one lookup question for {to}"
            )));
        }
        let settings = Self::settings_of(to, from, options)?;
        let mut transformed = self.transform(meta, &settings);
        // The common library route is one more meta layer, run last; the
        // declarations naming the route refuse the program before it is
        // taken.
        if options.common_library {
            Self::require_route_support(&transformed, to)?;
            transformed = common_library::use_common_library(transformed)?;
        }
        let transformed = self.in_identifier_language(transformed, options)?;
        self.report("transformed", &transformed);
        if crate::questions::lookup(&transformed).is_some() {
            return Ok(transformed);
        }
        let transformed = if matches!(settings.to.as_str(), "python" | "javascript" | "typescript")
        {
            crate::meta::evaluation_order::raise(transformed)
        } else {
            transformed
        };
        let transformed = crate::meta::integer_arithmetic::lower(transformed, &settings)?;
        if natural {
            return self.in_comment_language(transformed, options);
        }
        let object_syntax = crate::formal::objects::syntax(&settings.target);
        let transformed = if let Some(handle) = object_syntax.handle.as_deref() {
            let objects =
                crate::formal::machine_objects::lower_for(transformed, handle, &settings.to)?;
            if object_syntax.closures {
                crate::formal::machine_closures::lower_formal(objects, handle, &settings.to)
            } else {
                objects
            }
        } else {
            transformed
        };
        let sequenced = crate::meta::evaluation_order::lower(transformed, &settings);
        // Encode the synthetic cursor with the other machine names.
        let sequenced = if languages::supports_machine_array_parameters(&settings.to) {
            crate::formal::c_array_growth::bounded_growth(sequenced, false)
        } else {
            sequenced
        };
        let adapted = crate::formal::cpp_library::adapt_native_c_program(
            apply_rules(sequenced, &self.context, &settings),
            &settings,
        );
        let adapted = if matches!(
            settings.to.as_str(),
            "c" | "objc" | "ada" | "pascal" | "zig"
        ) {
            crate::formal::c_closures::lower(
                adapted,
                if settings.to == "objc" {
                    "c"
                } else {
                    &settings.to
                },
            )
        } else if machine_target_ids().contains(&settings.to.as_str()) {
            crate::formal::machine_closures::lower(crate::formal::machine_objects::lower(
                crate::formal::machine_workers::lower(adapted)?,
            )?)
        } else {
            adapted
        };
        let adapted = if crate::formal::c_array_growth::uses_fixed_append_storage(&settings.to) {
            crate::formal::c_array_growth::local_growth(
                crate::formal::c_array_growth::bounded_growth(adapted, false),
                &settings.to,
                false,
            )
        } else if matches!(settings.to.as_str(), "ada" | "bash" | "pascal" | "zig") {
            crate::formal::c_array_growth::local_growth(adapted, &settings.to, false)
        } else if settings.to == "sql" {
            crate::meta::sql_values::lower_output(adapted)
        } else {
            adapted
        };
        // Scala needs both bounded storage and conditional loop restarts.
        let adapted = if crate::meta::loop_control::uses_conditional_restart(&settings.to) {
            crate::meta::loop_control::lower_conditional_restarts(adapted)
        } else {
            adapted
        };
        self.report("adapted", &adapted);
        self.in_comment_language(adapted, options)
    }

    /// Write an adapted program in a language, a machine target or words.
    pub fn write(&self, adapted: &Node, to: &str) -> Result<String, GrammarError> {
        self.write_from(adapted, to, None)
    }

    /// The capabilities a program needs that a translation does not support
    /// (data/ontology/support.lino): what [`Translator::translate`] would
    /// refuse, each with its reason, or an empty list when the whole program
    /// can be written. The common library route is checked before the
    /// target, so its refusals come first.
    pub fn unsupported_concepts(
        &self,
        source: &str,
        from: &str,
        to: &str,
        options: Options,
    ) -> Result<Vec<(String, String)>, GrammarError> {
        if module_enabled(from, to, options) && crate::rust_python::translate(source).is_some() {
            return Ok(Vec::new());
        }
        let meta = self.to_meta(source, from)?;
        self.unsupported_concepts_of_meta(&meta, to, Some(from), options)
    }

    /// The capabilities a program read by [`Translator::to_meta`] needs
    /// that a translation does not support: what [`Translator::from_meta`]
    /// would refuse, with the reason. A program is read once and asked
    /// about every target.
    pub fn unsupported_concepts_of_meta(
        &self,
        meta: &Node,
        to: &str,
        from: Option<&str>,
        options: Options,
    ) -> Result<Vec<(String, String)>, GrammarError> {
        if let Some(lookup) = crate::questions::lookup(meta) {
            crate::questions::write(lookup, to, options.question_api)?;
            return Ok(Vec::new());
        }
        let route = if options.common_library && !natural::is_natural_language(to) {
            let settings = Self::settings_of(to, from, options)?;
            meta::ontology::unsupported_concepts(
                &self.transform(meta, &settings),
                to,
                support_groups(),
                meta::ontology::COMMON_LIBRARY_ROUTE,
            )
        } else {
            Vec::new()
        };
        let plain = Options {
            common_library: false,
            ..options
        };
        let adapted = self.adapt(meta, to, from, plain)?;
        let own = meta::ontology::unsupported_concepts(
            &adapted,
            to,
            support_groups(),
            Self::support_route(to, from),
        );
        let mut found = route.clone();
        found.extend(
            own.into_iter()
                .filter(|(concept, _)| route.iter().all(|(first, _)| first != concept)),
        );
        Ok(found)
    }

    /// Whether the support declarations apply: words can describe any
    /// program, and a language can write back what was read from it;
    /// another language cannot write every concept.
    fn support_route(to: &str, from: Option<&str>) -> meta::ontology::Route<'static> {
        let read_back = from.is_some_and(|from| split_version(from).0 == split_version(to).0);
        meta::ontology::Route {
            read_back: read_back || natural::is_natural_language(to),
            ..Default::default()
        }
    }

    /// Refuse a program the target cannot write faithfully.
    pub(crate) fn require_support(
        &self,
        adapted: &Node,
        to: &str,
        from: Option<&str>,
    ) -> Result<(), GrammarError> {
        meta::ontology::require_concept_support(
            adapted,
            to,
            support_groups(),
            Self::support_route(to, from),
        )
    }

    /// [`Translator::write`] for a program read from a source language: a
    /// language writes back what was read from it without the support check
    /// another target needs.
    pub fn write_from(
        &self,
        adapted: &Node,
        to: &str,
        from: Option<&str>,
    ) -> Result<String, GrammarError> {
        self.write_with(adapted, to, from, Options::default())
    }

    pub(crate) fn write_with(
        &self,
        adapted: &Node,
        to: &str,
        from: Option<&str>,
        options: Options,
    ) -> Result<String, GrammarError> {
        if let Some(lookup) = crate::questions::lookup(adapted) {
            let text = crate::questions::write(lookup, to, options.question_api)?;
            return Ok(self.rules.output(&text, to));
        }
        self.require_support(adapted, to, from)?;
        let written = if natural::is_natural_language(to) {
            (self.stages.write_natural)(adapted, to)?
        } else if languages::language_syntax(to)?.machine {
            (self.stages.emit_machine)(adapted, to)?
        } else {
            (self.stages.emit)(adapted, to)?
        };
        Ok(self.rules.output(&written, to))
    }

    /// Emit an adapted program in a programming language, with the output
    /// rules.
    pub fn emit_text(&self, adapted: &Node, to: &str) -> Result<String, GrammarError> {
        Ok(self.rules.output(&(self.stages.emit)(adapted, to)?, to))
    }

    /// Comments that stand on their own as statements of the target.
    pub fn write_notes(&self, texts: &[String], to: &str) -> Result<String, GrammarError> {
        fragments::write_notes(self, texts, to)
    }

    /// Read as much of a text as the grammar covers.
    pub fn parse_partial(&self, source: &str, from: &str) -> Result<PartialReading, GrammarError> {
        crate::partial::parse_partial(self, source, from)
    }

    /// Translate every part that can be translated and mark the rest as
    /// comments of the target. `fragment` reads the whole text as a
    /// fragment first. Machine code is read and written as whole programs
    /// only.
    pub fn translate_partial(
        &self,
        source: &str,
        from: &str,
        to: &str,
        options: Options,
        fragment: bool,
    ) -> Result<PartialTranslation, GrammarError> {
        let (result, emissions) = crate::emission_map::capture(|| {
            let whole_only = machine_target_ids().contains(&to)
                || lookup_dialect(from)
                || lookup_dialect(to)
                || (!natural::is_natural_language(from)
                    && languages::language_syntax(from)?.machine);
            let whole = if source.trim().is_empty() {
                Ok(source.to_owned())
            } else if fragment {
                fragments::translate_fragment(self, source, from, to, options)
            } else {
                self.translate_plain(source, from, to, options)
            };
            let result = match whole {
                Ok(text) => {
                    let lines = source
                        .split('\n')
                        .filter(|line| !line.trim().is_empty())
                        .count();
                    PartialTranslation {
                        region_map: Vec::new(),
                        text,
                        line_map: Vec::new(),
                        complete: true,
                        errors: Vec::new(),
                        lines,
                        read_lines: lines,
                        coverage: 1.0,
                        prose: Vec::new(),
                    }
                }
                Err(error) if whole_only => return Err(error),
                Err(_) => {
                    let parts = crate::partial::translate_partial(self, source, from, to, options)?;
                    if module_enabled(from, to, options) && !parts.complete {
                        recover_module(source, parts)
                    } else {
                        parts
                    }
                }
            };
            with_layout(result, source, from, to, options)
        });
        let mut result = result?;
        let mut semantic =
            crate::emission_map::emitted_map(&emissions, source, &result.text, split_version(to).0);
        python2_output(&mut result.text, to, &mut result.line_map, &mut semantic);
        result.line_map = crate::emission_map::merge(semantic, result.line_map);
        result.region_map =
            crate::region_map::region_map(self, source, &result.text, from, to, &result.line_map);
        Ok(result)
    }

    /// Rank the languages a text may be written in, likeliest first, and
    /// keep the best `limit` partial reads (5 by default in JavaScript).
    pub fn detect_language(&self, source: &str, limit: usize) -> Vec<Detection> {
        crate::detect::detect_language(self, source, limit)
    }

    /// Read a complete fragment: a whole program, definitions or
    /// statements.
    pub fn parse_fragment(&self, source: &str, from: &str) -> Result<Fragment, GrammarError> {
        fragments::parse_fragment(self, source, from)
    }

    /// Translate a complete fragment into the same kind of fragment.
    pub fn translate_fragment(
        &self,
        source: &str,
        from: &str,
        to: &str,
        options: Options,
    ) -> Result<String, GrammarError> {
        let text = fragments::translate_fragment(self, source, from, to, options)?;
        styled(text, to, options.style)
    }

    /// Translate a source text from one language to another.
    pub fn translate(
        &self,
        source: &str,
        from: &str,
        to: &str,
        mode: Mode,
    ) -> Result<String, GrammarError> {
        let options = Options {
            mode,
            ..Options::default()
        };
        self.translate_with(source, from, to, options)
    }

    /// [`Translator::translate`] with all translation options.
    pub fn translate_with(
        &self,
        source: &str,
        from: &str,
        to: &str,
        options: Options,
    ) -> Result<String, GrammarError> {
        let text = self.translate_plain(source, from, to, options)?;
        styled(text, to, options.style)
    }

    /// Translate a WebAssembly version 1 binary into a text target.
    pub fn translate_wasm(
        &self,
        bytes: &[u8],
        to: &str,
        options: Options,
    ) -> Result<String, GrammarError> {
        self.write_binary(self.to_meta_wasm(bytes)?, "wat", to, options)
    }

    /// Translate a supported JVM class file into a text target.
    pub fn translate_jvm_class(
        &self,
        bytes: &[u8],
        to: &str,
        options: Options,
    ) -> Result<String, GrammarError> {
        self.write_binary(self.to_meta_jvm_class(bytes)?, "jvm", to, options)
    }

    fn write_binary(
        &self,
        meta: Node,
        from: &str,
        to: &str,
        options: Options,
    ) -> Result<String, GrammarError> {
        let meta =
            meta::integer_arithmetic::normalize_machine_integer_zero(meta, split_version(to).0);
        let adapted = self.adapt(&meta, to, Some(from), options)?;
        styled(
            self.write_with(&adapted, to, Some(from), options)?,
            to,
            options.style,
        )
    }

    /// The translation as the emitter writes it.
    fn translate_plain(
        &self,
        source: &str,
        from: &str,
        to: &str,
        options: Options,
    ) -> Result<String, GrammarError> {
        // Same code, other comment or identifier language: change only the
        // comments and the names, in place.
        let in_place_names = from == to
            && options.identifier_language.is_some()
            && !natural::is_natural_language(from)
            && !languages::language_syntax(from)?.machine;
        if ((from == to
            && options.comment_language.is_some()
            && options.identifier_language.is_none())
            || in_place_names)
            && let Some(kept) = self.in_place(source, from, options)?
        {
            return Ok(kept);
        }
        let result = self.to_meta(source, from).and_then(|meta| {
            let adapted = self.adapt(&meta, to, Some(from), options)?;
            self.write_with(&adapted, to, Some(from), options)
        });
        module_fallback(result, source, from, to, options)
    }
}

fn recover_module(source: &str, parts: PartialTranslation) -> PartialTranslation {
    let Some(result) = crate::rust_python::read_module(source) else {
        return parts;
    };
    if result.rejected.is_empty() {
        return parts;
    }
    let lines: Vec<_> = source.lines().collect();
    let mut rejected = std::collections::BTreeSet::new();
    let mut errors = Vec::new();
    for (line, end_line) in result.rejected {
        rejected.extend((line..=end_line).filter(|n| !lines[n - 1].trim().is_empty()));
        errors.push(PartError {
            line,
            end_line,
            message: "unsupported Rust declaration".into(),
            source: lines[line - 1..end_line].join("\n") + "\n",
        });
    }
    let read_lines = parts.lines - rejected.len();
    if read_lines <= parts.read_lines {
        return parts;
    }
    PartialTranslation {
        text: result.text,
        errors,
        read_lines,
        coverage: read_lines as f64 / parts.lines as f64,
        line_map: Vec::new(),
        region_map: Vec::new(),
        ..parts
    }
}

fn module_enabled(from: &str, to: &str, options: Options) -> bool {
    from == "rust"
        && to == "python"
        && options.mode == Mode::ContextDependent
        && !options.common_library
        && options.comment_language.is_none()
        && options.identifier_language.is_none()
}

pub(crate) fn module_fallback(
    result: Result<String, GrammarError>,
    source: &str,
    from: &str,
    to: &str,
    options: Options,
) -> Result<String, GrammarError> {
    if module_enabled(from, to, options)
        && (result.is_err()
            || source.contains("crate::")
            || source.contains("self::")
            || source
                .split(|c: char| !c.is_alphanumeric() && c != '_')
                .any(|token| matches!(token, "use" | "mod")))
        && let Some(text) = crate::rust_python::translate(source)
    {
        return Ok(text);
    }
    result
}

/// The groups of targets the support declarations (data/ontology/support.lino)
/// may name.
pub fn support_groups() -> meta::ontology::Groups<'static> {
    // I/O capabilities can differ from the base language. Ask the same
    // predicates for each edition instead of duplicating their exceptions.
    static EDITIONS: LazyLock<Vec<String>> = LazyLock::new(|| {
        languages::language_ids()
            .into_iter()
            .flat_map(|id| {
                versions_of(id)
                    .into_iter()
                    .map(move |v| format!("{id}@{}", v.version))
            })
            .collect()
    });
    static GROUPS: LazyLock<Vec<(&str, Vec<&str>)>> = LazyLock::new(|| {
        let all: Vec<_> = languages::language_ids()
            .into_iter()
            .chain(languages::SCALAR_LANGUAGE_IDS)
            .chain(crate::formal::query_languages::query_language_ids())
            .chain(machine_target_ids())
            .chain(natural::natural_language_ids())
            .collect();
        let missing = |supports: fn(&str) -> bool| {
            all.iter()
                .copied()
                .filter(|id| !supports(id))
                .collect::<Vec<_>>()
        };
        let missing_io = |supports: fn(&str) -> bool| {
            all.iter()
                .copied()
                .chain(EDITIONS.iter().map(String::as_str))
                .filter(|id| !natural::is_natural_language(id) && !supports(id))
                .collect::<Vec<_>>()
        };
        let mut without_records = missing(|id| {
            !natural::is_natural_language(id)
                && languages::language_syntax(id)
                    .is_ok_and(|syntax| crate::formal::records::supports_records(&syntax))
        });
        without_records.push("javascript@es5");
        let without_collections = missing(|id| {
            natural::is_natural_language(id)
                || machine_target_ids().contains(&id)
                || crate::formal::collection_writer::supports(id)
        });
        let mut without_stepped_range = missing(|id| {
            matches!(
                id,
                "python"
                    | "go"
                    | "javascript"
                    | "typescript"
                    | "lua"
                    | "julia"
                    | "kotlin"
                    | "matlab"
                    | "r"
                    | "ruby"
                    | "rust"
                    | "scala"
                    | "swift"
            ) || machine_target_ids().contains(&id)
                || natural::natural_language(id).is_ok_and(|language| {
                    language
                        .templates
                        .get("for-stepped")
                        .is_some_and(|templates| !templates.is_empty())
                })
        });
        without_stepped_range.push("javascript@es5");
        without_stepped_range.push("swift@1");
        let native_entry_targets = vec!["c", "cpp"];
        let mut groups = vec![
            ("machine", machine_target_ids()),
            ("grammar", languages::language_ids()),
            ("writer-natural", natural::natural_language_ids()),
            (
                "writer-sql",
                crate::formal::query_languages::query_language_ids(),
            ),
            (
                "writer-without-query",
                missing(|id| {
                    natural::is_natural_language(id)
                        || matches!(
                            id,
                            "sql" | "python" | "csharp" | "javascript" | "typescript"
                        )
                }),
            ),
            ("writer-query-es5", vec!["javascript@es5"]),
            ("writer-without-stepped-range", without_stepped_range),
            ("writer-eager-query", vec!["javascript", "typescript"]),
            (
                "writer-without-native-entry",
                missing(|id| matches!(id, "c" | "cpp")),
            ),
            ("writer-c-entry", native_entry_targets),
            ("writer-machine", machine_target_ids()),
            (
                "writer-machine-without-array-parameters",
                machine_target_ids()
                    .into_iter()
                    .filter(|id| !languages::supports_machine_array_parameters(id))
                    .collect(),
            ),
            (
                "writer-without-c-expressions",
                missing(|id| matches!(id, "c" | "cpp" | "objc")),
            ),
            ("writer-without-cpp-expressions", missing(|id| id == "cpp")),
            (
                "writer-without-cpp-template-types",
                missing(|id| {
                    matches!(
                        id,
                        "cpp"
                            | "pascal"
                            | "fortran"
                            | "ada"
                            | "vb"
                            | "bash"
                            | "matlab"
                            | "zig"
                            | "lean"
                            | "rocq"
                    )
                }),
            ),
            ("writer-record-definition", vec!["javascript", "rust"]),
            ("writer-record", without_records),
            (
                "writer-array-growth",
                missing(|id| {
                    natural::is_natural_language(id) || crate::formal::array_growth::supports(id)
                }),
            ),
            ("writer-collections", without_collections),
            (
                "writer-documentation",
                missing(|id| matches!(id, "javascript" | "typescript" | "python")),
            ),
            (
                "writer-question",
                missing(|id| {
                    natural::is_natural_language(id)
                        || matches!(id, "javascript" | "typescript" | "python")
                }),
            ),
            (
                "writer-objects",
                missing(|id| {
                    natural::is_natural_language(id)
                        || machine_target_ids().contains(&id)
                        || crate::formal::objects::supports(id)
                }),
            ),
            (
                "writer-system-library",
                missing(|id| {
                    natural::is_natural_language(id)
                        || crate::formal::io::supports_system_library(id)
                }),
            ),
            (
                "writer-character-input",
                missing_io(crate::formal::io::supports_character_input),
            ),
            (
                "writer-standard-input",
                missing_io(crate::formal::io::supports_standard_input),
            ),
            (
                "writer-file-lines",
                missing_io(crate::formal::io::supports_text_files),
            ),
            (
                "writer-io",
                missing_io(crate::formal::io::supports_text_files),
            ),
            (
                "writer-filesystem",
                missing_io(crate::formal::io::supports_filesystem),
            ),
            (
                "writer-file-append",
                missing_io(crate::formal::io::supports_file_append),
            ),
            (
                "writer-file-bytes",
                missing_io(crate::formal::io::supports_file_bytes),
            ),
            (
                "writer-process-arguments",
                all.iter()
                    .copied()
                    .filter(|id| {
                        !natural::is_natural_language(id)
                            && !crate::formal::io::supports_arguments(id)
                    })
                    .collect(),
            ),
        ];
        groups.push((
            "writer-absolute-value",
            missing(|id| {
                natural::is_natural_language(id)
                    || machine_target_ids().contains(&id)
                    || meta::library_members::absolute_value_spelling(id, None, false).is_some()
                    || crate::formal::runtime_operations::supports("IntegerAbs", id)
            }),
        ));
        for operation in &meta::runtime_operations::OPERATIONS {
            let mut unsupported = all
                .iter()
                .copied()
                .filter(|id| {
                    !natural::is_natural_language(id)
                        && !crate::formal::runtime_operations::supports(operation.kind, id)
                })
                .collect::<Vec<_>>();
            if !crate::formal::runtime_operations::supports(operation.kind, "python@2") {
                unsupported.push("python@2");
            }
            if !crate::formal::runtime_operations::supports(operation.kind, "javascript@es5") {
                unsupported.push("javascript@es5");
            }
            groups.push((operation.group, unsupported));
        }
        groups
    });
    static VIEW: LazyLock<Vec<(&str, &[&str])>> = LazyLock::new(|| {
        GROUPS
            .iter()
            .map(|(name, targets)| (*name, targets.as_slice()))
            .collect()
    });
    &VIEW
}

/// The identifiers of the languages the translator reads and writes, in
/// listing order.
pub fn language_ids() -> Vec<&'static str> {
    languages::language_ids()
}

/// A programming language or machine target the grammar translator reads
/// and writes, with its versions (the default first), as the JavaScript
/// `languages()` lists it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LanguageListing {
    pub id: &'static str,
    pub label: &'static str,
    pub versions: Vec<Version>,
    /// Whether this is a machine target (assembly or an intermediate
    /// language) rather than a source language.
    pub machine: bool,
    /// Whether the language accepts relation queries rather than imperative programs.
    pub query: bool,
    /// A target for scalar functions and output without a common library.
    pub scalar: bool,
}

/// The programming languages with their labels and versions, then the
/// machine targets, in listing order.
pub fn languages() -> Vec<LanguageListing> {
    language_ids()
        .into_iter()
        .chain(languages::SCALAR_LANGUAGE_IDS)
        .chain(crate::formal::query_languages::query_language_ids())
        .chain(machine_target_ids())
        .filter_map(|id| languages::language_syntax(id).ok())
        .map(|syntax| LanguageListing {
            id: syntax.id,
            label: syntax.label,
            versions: versions_of(syntax.id),
            machine: syntax.machine,
            query: syntax.id == "sql",
            scalar: languages::SCALAR_LANGUAGE_IDS.contains(&syntax.id),
        })
        .collect()
}

/// A controlled natural language the translator reads and writes.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NaturalLanguage {
    pub id: &'static str,
    pub label: &'static str,
    /// The language a profile extends.
    pub base: Option<&'static str>,
}

/// The controlled natural languages and profiles, in listing order.
pub fn natural_languages() -> Vec<NaturalLanguage> {
    natural::natural_language_ids()
        .into_iter()
        .filter_map(|id| natural::natural_language(id).ok())
        .map(|language| NaturalLanguage {
            id: &language.id,
            label: &language.label,
            base: language.base.as_deref(),
        })
        .collect()
}

/// The identifiers of the machine targets.
pub fn machine_target_ids() -> Vec<&'static str> {
    languages::machine_target_ids()
}

/// Where two meta programs differ in meaning, or `None` when they mean the
/// same.
pub fn meaning_difference(left: &Node, right: &Node) -> Option<String> {
    meta::meaning_difference(left, right)
}
