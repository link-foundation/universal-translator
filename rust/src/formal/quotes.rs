use super::emitter::{Emitter, Format};

impl Emitter {
    pub(crate) fn escape(&self, value: &str, format: Format) -> String {
        let mut result = value
            .replace('\\', "\\\\")
            .replace('"', "\\\"")
            .replace('\n', "\\n")
            .replace('\t', "\\t")
            .replace('\r', "\\r");
        let nul = match self.id() {
            "javascript" | "typescript" | "python" | "ruby" | "go" | "java" | "csharp"
            | "kotlin" | "dart" => Some("\\u0000"),
            "php" | "perl" | "d" | "nim" | "lean" | "zig" => Some("\\x00"),
            "lua" | "cpp" => Some("\\000"),
            "rust" => Some("\\u{0}"),
            _ => None,
        };
        if let Some(nul) = nul {
            result = result.replace('\0', nul);
        }
        if self.id() == "swift" && result.chars().any(char::is_control) {
            use std::fmt::Write;
            let mut escaped = String::with_capacity(result.len());
            for ch in result.chars() {
                if ch.is_control() {
                    write!(escaped, "\\u{{{:x}}}", ch as u32).unwrap();
                } else {
                    escaped.push(ch);
                }
            }
            result = escaped;
        }
        // Characters that would start an embedded variable, such as $ in PHP.
        for sigil in self.syntax.escape_sigils {
            result = result.replace(sigil, &format!("\\{sigil}"));
        }
        if self.id() == "ruby" {
            result = result.replace("#{", "\\#{");
        }
        match format {
            Format::Percent => result.replace('%', "%%"),
            Format::Braces => result.replace('{', "{{").replace('}', "}}"),
            Format::Dollar => result.replace('$', "$$"),
            Format::None => result,
        }
    }

    pub(crate) fn quote(&self, value: &str) -> String {
        let dialect = self.dialect;
        dialect.quote(self, value)
    }

    pub(crate) fn base_quote(&self, value: &str) -> String {
        format!("\"{}\"", self.escape(value, Format::None))
    }

    pub(crate) fn text_expression(&mut self, value: &str) -> String {
        let literal = self.quote(value);
        if self.id() == "cpp" && value.contains('\0') {
            self.uses.insert("string");
            return format!("std::string({literal}, {})", value.len());
        }
        literal
    }
}
