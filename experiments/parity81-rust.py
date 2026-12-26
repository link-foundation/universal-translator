p='rust/src/formal/c_pointers.rs'
s=open(p).read().replace("struct Reader<'a> {",'''fn header_name(spelling: &str, cpp: bool) -> Option<&'static str> {
    let name = spelling.strip_prefix('#')?.trim_start().strip_prefix("include")?.trim_start().strip_prefix('<')?.trim_end().strip_suffix('>')?;
    match name {
        "string.h" | "cstring" => Some(if cpp { "cstring" } else { "string.h" }),
        "stddef.h" | "cstddef" => Some(if cpp { "cstddef" } else { "stddef.h" }),
        "stdbool.h" => Some("stdbool.h"),
        _ => None,
    }
}

struct Reader<'a> {
    cpp: bool,''')
s=s.replace("    fn group(&mut self,",'''    // Keep the span of the full C++ spelling while lowering the parsing
    // view to the same library, type and pointer nodes as the C reader.
    fn cpp_node(&mut self, spelling: &str) -> Option<Node> {
        let next = &self.tokens[self.index..];
        let at = |values: &[&str]| values.iter().enumerate().all(|(i,v)| next.get(i).is_some_and(|t| t.value == *v));
        let (entry,count) = match spelling {
            "std" if at(&["::"]) => {
                let member = next.get(1)?;
                let after = next.get(2).map(|t| t.value.as_str());
                if member.value != "size_t" && !(CALLS.contains_key(member.value.as_str()) && after == Some("(")) {
                    return None;
                }
                (atom(member,None,after,&member.value),2)
            }
            "static_cast" if at(&["<","std","::","size_t",">","("]) => (
                Node::new("CGroup").with("parts",vec![Node::new("CSizeType").with("before","").with("spelling","size_t")]).with("tail",""),5),
            "nullptr" => (Node::new("CNullPointer").with("spelling","NULL"),0),
            _ => return None,
        };
        self.index += count;
        self.position = self.tokens[self.index-1].raw_span?.1;
        Some(entry)
    }

    fn group(&mut self,''')
s=s.replace('            let entry = match spelling.as_str() {','''            if self.cpp && token.kind == TokenType::Name
                && let Some(entry) = self.cpp_node(&spelling) {
                let mut part = entry.with("before", before);
                part.origin = Some(self.locate.range(start, self.position));
                parts.push(part);
                continue;
            }
            let entry = match spelling.as_str() {''')
i=s.index('    if syntax.id == "c" {');j=s.index('        if !source.trim_start()',i)
s=s[:i]+'''    let cpp = syntax.id == "cpp";
    language.quotes = &['"', '\\''];
    let tokens = tokenize(source, &language).ok()?;
    let unit = if cpp && let Some(fragment) = pointer_aliases::fragment(&tokens) {
        fragment
    } else {
        if cpp && !tokens.iter().any(|t| t.kind == TokenType::Symbol && t.value == "->") {
            return None;
        }
        if tokens.iter().any(|t| t.kind == TokenType::Directive && header_name(&t.value,cpp).is_none()) {
            return None;
        }
'''+s[j:]
s=s.replace('        let mut reader = Reader {','        let mut reader = Reader {\n            cpp,')
s=s.replace('        "CStringOperation" => {','''        "CPunctuation" if entry.str("spelling").is_some_and(|s| s.starts_with('#')) => {
            let spelling = entry.str("spelling").unwrap_or_default();
            return Ok(header_name(spelling,cpp).map_or_else(|| spelling.to_owned(),|name| format!("#include <{name}>")));
        }
        "CStringOperation" => {''')
s=s.replace('        for name in headers.iter().rev() {','''        for part in unit.nodes("parts") {
            if part.is("CPunctuation") && let Some(name) = part.str("spelling").and_then(|s| header_name(s,true)) {
                headers.remove(name);
            }
        }
        for name in headers.iter().rev() {''')
open(p,'w').write(s)
