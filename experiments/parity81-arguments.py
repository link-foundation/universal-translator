p='rust/src/formal/rules/argument_passing.rs'
s=open(p).read().replace('            | "objc"','            | "objc"\n            | "d"\n            | "vb"\n            | "gml"').replace('matches!(to, "rust" | "cpp")','matches!(to, "rust" | "cpp" | "swift" | "nim")').replace('if to == "rust"\n                && item.is("Call")','if matches!(to,"rust" | "swift")\n                && item.is("Call")')
open(p,'w').write(s)
p='rust/src/formal/rules.rs'
s=open(p).read().replace('syntax.id != "rust"\n                        || !item.nodes("parameters").iter().any','!item.nodes("parameters").iter().any')
open(p,'w').write(s)
p='rust/src/formal/parser/annotations.rs'
s=open(p).read().replace('        let spelling = words.join(" ");\n        let mut parameter', '''        if self.syntax.id == "cpp"
            && words.last().is_some_and(|s| s == "&")
            && !words.iter().any(|s| s == "const")
            && let Some(kind) = source_type(&words[..words.len()-1].join(" ")).filter(|ty| ty.starts_with("array"))
        {
            return Ok(Node::new("Parameter").with("name",name).with("type",kind).with("passing","mutable-reference"));
        }
        let spelling = words.join(" ");
        let mut parameter''')
open(p,'w').write(s)
p='rust/src/formal/parser/mod.rs'
s=open(p).read().replace('                    let parameter_name = self.expect_name()?;\n                    let annotated', '''                    let php_reference = self.syntax.id == "php" && self.accept("&");
                    let parameter_name = self.expect_name()?;
                    let annotated''').replace('let by_reference = annotated','let rust_borrow = annotated').replace('if by_reference {\n                        self.position += 2;', 'if rust_borrow {\n                        self.position += 2;').replace('                    let kind = if annotated {','''                    let by_reference = php_reference || rust_borrow ||
                        (annotated && self.syntax.id == "swift" && self.accept("inout")) ||
                        (annotated && self.syntax.id == "nim" && self.accept("var"));
                    let kind = if annotated {''').replace('            // Where "=" compares (Pascal, Ada, Visual Basic),','''            // The inout parameter already carries the passing convention.
            if self.syntax.id == "swift" {
                self.accept("&");
            }
            // Where "=" compares (Pascal, Ada, Visual Basic),''')
open(p,'w').write(s)
p='rust/src/formal/emitter.rs'
s=open(p).read().replace('                            "cpp" => written.push(\'&\'),','''                            "cpp" => written.push('&'),
                            "swift" => written = format!("inout {written}"),
                            "nim" => written = format!("var {written}"),''').replace('typed(self, &|id, _| format!("$'+'{id}"))','''item.nodes("parameters").iter().map(|p| {
                    let prefix = if p.str("passing") == Some("mutable-reference") { "&" } else { "" };
                    format!("{prefix}${}",p.str("name").unwrap_or_default())
                }).collect::<Vec<_>>().join(", ")''')
open(p,'w').write(s)
p='rust/src/formal/array_spellings.rs'
s=open(p).read().replace('        // Bare braces only work', '''        if self.id() == "swift" && matches!(argument.str("passing"),Some("mutable-reference" | "reborrow")) {
            return Ok(format!("&{}",self.expression(argument)?));
        }
        // Bare braces only work''')
open(p,'w').write(s)
