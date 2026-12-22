//! Context-dependent fallback for complete Rust modules outside the portable
//! grammar. Resolve imports and group impls before emitting any bodies. The
//! browser uses this same reader compiled for wasm32 (scripts/rust-python).
use proc_macro2::{Span, TokenStream, TokenTree};
use quote::ToTokens;
use std::collections::{BTreeMap, BTreeSet};
use syn::{
    BinOp, Block, Expr, FnArg, Item, Lit, Pat, Path, Stmt, Type, UseTree, parse::Parser,
    punctuated::Punctuated, spanned::Spanned, visit::Visit,
};

type Result<T> = std::result::Result<T, ()>;

fn name(id: &syn::Ident) -> String {
    let text = id.to_string();
    let raw = text.trim_start_matches("r#");
    if matches!(
        raw,
        "False"
            | "True"
            | "and"
            | "as"
            | "assert"
            | "async"
            | "await"
            | "break"
            | "class"
            | "continue"
            | "def"
            | "del"
            | "elif"
            | "else"
            | "except"
            | "finally"
            | "for"
            | "from"
            | "global"
            | "if"
            | "import"
            | "in"
            | "is"
            | "lambda"
            | "nonlocal"
            | "not"
            | "or"
            | "pass"
            | "raise"
            | "return"
            | "try"
            | "while"
            | "with"
            | "yield"
    ) {
        format!("{raw}_")
    } else {
        raw.to_owned()
    }
}

fn path(p: &Path) -> String {
    p.segments
        .iter()
        .map(|s| name(&s.ident))
        .collect::<Vec<_>>()
        .join(".")
}

// Only elide imports for operations supplied by the Python writer. Other
// modules (even standard ones) must remain attachable under the local alias.
fn native_binding(full: &str) -> bool {
    matches!(
        full,
        "std.collections.BTreeSet"
            | "std.collections.HashSet"
            | "std.collections.HashMap"
            | "std.hint.black_box"
            | "std.io"
            | "std.io.stdin"
            | "std.io.BufRead"
            | "std.time.Instant"
    )
}

fn type_name(t: &Type) -> Result<String> {
    match t {
        Type::Path(p) => Ok(path(&p.path)),
        Type::Reference(r) => type_name(&r.elem),
        Type::Array(_) | Type::Slice(_) => Ok("list".into()),
        Type::Tuple(_) => Ok("tuple".into()),
        _ => Err(()),
    }
}

fn pattern(p: &Pat) -> Result<String> {
    match p {
        Pat::Ident(i) => Ok(name(&i.ident)),
        Pat::Reference(r) => pattern(&r.pat),
        Pat::Type(t) => pattern(&t.pat),
        Pat::Wild(_) => Ok("_".into()),
        Pat::Tuple(t) => Ok(format!(
            "({})",
            t.elems
                .iter()
                .map(pattern)
                .collect::<Result<Vec<_>>>()?
                .join(", ")
        )),
        Pat::Slice(s) => Ok(format!(
            "[{}]",
            s.elems
                .iter()
                .map(pattern)
                .collect::<Result<Vec<_>>>()?
                .join(", ")
        )),
        _ => Err(()),
    }
}

fn member(m: &syn::Member) -> String {
    match m {
        syn::Member::Named(id) => name(id),
        syn::Member::Unnamed(n) => format!("[{}]", n.index),
    }
}

#[derive(Default)]
struct Writer {
    imports: BTreeSet<String>,
    bindings: BTreeMap<String, String>,
    defaults: BTreeMap<String, String>,
    widths: BTreeMap<String, u32>,
    arrays: BTreeSet<String>,
    ordered: BTreeSet<String>,
    locals: BTreeSet<String>,
    lines: Vec<String>,
    comments: Vec<(usize, String)>,
    depth: usize,
    assertion: bool,
    instance: bool,
    external: BTreeSet<String>,
    external_fields: BTreeSet<String>,
    rejected: Vec<(usize, usize)>,
}

impl Writer {
    fn line(&mut self, text: impl AsRef<str>) {
        self.lines
            .push(format!("{}{}", "    ".repeat(self.depth), text.as_ref()));
    }

    fn comments_before(&mut self, span: Span) {
        while self
            .comments
            .last()
            .is_some_and(|(line, _)| *line < span.start().line)
        {
            let (_, comment) = self.comments.pop().unwrap();
            self.line(comment);
        }
    }

    fn import(&mut self, prefix: &str, tree: &UseTree, local_scope: bool) {
        let (original, alias) = match tree {
            UseTree::Path(p) => {
                let part = name(&p.ident);
                let next = if prefix.is_empty() {
                    part
                } else {
                    format!("{prefix}.{part}")
                };
                return self.import(&next, &p.tree, local_scope);
            }
            UseTree::Group(g) => {
                for part in &g.items {
                    self.import(prefix, part, local_scope);
                }
                return;
            }
            UseTree::Name(n) => (name(&n.ident), None),
            UseTree::Rename(n) => (name(&n.ident), Some(name(&n.rename))),
            UseTree::Glob(_) => ("*".into(), None),
        };
        let full = match (prefix, original.as_str()) {
            (_, "self") => prefix.to_owned(),
            ("", _) => original,
            _ => format!("{prefix}.{original}"),
        };
        let (module, item) = full.rsplit_once('.').unwrap_or(("", &full));
        let local = alias.as_deref().unwrap_or(item);
        self.bindings.insert(local.to_owned(), full.clone());
        if native_binding(&full) {
            return;
        }
        let module = module
            .strip_prefix("crate.")
            .or_else(|| module.strip_prefix("self."))
            .unwrap_or(module);
        let suffix = alias.map(|a| format!(" as {a}")).unwrap_or_default();
        let statement = if matches!(module, "" | "self" | "crate") {
            format!("import {item}{suffix}")
        } else {
            let mut module = module;
            let mut relative = String::new();
            while module == "super" || module.starts_with("super.") {
                if relative.is_empty() {
                    relative.push('.');
                }
                relative.push('.');
                module = module.strip_prefix("super.").unwrap_or("");
            }
            format!("from {relative}{module} import {item}{suffix}")
        };
        if local_scope {
            self.line(statement);
        } else {
            self.imports.insert(statement);
        }
    }

    fn external_type(&self, ty: &str) -> bool {
        if let Some(qualified) = ty
            .strip_prefix("crate.")
            .or_else(|| ty.strip_prefix("self."))
            && let Some((module, _)) = qualified.split_once('.')
            && !module.starts_with(char::is_uppercase)
        {
            return true;
        }
        let first = ty.split('.').next().unwrap();
        self.bindings
            .get(first)
            .is_some_and(|full| !native_binding(full))
    }

    fn imported_value(&self, e: &Expr) -> bool {
        match e {
            Expr::Path(p) => self.external.contains(&path(&p.path)),
            Expr::Call(c) => {
                matches!(c.func.as_ref(), Expr::Path(p) if self.external_type(&path(&p.path)))
            }
            Expr::Field(f) => {
                matches!(f.base.as_ref(), Expr::Path(p) if p.path.is_ident("self"))
                    && self.external_fields.contains(&member(&f.member))
            }
            Expr::MethodCall(m) if m.method == "unwrap" => self.imported_value(&m.receiver),
            Expr::Try(t) => self.imported_value(&t.expr),
            Expr::Reference(r) => self.imported_value(&r.expr),
            Expr::Paren(p) => self.imported_value(&p.expr),
            _ => false,
        }
    }

    fn value_path(&mut self, p: &Path) -> String {
        let id = path(p);
        let value = self.resolve(&id);
        // Qualified calls can reference siblings without a use declaration.
        // Stop at a type name in paths like crate::store::Reader::new.
        if (id.starts_with("crate.") || id.starts_with("self."))
            && let Some((parent, _)) = value.rsplit_once('.')
        {
            let module = parent
                .split('.')
                .take_while(|part| !part.starts_with(char::is_uppercase))
                .collect::<Vec<_>>()
                .join(".");
            if !module.is_empty() {
                self.imports.insert(format!("import {module}"));
            }
        }
        value
    }

    fn resolve(&self, id: &str) -> String {
        if id == "Self" || id.starts_with("Self.") {
            let class = if self.instance { "type(self)" } else { "cls" };
            return format!("{class}{}", &id[4..]);
        }
        let first = id.split('.').next().unwrap();
        if let Some(full) = self.bindings.get(first)
            && native_binding(full)
        {
            return format!("{full}{}", &id[first.len()..]);
        }
        id.strip_prefix("crate.")
            .or_else(|| id.strip_prefix("self."))
            .unwrap_or(id)
            .to_owned()
    }

    fn module(&mut self, items: &[Item]) -> Result<()> {
        let mut classes = BTreeMap::<String, Vec<&syn::ItemImpl>>::new();
        for item in items {
            match item {
                Item::Use(u) => self.import("", &u.tree, false),
                Item::Mod(m) if m.content.is_none() => {
                    let module = name(&m.ident);
                    self.bindings.insert(module.clone(), module.clone());
                    self.imports.insert(format!("import {module}"));
                }
                Item::Struct(s) => {
                    classes.entry(name(&s.ident)).or_default();
                }
                Item::Impl(i) => {
                    classes.entry(type_name(&i.self_ty)?).or_default().push(i);
                }
                _ => (),
            }
        }
        for item in items {
            match item {
                Item::Use(_) | Item::Impl(_) => (),
                Item::Mod(m) if m.content.is_none() => (),
                Item::Type(t) => {
                    let id = name(&t.ident);
                    let ty = match type_name(&t.ty)?.as_str() {
                        "u8" | "u16" | "u32" | "u64" | "usize" | "i8" | "i16" | "i32" | "i64"
                        | "isize" => "int".into(),
                        "f32" | "f64" => "float".into(),
                        "String" | "str" => "str".into(),
                        _ => type_name(&t.ty)?,
                    };
                    self.line(format!("{id} = {ty}"));
                }
                Item::Trait(t) => {
                    self.line(format!("class {}:", name(&t.ident)));
                    self.depth += 1;
                    if t.items.is_empty() {
                        self.line("pass");
                    }
                    for method in &t.items {
                        let syn::TraitItem::Fn(f) = method else {
                            return Err(());
                        };
                        self.function(&f.sig, f.default.as_ref(), true)?;
                    }
                    self.depth -= 1;
                }
                Item::Const(c) => {
                    let value = self.expr(&c.expr)?;
                    self.line(format!("{} = {value}", name(&c.ident)));
                }
                _ => (),
            }
        }
        for (id, impls) in classes {
            let fields = items.iter().find_map(|i| match i {
                Item::Struct(s) if name(&s.ident) == id => Some(&s.fields),
                _ => None,
            });
            let mut bases = Vec::new();
            if fields.is_none() {
                bases.push(id.clone());
            }
            for i in &impls {
                if let Some((_, t, _)) = &i.trait_ {
                    bases.push(path(t));
                }
            }
            let parents = if bases.is_empty() {
                String::new()
            } else {
                format!("({})", bases.join(", "))
            };
            if fields.is_some() {
                self.imports
                    .insert("from dataclasses import dataclass".into());
                self.line("@dataclass");
            }
            if id.contains('.') {
                return Err(());
            }
            self.line(format!("class {id}{parents}:"));
            self.depth += 1;
            let start = self.lines.len();
            self.defaults.clear();
            self.ordered.clear();
            self.external_fields.clear();
            if let Some(fields) = fields {
                for field in fields {
                    let key = name(field.ident.as_ref().ok_or(())?);
                    self.line(format!("{key}: object"));
                    if type_name(&field.ty).is_ok_and(|ty| self.external_type(&ty)) {
                        self.external_fields.insert(key.clone());
                    }
                    if let Some(default) = self.element_default(&field.ty) {
                        if default.contains("set()")
                            && field.ty.to_token_stream().to_string().contains("BTreeSet")
                        {
                            self.ordered.insert(key.clone());
                        }
                        self.defaults.insert(key, default);
                    }
                }
            }
            for i in impls {
                for method in &i.items {
                    let syn::ImplItem::Fn(f) = method else {
                        return Err(());
                    };
                    self.function(&f.sig, Some(&f.block), true)?;
                }
            }
            if self.lines.len() == start {
                self.line("pass");
            }
            self.depth -= 1;
        }
        let mut main = false;
        for item in items {
            match item {
                Item::Fn(f) => {
                    let start = self.lines.len();
                    if self.function(&f.sig, Some(&f.block), false).is_ok() {
                        main |= f.sig.ident == "main";
                    } else {
                        self.lines.truncate(start);
                        self.depth = 0;
                        self.reject(item);
                    }
                }
                Item::Struct(_)
                | Item::Impl(_)
                | Item::Type(_)
                | Item::Trait(_)
                | Item::Use(_)
                | Item::Const(_) => (),
                Item::Mod(m) if m.content.is_none() => (),
                _ => self.reject(item),
            }
        }
        if main {
            self.line("if __name__ == '__main__':");
            self.line("    main()");
        }
        Ok(())
    }

    fn reject(&mut self, item: &Item) {
        let span = item.span();
        self.rejected.push((span.start().line, span.end().line));
    }

    fn element_default(&self, ty: &Type) -> Option<String> {
        let Type::Path(p) = ty else { return None };
        let syn::PathArguments::AngleBracketed(args) = &p.path.segments.last()?.arguments else {
            return None;
        };
        let syn::GenericArgument::Type(item) = args.args.first()? else {
            return None;
        };
        self.default_value(item)
    }

    fn default_value(&self, ty: &Type) -> Option<String> {
        if let Type::Array(a) = ty {
            let Expr::Lit(n) = &a.len else { return None };
            let Lit::Int(len) = &n.lit else { return None };
            return Some(format!(
                "[{} for _ in range({})]",
                self.default_value(&a.elem)?,
                len.base10_digits()
            ));
        }
        Some(match self.resolve(&type_name(ty).ok()?).as_str() {
            "std.collections.BTreeSet" | "std.collections.HashSet" => "set()".into(),
            "Vec" => "[]".into(),
            "bool" => "False".into(),
            "String" => "''".into(),
            _ => return None,
        })
    }

    fn function(&mut self, sig: &syn::Signature, body: Option<&Block>, method: bool) -> Result<()> {
        self.comments_before(sig.span());
        self.widths.clear();
        self.arrays.clear();
        self.locals.clear();
        self.external.clear();
        self.instance = sig.receiver().is_some();
        let mut params = Vec::new();
        let mut unpack = Vec::new();
        if method && sig.receiver().is_none() {
            self.line("@classmethod");
            params.push("cls".to_owned());
        }
        for arg in &sig.inputs {
            match arg {
                FnArg::Receiver(_) => params.push("self".into()),
                FnArg::Typed(t) => {
                    let p = pattern(&t.pat)?;
                    if type_name(&t.ty).is_ok_and(|ty| self.external_type(&ty)) {
                        self.external.insert(p.clone());
                    }
                    if p.starts_with(['[', '(']) {
                        let temporary = format!("_arg{}", params.len());
                        unpack.push(format!("{p} = {temporary}"));
                        params.push(temporary);
                    } else {
                        params.push(p)
                    }
                }
            }
        }
        self.locals.extend(params.iter().cloned());
        self.line(format!("def {}({}):", name(&sig.ident), params.join(", ")));
        self.depth += 1;
        for line in unpack {
            self.line(line);
        }
        if let Some(body) = body {
            self.block(body, true)?;
        } else {
            self.line("raise NotImplementedError");
        }
        self.depth -= 1;
        Ok(())
    }

    fn block(&mut self, block: &Block, returns: bool) -> Result<()> {
        // Rust use declarations are visible throughout their block. Restore
        // aliases even if we have to recover from an unsupported statement.
        let mut outer = None;
        let start = self.lines.len();
        for stmt in &block.stmts {
            if let Stmt::Item(Item::Use(u)) = stmt {
                outer.get_or_insert_with(|| self.bindings.clone());
                self.import("", &u.tree, true);
            }
        }
        let result = self.statements(block, returns);
        if let Some(bindings) = outer {
            self.bindings = bindings;
        }
        if start == self.lines.len() {
            self.line("pass");
        }
        result
    }

    fn statements(&mut self, block: &Block, returns: bool) -> Result<()> {
        for (index, stmt) in block.stmts.iter().enumerate() {
            self.comments_before(stmt.span());
            match stmt {
                Stmt::Item(Item::Use(_)) => (),
                Stmt::Local(l) => {
                    let id = pattern(&l.pat)?;
                    self.locals.insert(id.clone());
                    let value = &l.init.as_ref().ok_or(())?.expr;
                    if let Expr::Closure(c) = value.as_ref()
                        && let Expr::Block(b) = c.body.as_ref()
                    {
                        self.line(format!("def {id}({}):", arguments(c)?));
                        self.depth += 1;
                        let mut writes = Writes::default();
                        writes.visit_block(&b.block);
                        for var in writes.names {
                            if !self.locals.contains(&var) {
                                continue;
                            }
                            self.line(format!("nonlocal {var}"));
                        }
                        self.block(&b.block, true)?;
                        self.depth -= 1;
                        continue;
                    }
                    if let Expr::Lit(lit) = value.as_ref()
                        && let Lit::Int(n) = &lit.lit
                        && let Some(width) = unsigned_width(n.suffix())
                    {
                        self.widths.insert(id.clone(), width);
                    }
                    let mut rhs = self.expr(value)?;
                    if self.imported_value(value)
                        || matches!(&l.pat, Pat::Type(t) if type_name(&t.ty).is_ok_and(|ty| self.external_type(&ty)))
                    {
                        self.external.insert(id.clone());
                    } else {
                        self.external.remove(&id);
                    }
                    if matches!(value.as_ref(), Expr::Array(_) | Expr::Repeat(_)) {
                        self.arrays.insert(id.clone());
                    } else if self.arrays.contains(&rhs) {
                        self.imports.insert("import copy".into());
                        rhs = format!("copy.deepcopy({rhs})");
                        self.arrays.insert(id.clone());
                    }
                    self.line(format!("{id} = {rhs}"));
                }
                Stmt::Expr(e, semi) => self.statement(
                    e,
                    returns && semi.is_none() && index + 1 == block.stmts.len(),
                )?,
                Stmt::Macro(m) => {
                    let code = self.mac(&m.mac)?;
                    self.line(code);
                }
                _ => return Err(()),
            }
        }
        Ok(())
    }

    fn statement(&mut self, e: &Expr, tail: bool) -> Result<()> {
        match e {
            Expr::ForLoop(f) => {
                let values = self.expr(&f.expr)?;
                self.line(format!("for {} in {values}:", pattern(&f.pat)?));
                self.depth += 1;
                self.block(&f.body, false)?;
                self.depth -= 1;
            }
            Expr::While(w) => {
                let condition = self.expr(&w.cond)?;
                self.line(format!("while {condition}:"));
                self.depth += 1;
                self.block(&w.body, false)?;
                self.depth -= 1;
            }
            Expr::If(i) => {
                let condition = self.expr(&i.cond)?;
                self.line(format!("if {condition}:"));
                self.depth += 1;
                self.block(&i.then_branch, tail)?;
                self.depth -= 1;
                if let Some((_, otherwise)) = &i.else_branch {
                    self.line("else:");
                    self.depth += 1;
                    if let Expr::Block(b) = otherwise.as_ref() {
                        self.block(&b.block, tail)?;
                    } else {
                        self.statement(otherwise, tail)?;
                    }
                    self.depth -= 1;
                }
            }
            Expr::Continue(_) => self.line("continue"),
            Expr::Break(_) => self.line("break"),
            Expr::Return(r) => {
                let code = if let Some(value) = &r.expr {
                    format!("return {}", self.expr(value)?)
                } else {
                    "return".into()
                };
                self.line(code);
            }
            Expr::Assign(a) => {
                let lhs = self.expr(&a.left)?;
                let rhs = self.expr(&a.right)?;
                self.line(format!("{lhs} = {rhs}"));
            }
            Expr::Binary(b) if assignment(&b.op) => {
                let lhs = self.expr(&b.left)?;
                let rhs = self.expr(&b.right)?;
                let op = b.op.to_token_stream();
                self.line(format!("{lhs} {op} {rhs}"));
                if let Some(width) = self.widths.get(&lhs) {
                    self.line(format!("{lhs} &= (1 << {width}) - 1"));
                }
            }
            _ => {
                let code = self.expr(e)?;
                if tail {
                    self.line(format!("return {code}"));
                } else {
                    self.line(code);
                }
            }
        }
        Ok(())
    }

    fn list<'a>(&mut self, values: impl IntoIterator<Item = &'a Expr>) -> Result<String> {
        Ok(values
            .into_iter()
            .map(|arg| self.expr(arg))
            .collect::<Result<Vec<_>>>()?
            .join(", "))
    }

    fn expr(&mut self, e: &Expr) -> Result<String> {
        Ok(match e {
            Expr::Path(p) => self.value_path(&p.path),
            Expr::Reference(r) => self.expr(&r.expr)?,
            Expr::Paren(p) => format!("({})", self.expr(&p.expr)?),
            Expr::Lit(l) => match &l.lit {
                Lit::Int(n) => n.base10_digits().to_owned(),
                Lit::Float(n) => n.base10_digits().to_owned(),
                Lit::Bool(b) => if b.value { "True" } else { "False" }.into(),
                Lit::Str(s) => quoted(&s.value()),
                Lit::Char(c) => quoted(&c.value().to_string()),
                _ => return Err(()),
            },
            Expr::Array(a) => format!("[{}]", self.list(&a.elems)?),
            Expr::Tuple(t) => format!(
                "({}{})",
                self.list(&t.elems)?,
                if t.elems.len() == 1 { "," } else { "" }
            ),
            Expr::Repeat(a) => self.repeat(&a.expr, &a.len)?,
            Expr::Index(i) => format!("{}[{}]", self.expr(&i.expr)?, self.expr(&i.index)?),
            Expr::Field(f) => {
                let separator = if matches!(f.member, syn::Member::Named(_)) {
                    "."
                } else {
                    ""
                };
                format!("{}{separator}{}", self.expr(&f.base)?, member(&f.member))
            }
            Expr::Range(r) => {
                let start = if let Some(s) = &r.start {
                    self.expr(s)?
                } else {
                    "0".into()
                };
                let end = self.expr(r.end.as_ref().ok_or(())?)?;
                let extra = if matches!(r.limits, syn::RangeLimits::Closed(_)) {
                    " + 1"
                } else {
                    ""
                };
                format!("range({start}, {end}{extra})")
            }
            Expr::Binary(b) => {
                let op = match b.op {
                    BinOp::And(_) => "and".into(),
                    BinOp::Or(_) => "or".into(),
                    BinOp::Div(_) if !real(&b.left) && !real(&b.right) => "//".into(),
                    _ => b.op.to_token_stream().to_string(),
                };
                format!("({} {op} {})", self.expr(&b.left)?, self.expr(&b.right)?)
            }
            Expr::Unary(u) => {
                let op = match u.op {
                    syn::UnOp::Neg(_) => "-",
                    syn::UnOp::Not(_) => "not ",
                    syn::UnOp::Deref(_) => "",
                    _ => return Err(()),
                };
                format!("({op}{})", self.expr(&u.expr)?)
            }
            Expr::Cast(c) => {
                let value = self.expr(&c.expr)?;
                match type_name(&c.ty)?.as_str() {
                    "f32" | "f64" => format!("float({value})"),
                    "usize" | "isize" | "i32" | "i64" => format!("int({value})"),
                    ty => format!("(int({value}) % (1 << {}))", unsigned_width(ty).ok_or(())?),
                }
            }
            Expr::Call(c) => {
                let callee = self.expr(&c.func)?;
                let args = self.list(&c.args)?;
                match callee.as_str() {
                    "Vec.new" if args.is_empty() => "[]".into(),
                    "String.new" if args.is_empty() => "''".into(),
                    "std.collections.BTreeSet.new" | "std.collections.HashSet.new" => {
                        "set()".into()
                    }
                    "std.collections.HashMap.new" => "{}".into(),
                    "std.io.stdin" => {
                        self.imports.insert("import sys".into());
                        "sys.stdin".into()
                    }
                    "std.time.Instant.now" => {
                        self.imports.insert("import time".into());
                        "time.perf_counter()".into()
                    }
                    "std.hint.black_box" | "Some" | "Ok" if c.args.len() == 1 => args,
                    "Default.default" => return Err(()),
                    _ => format!("{callee}({args})"),
                }
            }
            Expr::MethodCall(m) => self.method(m)?,
            Expr::Try(t) => self.expr(&t.expr)?,
            Expr::Closure(c) => {
                let args = arguments(c)?;
                let body = self.expr(&c.body)?;
                if args.is_empty() {
                    format!("lambda: {body}")
                } else {
                    format!("lambda {args}: {body}")
                }
            }
            Expr::Block(b) => self.expr(single(&b.block)?)?,
            Expr::If(i) => {
                let yes = self.expr(single(&i.then_branch)?)?;
                let condition = self.expr(&i.cond)?;
                let no = self.expr(&i.else_branch.as_ref().ok_or(())?.1)?;
                format!("({yes} if {condition} else {no})")
            }
            Expr::Struct(s) if s.rest.is_none() => {
                let mut args = Vec::new();
                for f in &s.fields {
                    let field = member(&f.member);
                    let value = if let Expr::MethodCall(col) = &f.expr
                        && col.method == "collect"
                        && let Expr::MethodCall(map) = col.receiver.as_ref()
                        && map.method == "map"
                        && let Some(Expr::Closure(c)) = map.args.first()
                        && let Expr::Call(call) = c.body.as_ref()
                        && let Expr::Path(p) = call.func.as_ref()
                        && path(&p.path) == "Default.default"
                    {
                        let iter = self.expr(&map.receiver)?;
                        format!(
                            "[{} for {} in {iter}]",
                            self.defaults.get(&field).ok_or(())?,
                            arguments(c)?
                        )
                    } else {
                        self.expr(&f.expr)?
                    };
                    args.push(format!("{field}={value}"));
                }
                let ty = self.value_path(&s.path);
                format!("{ty}({})", args.join(", "))
            }
            Expr::Macro(m) => self.mac(&m.mac)?,
            _ => return Err(()),
        })
    }

    fn repeat(&mut self, item: &Expr, len: &Expr) -> Result<String> {
        let value = self.expr(item)?;
        let size = self.expr(len)?;
        // Rust evaluates the fill once, then clones it.
        self.imports.insert("import copy".into());
        Ok(format!(
            "(lambda value, count: [copy.deepcopy(value) for _ in range(count)])({value}, {size})"
        ))
    }

    fn method(&mut self, m: &syn::ExprMethodCall) -> Result<String> {
        let object = self.expr(&m.receiver)?;
        let args = self.list(&m.args)?;
        let method = name(&m.method);
        // An imported receiver owns its method names, even if a method
        // is spelled like a standard collection or I/O operation.
        if self.imported_value(&m.receiver) && method != "unwrap" {
            return Ok(format!("{object}.{method}({args})"));
        }
        Ok(match (method.as_str(), m.args.len()) {
            ("push", 1) => format!("{object}.append({args})"),
            ("insert", 1) => format!("{object}.add({args})"),
            ("len", 0) => format!("len({object})"),
            ("is_empty", 0) => format!("(not {object})"),
            ("iter" | "into_iter", 0)
                if self
                    .ordered
                    .iter()
                    .any(|key| object.starts_with(&format!("self.{key}["))) =>
            {
                format!("iter(sorted({object}))")
            }
            ("iter" | "into_iter", 0) => format!("iter({object})"),
            ("copied" | "cloned" | "lock" | "unwrap" | "as_secs_f64", 0) => object,
            ("collect" | "to_vec", 0) => format!("list({object})"),
            ("clone", 0) => {
                self.imports.insert("import copy".into());
                format!("copy.deepcopy({object})")
            }
            ("lines", 0) if object == "sys.stdin" => {
                "(line.rstrip('\\n') for line in sys.stdin)".into()
            }
            ("lines", 0) => format!("{object}.splitlines()"),
            ("split_whitespace", 0) => format!("iter({object}.split())"),
            ("next", 0) => format!("next({object})"),
            ("starts_with", 1) => format!("{object}.startswith({args})"),
            ("ends_with", 1) => format!("{object}.endswith({args})"),
            ("trim", 0) => format!("{object}.strip()"),
            ("parse", 0) => {
                let ty = m
                    .turbofish
                    .as_ref()
                    .and_then(|t| t.args.first())
                    .map(|a| a.to_token_stream().to_string());
                let f = if matches!(ty.as_deref(), Some("f32" | "f64")) {
                    "float"
                } else {
                    "int"
                };
                format!("{f}({object})")
            }
            ("to_string", 0) => format!("str({object})"),
            ("map" | "filter", 1) => {
                if let Some(Expr::Closure(c)) = m.args.first() {
                    let pattern = arguments(c)?;
                    let body = self.expr(&c.body)?;
                    if method == "map" {
                        format!("({body} for {pattern} in {object})")
                    } else {
                        format!("({pattern} for {pattern} in {object} if {body})")
                    }
                } else {
                    format!("{method}({args}, {object})")
                }
            }
            ("enumerate" | "max" | "min" | "sum", 0) => format!("{method}({object})"),
            ("skip" | "take", 1) => {
                self.imports.insert("import itertools".into());
                let extra = if method == "skip" { ", None" } else { "" };
                format!("itertools.islice({object}, {args}{extra})")
            }
            ("flatten", 0) => {
                self.imports.insert("import itertools".into());
                format!("itertools.chain.from_iterable({object})")
            }
            ("sort_unstable", 0) => format!("{object}.sort()"),
            ("sort_by", 1) if args == "f64.total_cmp" => format!("{object}.sort()"),
            ("elapsed", 0) => {
                self.imports.insert("import time".into());
                format!("(time.perf_counter() - {object})")
            }
            _ => format!("{object}.{method}({args})"),
        })
    }

    fn mac(&mut self, m: &syn::Macro) -> Result<String> {
        let key = path(&m.path);
        if key == "vec" {
            let tokens = &m.tokens;
            return self.expr(&syn::parse2(quote::quote!([#tokens])).map_err(|_| ())?);
        }
        let args = Punctuated::<Expr, syn::Token![,]>::parse_terminated
            .parse2(m.tokens.clone())
            .map_err(|_| ())?;
        let values: Vec<_> = args.iter().collect();
        match key.as_str() {
            "assert_eq" if values.len() >= 2 => {
                self.assertion = true;
                let message = if values.len() > 2 {
                    format!(", {}", self.format(&values[2..])?)
                } else {
                    String::new()
                };
                Ok(format!(
                    "_assert_eq({}, {}{message})",
                    self.expr(values[0])?,
                    self.expr(values[1])?
                ))
            }
            "format" => self.format(&values),
            "println" | "print" | "eprintln" => {
                let text = if values.is_empty() {
                    "''".into()
                } else {
                    self.format(&values)?
                };
                let extra = match key.as_str() {
                    "print" => ", end=''",
                    "eprintln" => {
                        self.imports.insert("import sys".into());
                        ", file=sys.stderr"
                    }
                    _ => "",
                };
                Ok(format!("print({text}{extra})"))
            }
            _ => Err(()),
        }
    }

    fn format(&mut self, values: &[&Expr]) -> Result<String> {
        let Some(Expr::Lit(l)) = values.first() else {
            return Err(());
        };
        let Lit::Str(s) = &l.lit else { return Err(()) };
        let mut fmt = s.value();
        // Keep captures as named arguments. Never treat format text as code.
        let mut args = values[1..]
            .iter()
            .map(|e| self.expr(e))
            .collect::<Result<Vec<_>>>()?;
        let mut seen = BTreeSet::new();
        let mut precision = BTreeSet::new();
        let mut rest = fmt.as_str();
        while let Some((_, tail)) = rest.split_once('{') {
            if let Some(next) = tail.strip_prefix('{') {
                rest = next;
                continue;
            }
            let (field, next) = tail.split_once('}').ok_or(())?;
            let id = field.split(':').next().unwrap();
            if let Some((_, digits)) = field.split_once(":.")
                && digits.parse::<usize>().is_ok()
            {
                precision.insert(field.to_owned());
            }
            if !id.is_empty() && !id.bytes().all(|b| b.is_ascii_digit()) && seen.insert(id) {
                let binding = syn::parse_str::<syn::Ident>(id).map_err(|_| ())?;
                args.push(format!("{id}={}", name(&binding)));
            }
            rest = next;
        }
        for field in precision {
            fmt = fmt.replace(&format!("{{{field}}}"), &format!("{{{field}f}}"));
        }
        if !fmt.contains(['{', '}']) {
            return Ok(quoted(&fmt));
        }
        Ok(format!("{}.format({})", quoted(&fmt), args.join(", ")))
    }
}

fn quoted(value: &str) -> String {
    let mut out = String::from("\"");
    for ch in value.chars() {
        match ch {
            '"' | '\\' => {
                out.push('\\');
                out.push(ch);
            }
            '\n' => out.push_str("\\n"),
            '\t' => out.push_str("\\t"),
            '\r' => out.push_str("\\r"),
            c if c.is_control() => out.push_str(&format!("\\u{:04x}", c as u32)),
            _ => out.push(ch),
        }
    }
    out.push('"');
    out
}

fn real(e: &Expr) -> bool {
    matches!(e,Expr::Lit(l) if matches!(l.lit,Lit::Float(_)))
        || matches!(e,Expr::Cast(c) if matches!(type_name(&c.ty).as_deref(),Ok("f32"|"f64")))
}

fn single(block: &Block) -> Result<&Expr> {
    if let [Stmt::Expr(e, None)] = block.stmts.as_slice() {
        Ok(e)
    } else {
        Err(())
    }
}

fn arguments(c: &syn::ExprClosure) -> Result<String> {
    Ok(c.inputs
        .iter()
        .map(pattern)
        .collect::<Result<Vec<_>>>()?
        .join(", "))
}

fn unsigned_width(ty: &str) -> Option<u32> {
    match ty {
        "u8" => Some(8),
        "u16" => Some(16),
        "u32" => Some(32),
        "u64" => Some(64),
        "u128" => Some(128),
        _ => None,
    }
}

fn assignment(op: &BinOp) -> bool {
    matches!(
        op,
        BinOp::AddAssign(_)
            | BinOp::SubAssign(_)
            | BinOp::MulAssign(_)
            | BinOp::DivAssign(_)
            | BinOp::RemAssign(_)
            | BinOp::BitXorAssign(_)
            | BinOp::BitAndAssign(_)
            | BinOp::BitOrAssign(_)
            | BinOp::ShlAssign(_)
            | BinOp::ShrAssign(_)
    )
}

#[derive(Default)]
struct Writes {
    names: BTreeSet<String>,
}
impl<'ast> Visit<'ast> for Writes {
    fn visit_expr_assign(&mut self, node: &'ast syn::ExprAssign) {
        if let Expr::Path(p) = node.left.as_ref() {
            self.names.insert(path(&p.path));
        }
        syn::visit::visit_expr_assign(self, node);
    }
    fn visit_expr_binary(&mut self, node: &'ast syn::ExprBinary) {
        if assignment(&node.op)
            && let Expr::Path(p) = node.left.as_ref()
        {
            self.names.insert(path(&p.path));
        }
        syn::visit::visit_expr_binary(self, node);
    }
}

fn shallow(tokens: TokenStream, depth: usize) -> bool {
    // Bound both grouping and long operator/method chains before syn
    // builds its recursive expression tree.
    let mut operators = 0;
    depth < 32
        && tokens.into_iter().all(|t| match t {
            TokenTree::Group(g) => {
                // A new top-level item starts a separate expression tree.
                if depth == 0 && g.delimiter() == proc_macro2::Delimiter::Brace {
                    operators = 0;
                }
                shallow(g.stream(), depth + 1)
            }
            TokenTree::Punct(p) => {
                if matches!(p.as_char(), ',' | ';') {
                    operators = 0;
                } else {
                    operators += 1;
                }
                operators < 48
            }
            _ => true,
        })
}

pub struct Translation {
    pub text: String,
    pub rejected: Vec<(usize, usize)>,
}

pub fn translate(source: &str) -> Option<String> {
    let result = read_module(source)?;
    result.rejected.is_empty().then_some(result.text)
}

pub fn read_module(source: &str) -> Option<Translation> {
    let tokens = source.parse::<TokenStream>().ok()?;
    if !shallow(tokens.clone(), 0) {
        return None;
    }
    let file = syn::parse2::<syn::File>(tokens).ok()?;
    let comments = source
        .lines()
        .enumerate()
        .filter_map(|(i, line)| {
            line.trim()
                .strip_prefix("//")
                .map(|text| (i + 1, format!("#{text}")))
        })
        .collect();
    let mut w = Writer {
        comments,
        ..Writer::default()
    };
    w.comments.reverse();
    w.module(&file.items).ok()?;
    while let Some((_, line)) = w.comments.pop() {
        w.line(line);
    }
    let mut output = w.imports.into_iter().collect::<Vec<_>>();
    if w.assertion {
        output.push("def _assert_eq(left, right, message=None):\n    if left != right:\n        raise AssertionError(message or (left, right))".to_owned());
    }
    output.extend(w.lines);
    if output.is_empty() {
        return None;
    }
    if !w.rejected.is_empty() {
        let lines: Vec<_> = source.lines().collect();
        for &(start, end) in &w.rejected {
            let original = lines.get(start.checked_sub(1)?..end)?;
            output.push(format!(
                "# untranslated (line {start}): unsupported Rust declaration"
            ));
            output.extend(original.iter().map(|line| format!("# {line}")));
        }
    }
    Some(Translation {
        text: output.join("\n") + "\n",
        rejected: w.rejected,
    })
}
