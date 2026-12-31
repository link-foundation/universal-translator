//! Rule-based lexer. One set of token rules serves every language; the
//! language description only decides which comment markers, quotes and
//! layout rules (indentation, line ends) apply.

use super::comment_syntax::block_comment_end;
pub use super::languages::InterpolationStyle;
use super::languages::{Blocks, Syntax};
use crate::meta::GrammarError;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, PoisonError};

mod hex_real;
mod python;
mod regex;
mod zig;

pub(super) use zig::zig_text;

const SYMBOLS: [&str; 55] = [
    "...", "..<", "..=", "===", "!==", "**", "//=", "//", "<<", ">>", "::", "->", "=>", ":=", "==",
    "!=", "~=", "<=", ">=", "&&", "||", "++", "--", "+=", "-=", "*=", "/=", "%=", "..", "{", "}",
    "(", ")", "[", "]", ";", ",", ".", ":", "+", "-", "*", "/", "%", "<", ">", "=", "!", "&", "|",
    "?", "$", "#", "@", "\\",
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TokenType {
    Newline,
    Indent,
    Dedent,
    Comment,
    Directive,
    Text,
    InlineText,
    Bytes,
    CString,
    MacroTree,
    LocalItem,
    RattleClause,
    Attribute,
    Regex,
    Number,
    Name,
    Symbol,
    End,
}

impl TokenType {
    pub fn word(self) -> &'static str {
        match self {
            TokenType::Newline => "newline",
            TokenType::Indent => "indent",
            TokenType::Dedent => "dedent",
            TokenType::Comment => "comment",
            TokenType::Directive => "directive",
            TokenType::Text => "text",
            TokenType::InlineText => "inlineText",
            TokenType::Bytes => "bytes",
            TokenType::CString => "cString",
            TokenType::MacroTree => "macroTree",
            TokenType::LocalItem => "localItem",
            TokenType::RattleClause => "rattleClause",
            TokenType::Attribute => "attribute",
            TokenType::Regex => "regex",
            TokenType::Number => "number",
            TokenType::Name => "name",
            TokenType::Symbol => "symbol",
            TokenType::End => "end",
        }
    }
}

#[derive(Clone, Debug)]
pub struct Token {
    pub kind: TokenType,
    /// The token text; indentation tokens hold the column width.
    pub value: String,
    pub line: usize,
    pub quote: Option<char>,
    pub style: InterpolationStyle,
    /// Whether a text value is already decoded, as doubled quotes are.
    pub decoded: bool,
    /// Newlines: the empty lines that follow this line end.
    pub blank: usize,
    /// Comments after code on the same line: the spaces before them.
    pub trailing: Option<String>,
    /// Comments written as block comments.
    pub block: bool,
    /// Comments: where the comment text starts and stops in the source, in
    /// characters (the comment markers are outside). Names: where the name
    /// starts and stops.
    pub span: Option<(usize, usize)>,
    /// Entire source spelling, including comment markers and quote delimiters.
    pub raw_span: Option<(usize, usize)>,
    /// Original numeric width. Native Rattle also retains f32 and f64 here.
    pub rust_integer_suffix: Option<&'static str>,
}

impl Token {
    /// The raw spelling includes the variable sigil, the rename span excludes it.
    pub(crate) fn sigiled(&self) -> bool {
        self.kind == TokenType::Name
            && self.quote.is_none()
            && matches!((self.raw_span, self.span), (Some((raw, _)), Some((start, _))) if raw < start)
    }

    /// The value, or the token type when the value is empty, as error
    /// messages show it.
    pub fn shown(&self) -> &str {
        let empty = self.value.is_empty() || (self.kind == TokenType::Dedent && self.value == "0");
        if empty { self.kind.word() } else { &self.value }
    }
}

/// Bash command substitution inside double quotes has its own quoting context.
pub(crate) fn bash_delimiter_end(
    characters: impl Iterator<Item = (usize, char)>,
    delimiter: char,
) -> Option<usize> {
    let mut characters = characters.peekable();
    let mut pending = vec![(delimiter, true)];
    while let Some((end, character)) = characters.next() {
        let (context, escapes) = *pending.last()?;
        if character == '\\' && escapes {
            characters.next();
        } else if character == context {
            pending.pop();
            if pending.is_empty() {
                return Some(end);
            }
        } else if matches!(context, ')' | '}' | '"') {
            let next = characters.peek().map(|(_, next)| *next);
            match (context, character, next) {
                (_, '$', Some(open @ ('(' | '{'))) => {
                    pending.push((if open == '(' { ')' } else { '}' }, true));
                    characters.next();
                }
                (')', '$', Some('\'')) => {
                    pending.push(('\'', true));
                    characters.next();
                }
                (')', '(', _) => pending.push((')', true)),
                (')', '"' | '\'', _) => pending.push((character, character == '"')),
                _ => {}
            }
        }
    }
    None
}

/// Decode escapes in order so an escaped backslash before a newline remains
/// literal. A continuation skips ASCII indentation and blank lines.
pub(super) fn rust_string(raw: &str) -> Option<String> {
    rust_escapes(raw, TokenType::Text)
}

// C strings mix UTF-8 scalars with octets written as hex escapes.
fn rust_escapes(raw: &str, kind: TokenType) -> Option<String> {
    let push_scalar = |value: &mut String, c: char| {
        if kind == TokenType::CString {
            value.extend(c.encode_utf8(&mut [0; 4]).bytes().map(char::from));
        } else {
            value.push(c);
        }
    };
    let mut chars = raw.chars().peekable();
    let mut value = String::new();
    while let Some(c) = chars.next() {
        if c != '\\' {
            push_scalar(&mut value, c);
            continue;
        }
        let next = chars.next()?;
        if next == '\n' {
            while chars.next_if(|c| matches!(c, ' ' | '\t' | '\n')).is_some() {}
            continue;
        }
        let mut escape = String::from("\\");
        escape.push(next);
        match next {
            'x' => escape.extend(chars.by_ref().take(2)),
            'u' => loop {
                let digit = chars.next()?;
                escape.push(digit);
                if digit == '}' {
                    break;
                }
            },
            _ => {}
        }
        if kind != TokenType::Text && next == 'x' {
            if escape.len() != 4 || !escape[2..].bytes().all(|b| b.is_ascii_hexdigit()) {
                return None;
            }
            value.push(char::from(u8::from_str_radix(&escape[2..], 16).ok()?));
        } else if kind == TokenType::Bytes && next == 'u' {
            return None;
        } else {
            push_scalar(&mut value, rust_character(&escape)?);
        }
    }
    Some(value)
}

/// Rust characters contain one Unicode scalar. Hex byte escapes are ASCII.
pub(super) fn rust_character(raw: &str) -> Option<char> {
    let Some(escape) = raw.strip_prefix('\\') else {
        let mut chars = raw.chars();
        let value = chars.next()?;
        return (!matches!(value, '\n' | '\r' | '\t') && chars.next().is_none()).then_some(value);
    };
    match escape {
        "n" => Some('\n'),
        "r" => Some('\r'),
        "t" => Some('\t'),
        "0" => Some('\0'),
        "\\" => Some('\\'),
        "'" => Some('\''),
        "\"" => Some('"'),
        _ if escape.starts_with('x')
            && escape.len() == 3
            && escape[1..].bytes().all(|c| c.is_ascii_hexdigit()) =>
        {
            char::from_u32(u32::from_str_radix(&escape[1..], 16).ok()?).filter(char::is_ascii)
        }
        _ => {
            let digits = escape.strip_prefix("u{")?.strip_suffix('}')?;
            let hex = digits.replace('_', "");
            if digits.starts_with('_')
                || hex.len() > 6
                || !hex.bytes().all(|c| c.is_ascii_hexdigit())
            {
                return None;
            }
            char::from_u32(u32::from_str_radix(&hex, 16).ok()?)
        }
    }
}

/// A Go rune denotes one integer scalar. Octal escapes are limited to a byte.
fn go_rune(raw: &str) -> Option<char> {
    let Some(escape) = raw.strip_prefix('\\') else {
        let mut chars = raw.chars();
        let value = chars.next()?;
        return (value != '\0' && chars.next().is_none()).then_some(value);
    };
    let scalar = match escape.as_bytes() {
        b"a" => 7,
        b"b" => 8,
        b"f" => 12,
        b"n" => 10,
        b"r" => 13,
        b"t" => 9,
        b"v" => 11,
        b"'" => 39,
        b"\\" => 92,
        [b'0'..=b'3', b'0'..=b'7', b'0'..=b'7'] => u32::from_str_radix(escape, 8).ok()?,
        [b'x', _, _] | [b'u', _, _, _, _] | [b'U', _, _, _, _, _, _, _, _]
            if escape[1..].bytes().all(|c| c.is_ascii_hexdigit()) =>
        {
            u32::from_str_radix(&escape[1..], 16).ok()?
        }
        _ => return None,
    };
    char::from_u32(scalar)
}

/// Text between quotes. Most languages escape with a backslash; Pascal, Ada,
/// Fortran and Visual Basic write a quote inside text as two quotes instead,
/// and keep backslashes as they are.
fn read_quoted(
    source: &[char],
    start: usize,
    quote: char,
    line: usize,
    doubled: bool,
    python: bool,
    multiline: bool,
) -> Result<(String, usize), GrammarError> {
    let triple = python && source[start..].starts_with(&[quote; 3]);
    let width = if triple { 3 } else { 1 };
    let mut index = start + width;
    let mut raw = String::new();
    while index < source.len() {
        if source
            .get(index..index + width)
            .is_some_and(|part| part.iter().all(|c| *c == quote))
        {
            if !doubled || source.get(index + 1) != Some(&quote) {
                break;
            }
            raw.push(quote);
            index += 2;
        } else if source[index] == '\\' && !doubled {
            let escaped = if python && source[index..].starts_with(&['\\', '\r', '\n']) {
                3
            } else {
                2
            };
            raw.extend(&source[index..(index + escaped).min(source.len())]);
            index += escaped;
        } else {
            if source[index] == '\n' && !triple && !multiline {
                return Err(GrammarError::syntax("Unterminated text literal", line));
            }
            raw.push(source[index]);
            index += 1;
        }
    }
    if index >= source.len() {
        return Err(GrammarError::syntax("Unterminated text literal", line));
    }
    Ok((raw, index + width))
}

/// Replace escape sequences such as `\n` and `\u{1F600}` with the characters
/// they stand for. An unknown escape stands for the escaped character.
pub fn decode_escapes(raw: &str) -> String {
    decode_escapes_for(raw, "")
}

pub(super) fn decode_escapes_for(raw: &str, language: &str) -> String {
    decode_positioned(raw, language, None)
}

// Optionally record the original character boundaries for a decoded format
// string. This uses the same escape grammar as ordinary literal evaluation.
pub(super) fn decode_positioned(
    raw: &str,
    language: &str,
    mut offsets: Option<&mut Vec<usize>>,
) -> String {
    let characters: Vec<char> = raw.chars().collect();
    let mut result = String::new();
    let mut index = 0;
    while index < characters.len() {
        let output_start = result.len();
        let character = characters[index];
        let following = characters.get(index + 1).copied();
        let ecmascript = matches!(language, "javascript" | "typescript");
        match following {
            Some(code @ ('\n' | '\r' | '\u{2028}' | '\u{2029}'))
                if ecmascript && character == '\\' =>
            {
                index += 2;
                if code == '\r' && characters.get(index) == Some(&'\n') {
                    index += 1;
                }
            }
            _ if ecmascript && character == '\r' => {
                result.push('\n');
                index += if following == Some('\n') { 2 } else { 1 };
            }
            Some(code) if character == '\\' && code != '\n' && code != '\r' => {
                let rest = &characters[index + 1..];
                let escape =
                    if matches!(language, "lua" | "cpp") && rest.starts_with(&['0', '0', '0']) {
                        Some(('\0', 3))
                    } else if ecmascript {
                        ecmascript_escape(rest).or_else(|| unicode_escape(rest))
                    } else {
                        unicode_escape(rest)
                    };
                if let Some((decoded, length)) = escape {
                    result.push(decoded);
                    index += 1 + length;
                } else {
                    result.push(match code {
                        'n' => '\n',
                        't' => '\t',
                        'r' => '\r',
                        '0' => '\0',
                        other => other,
                    });
                    index += 2;
                }
            }
            _ => {
                result.push(character);
                index += 1;
            }
        }
        if let Some(map) = &mut offsets {
            if output_start == result.len() {
                if let Some(end) = map.last_mut() {
                    *end = index;
                }
            } else {
                map.push(index);
            }
        }
    }
    result
}

/// Fixed-width `xHH` and `uHHHH`. A high surrogate needs a second escaped unit.
fn ecmascript_escape(rest: &[char]) -> Option<(char, usize)> {
    if let ['x', high, low, ..] = rest {
        let scalar = char::from_u32(high.to_digit(16)? * 16 + low.to_digit(16)?)?;
        return Some((scalar, 3));
    }

    fn unit(escape: &[char]) -> Option<u16> {
        let digits = escape.strip_prefix(&['u'])?.get(..4)?;
        digits.iter().try_fold(0u16, |value, digit| {
            Some(value * 16 + digit.to_digit(16)? as u16)
        })
    }

    let first = unit(rest)?;
    if let Some(scalar) = char::from_u32(u32::from(first)) {
        return Some((scalar, 5));
    }
    if !(0xD800..=0xDBFF).contains(&first) || rest.get(5) != Some(&'\\') {
        return None;
    }
    let second = unit(rest.get(6..)?)?;
    let scalar = char::decode_utf16([first, second]).next()?.ok()?;
    Some((scalar, 11))
}

/// `u{hex}` at the start of `rest`: the character and the length consumed.
fn unicode_escape(rest: &[char]) -> Option<(char, usize)> {
    if rest.starts_with(&['u', '0', '0', '0', '0']) {
        return Some(('\0', 5));
    }
    if rest.starts_with(&['x', '0', '0']) {
        return Some(('\0', 3));
    }
    if rest.first() != Some(&'u') || rest.get(1) != Some(&'{') {
        return None;
    }
    let digits: String = rest[2..]
        .iter()
        .take_while(|c| c.is_ascii_hexdigit())
        .collect();
    if digits.is_empty() || rest.get(2 + digits.len()) != Some(&'}') {
        return None;
    }
    let decoded = u32::from_str_radix(&digits, 16)
        .ok()
        .and_then(char::from_u32)?;
    Some((decoded, digits.len() + 3))
}

/// Concrete syntax: the text of a comment keeps its inner whitespace. Only
/// the one space that usually follows the marker and the spaces before the
/// line end are dropped.
pub fn comment_text(raw: &str) -> String {
    raw.strip_prefix(' ').unwrap_or(raw).trim_end().to_owned()
}

/// A block comment keeps its lines. Continuation lines lose the indentation
/// of the comment itself, so they keep their place relative to it.
pub fn block_comment_text(raw: &str, column: usize) -> String {
    let lines: Vec<&str> = raw.split('\n').collect();
    let outdent = |line: &str| -> String {
        let width = line
            .chars()
            .take(column)
            .take_while(|c| *c == ' ' || *c == '\t')
            .count();
        line.chars().skip(width).collect()
    };
    let mut text = lines[0].to_owned();
    for line in &lines[1..] {
        text.push('\n');
        text.push_str(&outdent(line));
    }
    if lines.len() > 1 {
        comment_text(&text)
    } else {
        text.trim().to_owned()
    }
}

/// The syntax with more symbols than the language has of its own, read before
/// them: the text of an embedded library holds `^` and `~` in any language,
/// beside the symbols of the language itself (the tick of an Ada attribute).
pub(crate) fn with_symbols(syntax: &Syntax, symbols: &'static [&'static str]) -> Syntax {
    type Joined = HashMap<Vec<&'static str>, &'static [&'static str]>;
    // A language has a few such lists, so each is built and kept once.
    static JOINED: LazyLock<Mutex<Joined>> = LazyLock::new(|| Mutex::new(HashMap::new()));
    let mut lexical = syntax.clone();
    lexical.symbols = if syntax.symbols.is_empty() {
        symbols
    } else {
        let joined: Vec<_> = symbols.iter().chain(syntax.symbols).copied().collect();
        let mut known = JOINED.lock().unwrap_or_else(PoisonError::into_inner);
        *known
            .entry(joined)
            .or_insert_with_key(|joined| Box::leak(joined.clone().into_boxed_slice()))
    };
    lexical
}

pub fn tokenize(source: &str, syntax: &Syntax) -> Result<Vec<Token>, GrammarError> {
    let tokens = Lexer::new(source, syntax).run()?;
    if syntax.id == "rattle" && syntax.preserve_borrows {
        return super::rattle_contracts::macro_values(tokens, source);
    }
    let Some(header) = syntax
        .header
        .filter(|header| syntax.id == "rocq" && !source.starts_with(header))
    else {
        return Ok(tokens);
    };
    // Match the verified runtime by lexical content, retaining native layout
    // and comments without treating changed names or literal values as trivia.
    let mut bare = syntax.clone();
    bare.header = None;
    let expected = Lexer::new(header, &bare).run()?;
    let mut position = 0;
    let mut comments = Vec::new();
    for token in expected.iter().filter(|token| {
        !matches!(
            token.kind,
            TokenType::Newline | TokenType::Comment | TokenType::End
        )
    }) {
        while let Some(actual) = tokens
            .get(position)
            .filter(|actual| matches!(actual.kind, TokenType::Newline | TokenType::Comment))
        {
            if actual.kind == TokenType::Comment {
                comments.push(actual.clone());
            }
            position += 1;
        }
        let Some(actual) = tokens.get(position) else {
            return Ok(tokens);
        };
        if actual.kind != token.kind
            || actual.value != token.value
            || actual.quote != token.quote
            || actual.style != token.style
            || actual.decoded != token.decoded
        {
            return Ok(tokens);
        }
        position += 1;
    }
    comments.extend_from_slice(&tokens[position..]);
    Ok(comments)
}

/// Letters of every script make names ("сумма").
fn is_word(character: char) -> bool {
    character.is_alphanumeric() || character == '_'
}

fn is_name_start(character: char) -> bool {
    character.is_alphabetic() || character == '_'
}

/// Reads one token kind at a time. Each reader returns true when it consumed
/// input at the current position; the first reader that does wins.
struct Lexer<'a> {
    source: Vec<char>,
    syntax: &'a Syntax,
    tokens: Vec<Token>,
    index: usize,
    line: usize,
    line_start: bool,
    indentation: Vec<usize>,
    /// Open brackets; newlines inside them are not significant.
    depth: usize,
    block_depths: Vec<usize>,
    /// Literal output mode in PHP documents; blocks may span modes.
    php_outside: bool,
    /// Comment lines waiting for the next code line to show their block:
    /// (index of their first token, width).
    pending: Vec<(usize, usize)>,
}

type Reader<'a> = fn(&mut Lexer<'a>) -> Result<bool, GrammarError>;

impl<'a> Lexer<'a> {
    fn new(source: &str, syntax: &'a Syntax) -> Self {
        // Preserve implicit code mode for tagless PHP snippets. Markup at the
        // start of a document is literal output until a native opening tag.
        let php_outside = syntax.id == "php" && source.trim_start().starts_with('<');
        let index = match syntax.header {
            Some(header) if !php_outside && source.starts_with(header) => {
                let mut index = header.chars().count();
                if syntax.id == "rocq" {
                    let prelude = super::rocq_runtime::rocq_reals();
                    let rest = &source[header.len()..];
                    if rest
                        .strip_prefix('\n')
                        .is_some_and(|rest| rest.starts_with(prelude))
                    {
                        index += 1 + prelude.chars().count();
                    }
                }
                index
            }
            _ => 0,
        };
        Lexer {
            source: source.chars().collect(),
            syntax,
            tokens: Vec::new(),
            index,
            line: 1 + source.chars().take(index).filter(|c| *c == '\n').count(),
            line_start: true,
            indentation: vec![0],
            depth: 0,
            block_depths: Vec::new(),
            php_outside,
            pending: Vec::new(),
        }
    }

    fn run(mut self) -> Result<Vec<Token>, GrammarError> {
        let readers: [Reader<'a>; 12] = [
            Self::newline,
            |lexer| Ok(lexer.space()),
            Self::block_comment,
            |lexer| Ok(lexer.line_comment()),
            Self::regex_literal,
            |lexer| Ok(lexer.directive()),
            Self::go_literal,
            Self::text,
            |lexer| Ok(lexer.number()),
            |lexer| Ok(lexer.name()),
            |lexer| Ok(lexer.sigil()),
            Self::symbol,
        ];
        while self.index < self.source.len() {
            if self.line_start && self.syntax.blocks == Blocks::Indentation {
                self.indent()?;
            }
            if self.php_mode() {
                continue;
            }
            let start = self.index;
            let first = self.tokens.len();
            for read in readers {
                if read(&mut self)? {
                    break;
                }
            }
            for token in &mut self.tokens[first..] {
                token.raw_span = Some((start, self.index));
            }
        }
        if self
            .tokens
            .last()
            .is_some_and(|token| token.kind != TokenType::Newline)
        {
            self.push(TokenType::Newline, "\n");
        }
        if self.syntax.blocks == Blocks::Indentation {
            self.place_blocks(0);
        }
        self.push(TokenType::End, "");
        Ok(self.tokens)
    }

    /// Strings and block comments consume their contents before this reader.
    /// Opening/closing tags share the surrounding PHP block scope.
    fn php_mode(&mut self) -> bool {
        if self.syntax.id != "php" {
            return false;
        }
        if !self.php_outside && self.starts_with("?>", self.index) {
            let start = self.index;
            self.index += 2;
            self.push(TokenType::Symbol, ";");
            self.tokens.last_mut().unwrap().raw_span = Some((start, self.index));
            self.index += if self.starts_with("\r\n", self.index) {
                2
            } else if self.at(0).is_some_and(|c| matches!(c, '\r' | '\n')) {
                1
            } else {
                0
            };
            self.line += self.source[start..self.index]
                .iter()
                .filter(|c| **c == '\n')
                .count();
            self.php_outside = true;
            return true;
        }
        if !self.php_outside {
            return false;
        }
        let start = self.index;
        let opening = (start..self.source.len()).find_map(|at| {
            if self.starts_with("<?=", at) {
                Some((at, 3))
            } else if self.source.get(at..at + 5).is_some_and(|tag| {
                tag.iter()
                    .zip("<?php".chars())
                    .all(|(c, expected)| c.eq_ignore_ascii_case(&expected))
            }) && self
                .source
                .get(at + 5)
                .is_none_or(|c| matches!(c, ' ' | '\t' | '\r' | '\n'))
            {
                Some((at, 5))
            } else {
                None
            }
        });
        let stop = opening.map_or(self.source.len(), |(at, _)| at);
        if stop > start {
            let text = self.slice(start, stop);
            self.push(TokenType::InlineText, &text);
            self.tokens.last_mut().unwrap().raw_span = Some((start, stop));
            self.line += text.matches('\n').count();
            self.push(TokenType::Newline, "\n");
        }
        self.index = opening.map_or(stop, |(at, width)| at + width);
        if let Some((at, width)) = opening {
            self.php_outside = false;
            if width == 3 {
                self.push(TokenType::Name, "echo");
                self.tokens.last_mut().unwrap().raw_span = Some((at, self.index));
            }
        }
        true
    }

    fn push(&mut self, kind: TokenType, value: &str) {
        self.push_text(kind, value, None, InterpolationStyle::Plain);
    }

    fn push_text(
        &mut self,
        kind: TokenType,
        value: &str,
        quote: Option<char>,
        style: InterpolationStyle,
    ) {
        self.tokens.push(Token {
            kind,
            value: value.to_owned(),
            line: self.line,
            quote,
            style,
            decoded: false,
            blank: 0,
            trailing: None,
            block: false,
            span: None,
            raw_span: None,
            rust_integer_suffix: None,
        });
    }

    fn at(&self, offset: usize) -> Option<char> {
        self.source.get(self.index + offset).copied()
    }

    fn starts_with(&self, text: &str, index: usize) -> bool {
        text.chars()
            .enumerate()
            .all(|(offset, character)| self.source.get(index + offset) == Some(&character))
    }

    fn slice(&self, start: usize, end: usize) -> String {
        self.source[start..end].iter().collect()
    }

    /// Offside rule: compare the width of a code line with the open blocks.
    fn indent(&mut self) -> Result<(), GrammarError> {
        self.line_start = false;
        let width = self.source[self.index..]
            .iter()
            .take_while(|c| **c == ' ' || **c == '\t')
            .count();
        match self.at(width) {
            None | Some('\r' | '\n') => return Ok(()),
            _ if self.depth > 0 => return Ok(()),
            _ => {}
        }
        if self.starts_comment(self.index + width) {
            self.pending.push((self.tokens.len(), width));
            return Ok(());
        }
        self.place_blocks(width);
        if Some(&width) != self.indentation.last() {
            return Err(GrammarError::syntax("Inconsistent indentation", self.line));
        }
        Ok(())
    }

    fn starts_comment(&self, index: usize) -> bool {
        let open = self.syntax.block_comment.map(|(open, _)| open);
        [Some(self.syntax.line_comment), open]
            .into_iter()
            .flatten()
            .any(|marker| !marker.is_empty() && self.starts_with(marker, index))
    }

    /// Open or close blocks up to a code line of this width. Comment lines
    /// before it go into the new block when it opens one; when it closes
    /// blocks, the comments indented deeper than it stay in the block they
    /// follow, and the others go after the closed blocks.
    fn place_blocks(&mut self, width: usize) {
        let pending = std::mem::take(&mut self.pending);
        let start = pending.first().map_or(self.tokens.len(), |(at, _)| *at);
        let comments = self.tokens.split_off(start);
        let current = |lexer: &Self| *lexer.indentation.last().unwrap_or(&0);
        let mut inside = pending
            .iter()
            .find(|(_, comment)| *comment <= width)
            .map_or(comments.len(), |(at, _)| at - start);
        if width > current(self) {
            self.indentation.push(width);
            self.push(TokenType::Indent, &width.to_string());
            inside = 0;
        }
        let mut comments = comments.into_iter();
        self.tokens.extend(comments.by_ref().take(inside));
        while width < current(self) {
            self.indentation.pop();
            self.push(TokenType::Dedent, &width.to_string());
        }
        self.tokens.extend(comments);
    }

    fn newline(&mut self) -> Result<bool, GrammarError> {
        // Continue the same logical line without reconsidering indentation.
        if self.syntax.id == "python" && self.at(0) == Some('\\') {
            let width = 2 + usize::from(self.at(1) == Some('\r'));
            if self.at(width - 1) != Some('\n') || self.at(width).is_none() {
                return Err(GrammarError::syntax(
                    "Invalid Python line continuation",
                    self.line,
                ));
            }
            self.index += width;
            self.line += 1;
            return Ok(true);
        }
        if self.syntax.id == "fortran" && self.at(0) == Some('&') {
            let mut end = self.index + 1;
            while matches!(self.source.get(end), Some(' ' | '\t' | '\r')) {
                end += 1;
            }
            if self.source.get(end) == Some(&'\n') {
                end += 1;
                while matches!(self.source.get(end), Some(' ' | '\t')) {
                    end += 1;
                }
                self.index = end + usize::from(self.source.get(end) == Some(&'&'));
                self.line += 1;
                return Ok(true);
            }
        }
        if self.at(0) != Some('\n') {
            return Ok(false);
        }
        if self.depth == 0 {
            match self.tokens.last_mut() {
                // Concrete syntax: count the empty lines between two
                // statements.
                Some(last) if last.kind == TokenType::Newline => last.blank += 1,
                Some(_) => self.push(TokenType::Newline, "\n"),
                None => {}
            }
        }
        self.line += 1;
        self.index += 1;
        self.line_start = true;
        Ok(true)
    }

    fn space(&mut self) -> bool {
        if !self.at(0).is_some_and(char::is_whitespace) {
            return false;
        }
        self.index += 1;
        true
    }

    /// The index of the end of the line, or of the source.
    fn until_line_end(&self) -> usize {
        self.source[self.index..]
            .iter()
            .position(|c| *c == '\n')
            .map_or(self.source.len(), |offset| self.index + offset)
    }

    /// The line comment marker here: Lua skips a first line that starts
    /// with "#" (a #! line), and fixed-form Fortran comments out a line with
    /// C or * in its first column (`C     Hello World`, not `c = 1`).
    fn comment_marker(&self) -> &'static str {
        let id = self.syntax.id;
        if id == "lua" && self.index == 0 && self.source.first() == Some(&'#') {
            return "#";
        }
        if id == "fortran" && (self.index == 0 || self.source[self.index - 1] == '\n') {
            let line = &self.source[self.index..self.until_line_end()];
            let rest = line.get(1..).unwrap_or_default();
            let separated = rest.first().is_none_or(|c| matches!(c, ' ' | '\t' | '\r'));
            let assigned = rest
                .iter()
                .find(|c| !matches!(c, ' ' | '\t'))
                .is_some_and(|c| matches!(c, '=' | '('));
            if separated && !assigned {
                match line.first() {
                    Some('C') => return "C",
                    Some('c') => return "c",
                    Some('*') => return "*",
                    _ => {}
                }
            }
        }
        if id == "php" && self.at(0) == Some('#') {
            return "#";
        }
        self.syntax.line_comment
    }

    fn line_comment(&mut self) -> bool {
        let marker = self.comment_marker();
        if !self.starts_with(marker, self.index)
            // Bash: ${#a[@]} is the length of a, not a comment.
            || (self.syntax.id == "bash"
                && self.index > 0
                && self.source[self.index - 1] == '{')
        {
            return false;
        }
        let mut stop = self.until_line_end();
        // Leave both bytes of CRLF outside the comment's concrete range.
        if stop > self.index && self.source[stop - 1] == '\r' {
            stop -= 1;
        }
        if self.syntax.id == "php"
            && let Some(closing) = (self.index..stop).find(|at| self.starts_with("?>", *at))
        {
            stop = closing;
        }
        let start = self.index + marker.chars().count();
        let text = self.slice(start, stop);
        self.push_comment(&comment_text(&text), false, (start, stop));
        self.index = stop;
        true
    }

    /// A comment after code on the same line stays a trailing comment.
    fn push_comment(&mut self, text: &str, block: bool, span: (usize, usize)) {
        let trailing = self.tokens.last().is_some_and(|last| {
            last.line == self.line
                && !matches!(
                    last.kind,
                    TokenType::Newline | TokenType::Indent | TokenType::Dedent
                )
        });
        // A trailing comment keeps the spaces that separate it from the code.
        let gap_start = self.source[..self.index]
            .iter()
            .rposition(|c| *c != ' ' && *c != '\t')
            .map_or(0, |position| position + 1);
        let gap = self.slice(gap_start, self.index);
        self.push(TokenType::Comment, text);
        let token = self.tokens.last_mut().expect("pushed");
        token.block = block;
        token.span = Some(span);
        if trailing {
            token.trailing = Some(if gap.is_empty() { " ".into() } else { gap });
        }
    }

    /// Columns from the start of the current line.
    fn column(&self) -> usize {
        let start = self.source[..self.index]
            .iter()
            .rposition(|c| *c == '\n')
            .map_or(0, |position| position + 1);
        self.index - start
    }

    fn block_comment(&mut self) -> Result<bool, GrammarError> {
        // Lua long brackets must close with the same number of equals signs.
        let lua_brackets;
        let (open, close) = if self.syntax.id == "lua" && self.starts_with("--[", self.index) {
            let start = self.index + 3;
            let level = self.source[start..]
                .iter()
                .take_while(|&&c| c == '=')
                .count();
            if self.source.get(start + level) != Some(&'[') {
                return Ok(false);
            }
            let equals = "=".repeat(level);
            lua_brackets = (format!("--[{equals}["), format!("]{equals}]"));
            (lua_brackets.0.as_str(), lua_brackets.1.as_str())
        } else if let Some(pair) = self.syntax.block_comment {
            pair
        } else {
            return Ok(false);
        };
        if !self.starts_with(open, self.index) {
            return Ok(false);
        }
        let from = self.index + open.chars().count();
        let (after, closed) = block_comment_end(
            &self.source,
            self.index,
            &open.chars().collect::<Vec<_>>(),
            &close.chars().collect::<Vec<_>>(),
            self.syntax.nested_comments,
            self.syntax.comment_strings,
        );
        if !closed {
            return Err(GrammarError::syntax("Unterminated comment", self.line));
        }
        let end = after - close.chars().count();
        let text = self.slice(from, end);
        self.push_comment(&block_comment_text(&text, self.column()), true, (from, end));
        self.line += text.matches('\n').count();
        self.index = end + close.chars().count();
        Ok(true)
    }

    /// Preprocessor lines and supported SQLite shell commands.
    fn directive(&mut self) -> bool {
        if self.syntax.id == "sql"
            && self.column() == 0
            && (self.starts_with(".separator", self.index)
                || self.starts_with(".output", self.index)
                || self.starts_with(".print", self.index))
        {
            let stop = self.until_line_end();
            let command = self.slice(self.index, stop);
            self.push(
                TokenType::Directive,
                command.trim_end_matches([' ', '\t', '\r']),
            );
            self.index = stop;
            return true;
        }
        let runtime = super::dialects::OBJC_RUNTIME_HEADER;
        if self.syntax.id == "objc" && self.starts_with(runtime, self.index) {
            let end = self.index + runtime.chars().count();
            if self
                .source
                .get(end)
                .is_none_or(|c| matches!(c, '\r' | '\n'))
            {
                self.push(TokenType::Directive, runtime);
                self.index = end;
                self.line += runtime.matches('\n').count();
                return true;
            }
        }
        if self.syntax.line_comment == "#" || self.at(0) != Some('#') {
            return false;
        }
        let after: String = self.source[self.index + 1..]
            .iter()
            .skip_while(|c| c.is_whitespace())
            .take(7)
            .collect();
        if !after.starts_with("include") && !after.starts_with("import") {
            return false;
        }
        let stop = self.until_line_end();
        let text = self.slice(self.index, stop);
        self.push(TokenType::Directive, text.trim());
        self.index = stop;
        true
    }

    fn go_literal(&mut self) -> Result<bool, GrammarError> {
        if self.syntax.id != "go" {
            return Ok(false);
        }
        match self.at(0) {
            Some('\'') => {
                let (raw, end) = read_quoted(
                    &self.source,
                    self.index,
                    '\'',
                    self.line,
                    false,
                    false,
                    false,
                )?;
                let rune = go_rune(&raw)
                    .ok_or_else(|| GrammarError::syntax("Invalid Go rune literal", self.line))?;
                self.push(TokenType::Number, &u32::from(rune).to_string());
                self.index = end;
            }
            Some('`') => {
                let contents = &self.source[self.index + 1..];
                let width = contents
                    .iter()
                    .position(|c| *c == '`')
                    .ok_or_else(|| GrammarError::syntax("Unterminated Go raw string", self.line))?;
                let value: String = contents[..width].iter().filter(|c| **c != '\r').collect();
                self.push_text(
                    TokenType::Text,
                    &value,
                    Some('`'),
                    InterpolationStyle::Plain,
                );
                self.tokens.last_mut().expect("pushed").decoded = true;
                self.line += value.matches('\n').count();
                self.index += width + 2;
            }
            _ => return Ok(false),
        }
        Ok(true)
    }

    fn rust_text(&mut self, verbatim: bool, kind: TokenType) -> Result<bool, GrammarError> {
        let bytes = kind == TokenType::Bytes;
        let quote = if verbatim {
            '"'
        } else {
            self.source[self.index]
        };
        let (raw, end) = if verbatim {
            let hashes = self.source[self.index + 1..]
                .iter()
                .take_while(|c| **c == '#')
                .count();
            if self.at(hashes + 1) != Some('"') {
                return Ok(false);
            }
            if hashes > 255 {
                return Err(GrammarError::syntax(
                    "Invalid Rust raw string delimiter",
                    self.line,
                ));
            }
            let start = self.index + hashes + 2;
            let width = self.source[start..]
                .windows(hashes + 1)
                .position(|part| part[0] == '"' && part[1..].iter().all(|c| *c == '#'))
                .ok_or_else(|| GrammarError::syntax("Unterminated Rust raw string", self.line))?;
            (self.slice(start, start + width), start + width + hashes + 1)
        } else {
            read_quoted(
                &self.source,
                self.index,
                quote,
                self.line,
                false,
                false,
                quote == '"',
            )?
        };
        let raw = raw.replace("\r\n", "\n");
        if raw.contains('\r') {
            return Err(GrammarError::syntax(
                "Bare carriage return in Rust text",
                self.line,
            ));
        }
        let lines = raw.matches('\n').count();
        if bytes && (!raw.is_ascii() || quote == '\'' && raw.contains(['\n', '\t'])) {
            return Err(GrammarError::syntax("Invalid Rust byte literal", self.line));
        }
        let value = if verbatim && kind == TokenType::CString {
            raw.bytes().map(char::from).collect()
        } else if verbatim {
            raw
        } else {
            rust_escapes(&raw, kind)
                .ok_or_else(|| GrammarError::syntax("Invalid Rust text escape", self.line))?
        };
        if bytes && quote == '\'' && value.chars().count() != 1 {
            return Err(GrammarError::syntax("Invalid Rust byte literal", self.line));
        }
        if kind == TokenType::CString && value.contains('\0') {
            return Err(GrammarError::syntax("NUL in Rattle C string", self.line));
        }
        self.push_text(kind, &value, Some(quote), InterpolationStyle::Plain);
        self.tokens.last_mut().expect("pushed").decoded = true;
        self.line += lines;
        self.index = end;
        Ok(true)
    }

    fn rattle_lifetime(&mut self) -> bool {
        if !self.syntax.preserve_borrows
            || self.at(0) != Some('\'')
            || !self
                .at(1)
                .is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
        {
            return false;
        }
        let len = 1 + self.source[self.index + 1..]
            .iter()
            .take_while(|c| c.is_ascii_alphanumeric() || **c == '_')
            .count();
        if self.at(len) == Some('\'') {
            return false;
        }
        let name = self.slice(self.index, self.index + len);
        self.push(TokenType::Name, &name);
        self.index += len;
        true
    }

    fn text(&mut self) -> Result<bool, GrammarError> {
        if self.rattle_lifetime() {
            return Ok(true);
        }
        if self.syntax.id == "zig" && self.starts_with("@\"", self.index) {
            let (raw, end) = read_quoted(
                &self.source,
                self.index + 1,
                '"',
                self.line,
                false,
                false,
                false,
            )?;
            let value = zig_text(&raw)
                .filter(|name| !name.is_empty() && !name.contains('\0'))
                .ok_or_else(|| GrammarError::syntax("Invalid Zig identifier", self.line))?;
            self.push_text(
                TokenType::Name,
                &value,
                Some('"'),
                InterpolationStyle::Plain,
            );
            let token = self.tokens.last_mut().expect("just pushed");
            token.span = Some((self.index + 2, end - 1));
            token.decoded = true;
            self.index = end;
            return Ok(true);
        }
        if self.syntax.id == "python" && self.python_literal()? {
            return Ok(true);
        }
        if self.syntax.id == "rust"
            && self.starts_with("'static", self.index)
            && self
                .at(7)
                .is_none_or(|next| !(next.is_alphanumeric() || matches!(next, '_' | '\'')))
        {
            self.push(TokenType::Name, "'static");
            self.index += 7;
            return Ok(true);
        }
        let Some(character) = self.at(0) else {
            return Ok(false);
        };
        if self.syntax.id == "rattle"
            && matches!(character, 'b' | 'c')
            && (matches!(self.at(1), Some('r' | '"'))
                || character == 'b' && self.at(1) == Some('\''))
        {
            let kind = if character == 'b' {
                TokenType::Bytes
            } else {
                TokenType::CString
            };
            self.index += 1;
            if self.rust_text(self.at(0) == Some('r'), kind)? {
                return Ok(true);
            }
            self.index -= 1;
        }
        if matches!(self.syntax.id, "rust" | "rattle") && matches!(character, 'r' | '"') {
            return self.rust_text(character == 'r', TokenType::Text);
        }
        if matches!(self.syntax.id, "rust" | "rattle") && character == '\'' {
            let (raw, end) = read_quoted(
                &self.source,
                self.index,
                character,
                self.line,
                false,
                false,
                false,
            )?;
            let value = rust_character(&raw)
                .ok_or_else(|| GrammarError::syntax("Invalid Rust character literal", self.line))?;
            self.push_text(
                TokenType::Text,
                &value.to_string(),
                Some(character),
                InterpolationStyle::Plain,
            );
            self.tokens.last_mut().expect("pushed").decoded = true;
            self.index = end;
            return Ok(true);
        }
        let is_quote = |c: Option<char>| c.is_some_and(|c| self.syntax.quotes.contains(&c));
        // A prefix such as Python's f or Nim's fmt marks an interpolated
        // literal.
        let prefix = self.syntax.interpolation.iter().find_map(|entry| {
            entry.prefix.filter(|prefix| {
                self.starts_with(prefix, self.index) && is_quote(self.at(prefix.chars().count()))
            })
        });
        if prefix.is_none() && !is_quote(Some(character)) {
            return Ok(false);
        }
        let start = self.index + prefix.map_or(0, |prefix| prefix.chars().count());
        let quote = self.source[start];
        let doubled =
            self.syntax.doubled_quotes || (self.syntax.id == "nim" && prefix == Some("fmt"));
        let multiline = quote == '`' || matches!(self.syntax.id, "fortran" | "rocq" | "sql" | "vb");
        let raw_gml = self.syntax.id == "gml" && prefix.is_none();
        let style = interpolation_style(self.syntax, quote, prefix);
        let (raw, end) = if super::interpolation::has_nested_quotes(style)
            || (self.syntax.id == "lean" && style == InterpolationStyle::Braces)
        {
            let end =
                super::interpolation::braced_delimiter_end(&self.source, start + 1, quote, style)
                    .ok_or_else(|| {
                    GrammarError::syntax(
                        format!("Unterminated {} text literal", self.syntax.label),
                        self.line,
                    )
                })?;
            (self.slice(start + 1, end - 1), end)
        } else if self.syntax.id == "bash" && quote == '"' {
            let indexes =
                (start + 1..self.source.len()).map(|index| (index + 1, self.source[index]));
            let end = bash_delimiter_end(indexes, quote)
                .ok_or_else(|| GrammarError::syntax("Unterminated Bash text literal", self.line))?;
            (self.slice(start + 1, end - 1), end)
        } else if raw_gml || (self.syntax.id == "sql" && quote == '[') {
            // SQLite bracketed names end at the first closing bracket.
            let (close, error) = if raw_gml {
                (quote, "Unterminated GameMaker text literal")
            } else {
                (']', "Unterminated SQL identifier")
            };
            let contents = &self.source[start + 1..];
            let width = contents
                .iter()
                .position(|character| *character == close)
                .ok_or_else(|| GrammarError::syntax(error, self.line))?;
            (contents[..width].iter().collect(), start + width + 2)
        } else {
            read_quoted(
                &self.source,
                start,
                quote,
                self.line,
                doubled,
                self.syntax.id == "python",
                multiline,
            )?
        };
        let kind = if self.syntax.id == "sql" && quote != '\'' {
            TokenType::Name
        } else {
            TokenType::Text
        };
        let lines = raw.matches('\n').count();
        let raw = if self.syntax.id == "fortran" && lines > 0 {
            let mut value = String::new();
            let mut rest = raw.as_str();
            while let Some((head, tail)) = rest.split_once('\n') {
                let head = head.trim_end_matches([' ', '\t', '\r']).strip_suffix('&');
                let tail = tail.trim_start_matches([' ', '\t']).strip_prefix('&');
                let (Some(head), Some(tail)) = (head, tail) else {
                    return Err(GrammarError::syntax("Unterminated text literal", self.line));
                };
                value.push_str(head);
                rest = tail;
            }
            value.push_str(rest);
            value
        } else {
            raw
        };
        self.push_text(kind, &raw, Some(quote), style);
        // Doubled quotes are already read, so the text has no escapes left.
        self.tokens.last_mut().expect("pushed").decoded = doubled || raw_gml;
        self.line += lines;
        self.index = end;
        Ok(true)
    }

    // Consume the source spelling, but pass an exact decimal to the parser.
    fn integer_widths(&self) -> &'static [&'static str] {
        if self.syntax.preserve_borrows {
            &[
                "i8", "u8", "i16", "u16", "i32", "u32", "i64", "u64", "i128", "u128", "isize",
                "usize",
            ]
        } else if self.syntax.id == "rust" {
            &["i64", "usize"]
        } else {
            &[]
        }
    }

    fn based_integer(&self) -> Option<(usize, u128)> {
        let rest = &self.source[self.index..];
        let id = if self.syntax.preserve_borrows {
            "rust"
        } else {
            self.syntax.id
        };
        let prefix = rest[1];
        if id == "rust" && prefix.is_ascii_uppercase() {
            return None;
        }
        let base = match prefix.to_ascii_lowercase() {
            'b' => 2,
            'o' => 8,
            'x' => 16,
            _ => return None,
        };
        let length = 2 + rest[2..]
            .iter()
            .take_while(|c| c.is_alphanumeric() || **c == '_')
            .count();
        let digits = self.slice(self.index + 2, self.index + length);
        // Leave the suffix for the same type check as a decimal integer.
        let digits = self
            .integer_widths()
            .iter()
            .find_map(|width| digits.strip_suffix(*width))
            .unwrap_or(&digits);
        if (matches!(id, "javascript" | "typescript") && digits.starts_with('_'))
            || (id != "rust" && (digits.ends_with('_') || digits.contains("__")))
        {
            return None;
        }
        let value = u128::from_str_radix(&digits.replace('_', ""), base).ok()?;
        (self.syntax.preserve_borrows || value <= crate::meta::MAX_SAFE_INTEGER as u128)
            .then_some((2 + digits.len(), value))
    }

    fn number(&mut self) -> bool {
        let rest = &self.source[self.index..];
        let id = if self.syntax.preserve_borrows {
            "rust"
        } else {
            self.syntax.id
        };
        let separated = matches!(id, "javascript" | "typescript" | "go" | "python" | "rust");
        // Some languages group only the integer part in this reader.
        let mut length = match id {
            "cpp" => grouped_digits(rest, '\'', false),
            "ada" | "crystal" | "elixir" | "groovy" | "julia" | "nim" | "perl" | "php" | "ruby"
            | "zig" => grouped_digits(rest, '_', false),
            "csharp" | "d" | "dart" | "java" | "kotlin" | "swift" => {
                grouped_digits(rest, '_', true)
            }
            _ => decimal_digits(rest, separated, id == "rust"),
        };
        if length == 0
            && !(separated
                && id != "rust"
                && rest.first() == Some(&'.')
                && rest.get(1).is_some_and(char::is_ascii_digit))
        {
            return false;
        }
        if separated
            && rest[0] == '0'
            && matches!(rest.get(1), Some('b' | 'B' | 'o' | 'O' | 'x' | 'X'))
        {
            if id == "go" && matches!(rest.get(1), Some('x' | 'X')) {
                if let Some((length, value)) = hex_real::go_hex_real(&rest[2..]) {
                    self.push(TokenType::Number, &format!("{value:e}"));
                    self.index += 2 + length;
                    return true;
                }
                // A failed hexadecimal fraction must not become member access.
                let after = rest[2..]
                    .iter()
                    .take_while(|c| c.is_ascii_hexdigit() || **c == '_')
                    .count();
                if rest.get(2 + after) == Some(&'.') {
                    return false;
                }
            }
            let Some((length, value)) = self.based_integer() else {
                return false;
            };
            let decimal = value.to_string();
            self.push(TokenType::Number, &decimal);
            self.index += length;
            if let Some(suffix) = self.rust_integer_suffix(&decimal) {
                self.tokens.last_mut().expect("pushed").rust_integer_suffix = Some(suffix);
                self.index += suffix.len();
            }
            return true;
        }
        if rest.get(length) == Some(&'.') {
            let fraction = decimal_digits(&rest[length + 1..], separated, id == "rust");
            // Do not swallow the start of a range or member access.
            if fraction > 0
                || (separated
                    && id != "rust"
                    && exponent(&rest[length + 1..], false, true, false) > 0)
                || (separated
                    && !rest
                        .get(length + 1)
                        .is_some_and(|c| *c == '.' || is_name_start(*c)))
            {
                length += 1 + fraction;
            }
        }
        // Fortran writes the exponent of a double precision real with d: 1.5d-7.
        let fortran = self.syntax.id == "fortran";
        length += exponent(&rest[length..], fortran, separated, id == "rust");
        let mut value = self.slice(self.index, self.index + length);
        if value.contains(['_', '\'']) {
            value = value.replace(['_', '\''], "");
            if (!matches!(id, "rust" | "go")
                && value.starts_with('0')
                && value.as_bytes().get(1).is_some_and(u8::is_ascii_digit))
                || (!self.syntax.preserve_borrows
                    && id != "python"
                    && !(id == "go" && value.starts_with('0'))
                    && value.bytes().all(|c| c.is_ascii_digit())
                    && !value
                        .parse::<u64>()
                        .is_ok_and(|n| n <= crate::meta::MAX_SAFE_INTEGER as u64))
            {
                return false;
            }
        }
        // The Go leading-zero rule applies only to integers.
        if id == "go"
            && value.starts_with('0')
            && value.len() > 1
            && value.bytes().all(|c| c.is_ascii_digit())
        {
            let Some(octal) = u64::from_str_radix(&value, 8)
                .ok()
                .filter(|n| *n <= crate::meta::MAX_SAFE_INTEGER as u64)
            else {
                return false;
            };
            value = octal.to_string();
        }
        if fortran {
            value = value.replacen(['d', 'D'], "e", 1);
        }
        let mut real_width = None;
        if matches!(id, "rust" | "blood") && !value.ends_with('.') {
            let suffix = length + rest[length..].iter().take_while(|&&ch| ch == '_').count();
            let width = match rest.get(suffix..suffix + 3) {
                Some(['f', '3', '2']) if self.syntax.preserve_borrows => Some("f32"),
                Some(['f', '6', '4']) if id == "rust" || length == suffix => Some("f64"),
                _ => None,
            };
            if let Some(width) = width
                && !rest.get(suffix + 3).is_some_and(|c| is_word(*c))
            {
                if !value.contains(['.', 'e', 'E']) {
                    value.push_str(".0");
                }
                if self.syntax.preserve_borrows {
                    real_width = Some(width);
                }
                length = suffix + 3;
            }
        }
        self.push(TokenType::Number, &value);
        self.index += length;
        let wide_suffix = if id == "blood" { "i64" } else { "_i64" };
        if matches!(id, "crystal" | "blood")
            && value.bytes().all(|b| b.is_ascii_digit())
            && self.starts_with(wide_suffix, self.index)
            && !self.at(wide_suffix.len()).is_some_and(is_word)
        {
            self.index += wide_suffix.len();
            return true;
        }
        if matches!(
            self.syntax.id,
            "java" | "csharp" | "kotlin" | "groovy" | "d"
        ) && value.bytes().all(|b| b.is_ascii_digit())
            && (self.at(0) == Some('L')
                || (!matches!(self.syntax.id, "kotlin" | "d") && self.at(0) == Some('l')))
            && !self
                .at(1)
                .is_some_and(|next| next == '_' || next.is_alphanumeric())
        {
            self.index += 1;
            return true;
        }
        if matches!(self.syntax.id, "c" | "cpp" | "objc")
            && value.bytes().all(|b| b.is_ascii_digit())
            && (self.starts_with("LL", self.index) || self.starts_with("ll", self.index))
            && !self
                .at(2)
                .is_some_and(|next| next == '_' || next.is_alphanumeric())
        {
            self.index += 2;
            return true;
        }
        let rust_suffix = self.rust_integer_suffix(&value);
        if let Some(token) = self.tokens.last_mut() {
            token.rust_integer_suffix = real_width.or(rust_suffix);
        }
        let suffix = rust_suffix
            .or(self.syntax.number_suffix)
            .or(self.syntax.long_suffix);
        if let Some(suffix) = suffix.filter(|suffix| self.starts_with(suffix, self.index)) {
            self.index += suffix.chars().count();
        }
        true
    }

    fn rust_integer_suffix(&self, value: &str) -> Option<&'static str> {
        if !value.bytes().all(|byte| byte.is_ascii_digit()) {
            return None;
        }
        self.integer_widths().iter().copied().find(|suffix| {
            self.starts_with(suffix, self.index)
                && !self
                    .at(suffix.len())
                    .is_some_and(|next| next == '_' || next.is_alphanumeric())
        })
    }

    /// Names, including Rust macro names such as `println!` (but not `x != y`).
    /// Where `!` starts a comment (Fortran), it never ends a name.
    fn name(&mut self) -> bool {
        let java = self.syntax.id == "java";
        if !self
            .at(0)
            .is_some_and(|c| is_name_start(c) || (java && c == '$'))
        {
            return false;
        }
        let prefix = if self.syntax.id == "rattle"
            && self.at(0) == Some('r')
            && self.at(1) == Some('#')
            && self.at(2).is_some_and(is_name_start)
        {
            2
        } else {
            0
        };
        let mut length = prefix
            + self.source[self.index + prefix..]
                .iter()
                .take_while(|c| is_word(**c) || (java && **c == '$'))
                .count();
        if !java
            && self.syntax.line_comment != "!"
            && self.at(length) == Some('!')
            && self.at(length + 1) != Some('=')
        {
            length += 1;
        }
        let value = self.slice(self.index, self.index + length);
        let value = if self.syntax.id == "sql" {
            value.to_ascii_lowercase()
        } else {
            value
        };
        if self.syntax.id == "rattle"
            && self.syntax.preserve_borrows
            && let Some(clause) = super::rattle_contracts::closure_clause(
                &value,
                &self.tokens,
                &self.source[self.index..],
            )
        {
            self.push(TokenType::RattleClause, &clause);
            self.line += clause.matches('\n').count();
            self.index += clause.chars().count();
            return true;
        }
        self.push(TokenType::Name, &value);
        // Where the name stands, so identifiers can be renamed in place.
        self.tokens.last_mut().expect("pushed").span = Some((self.index, self.index + length));
        self.index += length;
        true
    }

    /// Read the variable in the same step to retain its sigil in `raw_span`.
    fn sigil(&mut self) -> bool {
        if self.syntax.variable_sigil.is_none()
            || self.syntax.variable_sigil != self.at(0)
            || !self.at(1).is_some_and(is_name_start)
        {
            return false;
        }
        self.index += 1;
        self.name()
    }

    fn symbol(&mut self) -> Result<bool, GrammarError> {
        let power = super::power::power_symbol(self.syntax.id);
        let xor = matches!(self.syntax.id, "rust" | "rattle").then_some("^");
        let native: &[&str] = if self.syntax.preserve_borrows {
            &["<<=", ">>=", "&=", "|=", "^=", "~", "@", "$"]
        } else {
            &[]
        };
        let Some(symbol) = native
            .iter()
            .chain(self.syntax.symbols.iter())
            .chain(power.iter())
            .chain(xor.iter())
            .chain(SYMBOLS.iter())
            .find(|candidate| {
                !(self.syntax.preserve_borrows && **candidate == "**")
                    && self.starts_with(candidate, self.index)
            })
        else {
            let character = self.at(0).unwrap_or_default();
            return Err(GrammarError::syntax(
                format!("Unexpected character \"{character}\""),
                self.line,
            ));
        };
        // R blocks and Nim closures inside calls keep their own newlines.
        let nim = self.syntax.id == "nim";
        match *symbol {
            "=" if nim
                && self.depth > 0
                && self
                    .tokens
                    .iter()
                    .rev()
                    .take(5)
                    .map(|token| token.value.as_str())
                    .eq(["}", ".", "closure", ".", "{"]) =>
            {
                self.block_depths.push(self.depth - 1);
                self.depth = 0;
            }
            ")" if nim && self.depth == 0 => {
                self.depth = self.block_depths.pop().unwrap_or_default()
            }
            "{" if self.syntax.id == "r" => self.block_depths.push(std::mem::take(&mut self.depth)),
            "}" if self.syntax.id == "r" => {
                self.depth = self.block_depths.pop().unwrap_or_default()
            }
            "(" | "[" => self.depth += 1,
            ")" | "]" if self.depth > 0 => self.depth -= 1,
            _ => {}
        }
        self.push(TokenType::Symbol, symbol);
        self.index += symbol.chars().count();
        Ok(true)
    }
}

/// Which interpolation style a text literal uses, from the language's
/// interpolation table. Literals that match no entry are plain text.
fn interpolation_style(syntax: &Syntax, quote: char, prefix: Option<&str>) -> InterpolationStyle {
    syntax
        .interpolation
        .iter()
        .find(|entry| entry.prefix == prefix && entry.quote.is_none_or(|own| own == quote))
        .map_or(InterpolationStyle::Plain, |entry| entry.style)
}

/// Rust also allows repeated and trailing separators after the first digit.
fn decimal_digits(rest: &[char], separated: bool, rust: bool) -> usize {
    if rust && rest.first().is_some_and(char::is_ascii_digit) {
        return rest
            .iter()
            .take_while(|&&c| c.is_ascii_digit() || c == '_')
            .count();
    }
    if separated {
        grouped_digits(rest, '_', false)
    } else {
        rest.iter().take_while(|c| c.is_ascii_digit()).count()
    }
}

// Leave delimiters and suffixes (e.g. Crystal's _i64) for their own readers.
fn grouped_digits(rest: &[char], separator: char, repeated: bool) -> usize {
    let mut length = 0;
    while rest.get(length).is_some_and(char::is_ascii_digit) {
        length += 1;
        if rest.get(length) == Some(&separator) {
            let mut next = length + 1;
            while repeated && rest.get(next) == Some(&separator) {
                next += 1;
            }
            if rest.get(next).is_some_and(char::is_ascii_digit) {
                length = next;
            }
        }
    }
    length
}

/// The length of the exponent (`e3`, `E-2`) that starts `rest`, or 0.
fn exponent(rest: &[char], double: bool, separated: bool, rust: bool) -> usize {
    if !matches!(rest.first(), Some('e' | 'E'))
        && !(double && matches!(rest.first(), Some('d' | 'D')))
    {
        return 0;
    }
    let sign = usize::from(matches!(rest.get(1), Some('+' | '-')));
    let prefix = if rust {
        sign + rest[1 + sign..].iter().take_while(|&&c| c == '_').count()
    } else {
        sign
    };
    let digits = decimal_digits(&rest[1 + prefix..], separated, rust);
    if digits == 0 { 0 } else { 1 + prefix + digits }
}
