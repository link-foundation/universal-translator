//! Options shared by the command-line, HTTP and library translators.
use super::{GrammarError, Mode, Style, TextLayout, natural};

/// How a translation is written.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Options {
    pub mode: Mode,
    /// Representation for C definitions when targeting C++17.
    pub cpp_macros: crate::CppMacros,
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
    /// Override the target conventions for declared functions and variables independently.
    pub function_naming: Option<crate::formal::languages::Convention>,
    pub variable_naming: Option<crate::formal::languages::Convention>,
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
