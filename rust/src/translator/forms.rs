//! Concrete source forms and their conversions to shared and target concepts.
use super::*;

fn reading_settings(from: &str) -> Settings {
    Settings {
        from: from.to_owned(),
        to: from.to_owned(),
        target: from.to_owned(),
        function_naming: None,
        variable_naming: None,
        mode: Mode::default(),
    }
}

impl Translator {
    pub(super) fn lift_machine(
        &self,
        machine: &LoweredProgram,
        source: Option<&str>,
        settings: &Settings,
    ) -> Result<Node, GrammarError> {
        let decoded = crate::formal::machine_closures::read((self.stages.lift)(machine)?)?;
        let raw = meta::for_each::raise_for_each(crate::formal::machine_workers::read(
            crate::formal::machine_objects::read(decoded)?,
        )?);
        let lifted = rules::infer_mutability(crate::formal::machine_growth::read(
            crate::formal::c_array_growth::raise_inferred(raw),
        ));
        // The concrete record here is only for an active trace.
        if let (Some(source), Some(trace)) = (source, &self.trace) {
            trace(
                "parsed",
                &crate::source_syntax::source_tree(source, &settings.from, &lifted),
            );
        }
        self.report("lifted", &lifted);
        Ok(lifted)
    }

    pub(super) fn type_reading(&self, lifted: Node, settings: &Settings) -> Node {
        let typed = apply_rules((self.stages.infer)(lifted), &self.meaning, settings);
        self.report("typed", &typed);
        typed
    }

    /// Read the source-specific concepts and retain the original concrete
    /// syntax separately from the nodes consumed by understanding rules.
    pub fn parse_meta(&self, text: &str, from: &str) -> Result<Node, GrammarError> {
        crate::emission_map::source_records(|| self.parse_source(text, from))
            .map(|tree| meta::source_layout::retain(tree, text, from))
    }

    /// Generalize a parsed tree, including edits, without re-reading its text.
    pub fn generalize_meta(&self, parsed: &Node) -> Result<Node, GrammarError> {
        crate::emission_map::source_records(|| {
            self.understand(meta::source_layout::restore(parsed.clone()))
        })
        .map(meta::imprecision::mark_imprecision)
        .map(library::generalize)
    }

    /// Apply target-specific rules once, before writing the program.
    pub fn specialize_meta(
        &self,
        meta: &Node,
        to: &str,
        from: Option<&str>,
        options: Options,
    ) -> Result<Node, GrammarError> {
        let complete = self.complete_meta(meta, to, from);
        self.adapt(&complete, to, from, options)
    }

    pub(super) fn read_source(&self, text: &str, from: &str) -> Result<Node, GrammarError> {
        self.understand(self.parse_source(text, from)?)
    }

    fn parse_source(&self, text: &str, from: &str) -> Result<Node, GrammarError> {
        let source = &self.rules.source(text, from);
        let wrap = |reading: Node| {
            Node::new("SourceProgram")
                .with("language", from)
                .with("program", self.rules.change("parsed", reading, from))
        };
        if let Some(lookup) = crate::questions::read_source(source, from, self.trace.as_ref()) {
            return Ok(wrap(lookup));
        }
        if let Some(definitions) = crate::formal::c_macros::read(source, split_version(from).0) {
            return Ok(wrap(definitions));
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
            return Ok(wrap(read));
        }
        let mut syntax = languages::language_syntax(from)?;
        let native = crate::formal::rattle_contracts::read(source, &syntax)?;
        let mut parsed = if let Some(crate::formal::rattle_contracts::NativeUnit {
            code,
            contracts,
            imports,
        }) = native
        {
            syntax.preserve_borrows = true;
            let aliases: std::collections::HashSet<_> = contracts
                .nodes("structures")
                .into_iter()
                .filter(|item| item.is("RattleTypeAlias"))
                .filter_map(|item| item.str("name"))
                .chain(imports)
                .collect();
            syntax.rattle_aliases = !aliases.is_empty();
            let program = (self.stages.parse)(&code, &syntax)?;
            if syntax.rattle_aliases {
                crate::formal::rattle_contracts::check_aliases(&program, &aliases, &contracts)?;
            }
            program.with("rattle", contracts)
        } else if !syntax.machine {
            (self.stages.parse)(source, &syntax)?
        } else if let Some(selection) = crate::meta::scalar_selections::read(source, from, None) {
            selection
        } else {
            // Instruction reading and lifting retain the concrete source record.
            let machine = (self.stages.read_machine)(source, from)?;
            return self
                .lift_machine(&machine, Some(source), &reading_settings(from))
                .map(wrap);
        };
        self.report("parsed", &parsed);
        if let Some(Value::Node(syntax)) = parsed.remove("syntax")
            && source == text
            && parsed.node("rattle").is_none()
        {
            parsed.syntax = Some(Arc::new(syntax));
        }
        Ok(self
            .rules
            .change("parsed", parsed, from)
            .with("language", from))
    }

    pub(crate) fn understand(&self, mut source_tree: Node) -> Result<Node, GrammarError> {
        let Some(language) = source_tree
            .str("language")
            .filter(|_| source_tree.is("SourceProgram"))
        else {
            return Err(GrammarError::new("Expected a specialized SourceProgram"));
        };
        let settings = reading_settings(language);
        let from = settings.from.as_str();
        let concrete = source_tree.syntax.take();
        let contracts = source_tree.remove("rattle");
        if let Some(Value::Node(read)) = source_tree.remove("program") {
            let mut typed = if read.is("CDefinitions") || crate::questions::lookup(&read).is_some()
            {
                read
            } else {
                self.type_reading(read, &settings)
            };
            typed.syntax = concrete;
            return Ok(self.rules.change("generalized", typed, from));
        }
        let syntax = languages::language_syntax(from)?;
        // Runtime bindings use the base grammar. The settings retain the edition.
        source_tree.set("language", syntax.id);
        if contracts.is_some() {
            source_tree.set("nativeRattle", true);
        }
        let meta = apply_rules(source_tree, &self.understanding, &settings);
        self.report("understood", &meta);
        let meta = meta
            .with("memberLanguage", from)
            .with("nativeRattle", contracts.is_some());
        let inferred = self.infer_formal(meta, from);
        let inferred = if matches!(syntax.id, "c" | "objc" | "java" | "kotlin") {
            crate::formal::wide_accumulators::check_casts(inferred, syntax.id)?
        } else if syntax.id == "python" {
            crate::formal::runtime_operations::check_python_slices(inferred, from)?
        } else if matches!(syntax.id, "javascript" | "typescript") {
            crate::formal::arrays::check_filled_array_lengths(inferred)?
        } else if syntax.id == "fortran" {
            crate::formal::c_array_growth::check_fortran_appends(inferred)?
        } else if syntax.id == "crystal" {
            crate::formal::arrays::check_crystal_conversions(inferred)?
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
        typed.syntax = concrete;
        typed.set_opt("rattle", contracts);
        Ok(self.rules.change("generalized", typed, from))
    }
}
