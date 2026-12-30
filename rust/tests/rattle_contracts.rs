//! Native Rattle obligations and ordinary executable bodies travel together.
use universal_translator::{Options, Translator};

const SOURCE: &str = include_str!("../../examples/rattle/identity/src/lib.rt");

#[test]
fn contract_round_trip() {
    let t = Translator::new();
    let meta = t.to_meta(SOURCE, "rattle").unwrap();
    assert_eq!(
        meta.node("rattle").unwrap().nodes("routines")[0].nodes("conditions")[0].str("term"),
        Some("result ≡ x")
    );
    let expected = SOURCE.replace("    x\n", "    return x;\n");
    let options = Options::default();
    assert_eq!(
        t.from_meta_with(&meta, "rattle", Some("rattle"), options)
            .unwrap(),
        expected
    );
    assert_eq!(
        t.translate_with(SOURCE, "rattle", "rattle", options)
            .unwrap(),
        expected
    );
    assert_eq!(
        t.translate_fragment(SOURCE, "rattle", "rattle", options)
            .unwrap(),
        expected
    );
    assert_eq!(
        t.translate_partial(SOURCE, "rattle", "rattle", options, false)
            .unwrap()
            .text,
        expected
    );
}

#[test]
fn nested_terms_and_ghost_imports() {
    let clauses = r#"requires { x ≡ x }
    ghost y: { f { "}" } }
    ensures"#;
    let text = "ghost { from A use B };\n".to_owned()
        + &SOURCE.replace("ensures", clauses)
        + "\nfn main() {\n}\n";
    let out = Translator::new()
        .translate_with(&text, "rattle", "rattle", Options::default())
        .unwrap();
    assert!(out.starts_with("ghost { from A use B };\n#[total]"));
    assert!(out.contains(clauses));
    assert!(out.contains("fn main()"));
}

#[test]
fn refuses_lost_or_malformed_obligations() {
    let t = Translator::new();
    for target in ["rust", "javascript", "python"] {
        assert!(
            t.translate_with(SOURCE, "rattle", target, Options::default())
                .unwrap_err()
                .to_string()
                .contains("cannot preserve AnTT")
        );
        assert!(
            t.translate_partial(SOURCE, "rattle", target, Options::default(), false)
                .is_err()
        );
    }
    for bad in ["{", "{}", "( x )"] {
        assert!(
            t.to_meta(&SOURCE.replace("{ result ≡ x }", bad), "rattle")
                .is_err()
        );
    }
}

#[test]
fn prove_goals_stay_in_their_executable_blocks() {
    let code = include_str!("../../examples/rattle/claims/src/lib.rt");
    let t = Translator::new();
    let meta = t.to_meta(code, "rattle").unwrap();
    let routine = meta.node("rattle").unwrap().nodes("routines")[0];
    let proofs = routine.nodes("proofs");
    assert_eq!(proofs[0].str("after"), Some("{;"));
    assert_eq!(proofs[1].str("after"), Some("{"));
    let output = t
        .translate_with(code, "rattle", "rattle", Options::default())
        .unwrap();
    let words = output.split_whitespace().collect::<Vec<_>>().join(" ");
    assert!(
        words.contains(
            "let y: i64 = x; prove! { y ≡ args.x }; if y > 0 { prove! { 0 < y }; return y;"
        )
    );
    assert_eq!(
        t.to_meta(&output, "rattle").unwrap().node("rattle"),
        meta.node("rattle")
    );
    assert!(
        t.translate_with(code, "rattle", "rust", Options::default())
            .is_err()
    );
}

#[test]
fn handles_adjacent_goals_and_rejects_malformed_prove_statements() {
    let t = Translator::new();
    let source = "fn value(x: i64) -> i64 { prove! { f { x } }; prove! { x ≡ x }; x }";
    let out = t
        .translate_with(source, "rattle", "rattle", Options::default())
        .unwrap();
    assert!(
        out.split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .contains("prove! { f { x } }; prove! { x ≡ x }; return x;")
    );
    for bad in ["prove! {};", "prove! { x }", "let y = prove! { x };"] {
        assert!(
            t.to_meta(&source.replace("prove! { f { x } };", bad), "rattle")
                .is_err()
        );
    }
}

#[test]
fn struct_invariants_are_distinct_from_runtime_fields() {
    let code = include_str!("../../examples/rattle/even/src/lib.rt");
    let t = Translator::new();
    let meta = t.to_meta(code, "rattle").unwrap();
    let structure = meta.node("rattle").unwrap().nodes("structures")[0];
    assert_eq!(structure.str("name"), Some("Even"));
    let fields = structure.nodes("fields");
    assert_eq!(fields[0].str("spelling"), Some("u8"));
    assert_eq!(fields[1].kind, "RattleGhostField");
    assert_eq!(fields[1].str("term"), Some("n % 2 ≡ 0"));
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    assert!(
        t.translate_with(code, "rattle", "rust", Options::default())
            .is_err()
    );
    let mixed = format!(
        "#[derive(Drop)] pub struct Data {{ pub x: u8, ghost valid: {{ f {{ x }} }} }}\n{SOURCE}"
    );
    let out = t
        .translate_with(&mixed, "rattle", "rattle", Options::default())
        .unwrap();
    assert!(out.contains("pub x: u8,\n    ghost valid: { f { x } },"));
    assert_eq!(
        t.to_meta(&out, "rattle").unwrap().node("rattle"),
        t.to_meta(&mixed, "rattle").unwrap().node("rattle")
    );
    for bad in [
        "x: u8 x: u8",
        "ghost x: {}",
        "x: u8, ghost x: { x }",
        "ghost x: u8",
        "x:",
    ] {
        assert!(
            t.to_meta(
                &format!("struct Data {{ {bad}, ghost proof: {{ x }} }}"),
                "rattle"
            )
            .is_err()
        );
    }
}

#[test]
fn generic_invariants_keep_type_arguments_and_lengths() {
    let t = Translator::new();
    let code = include_str!("../../examples/rattle/block/src/lib.rt");
    let pair = code
        .replace("Block<T>", "Block<T, U>")
        .replace("[T;", "[std::slot::Slot<Pair<T, U>>;");
    for input in [code, pair.as_str()] {
        let tree = t.to_meta(input, "rattle").unwrap();
        let block = tree.node("rattle").unwrap().nodes("structures")[0];
        assert_eq!(block.nodes("parameters")[0].str("name"), Some("T"));
        let field = block.nodes("fields")[0].node("fieldType").unwrap();
        assert!(field.is("RattleArrayType"));
        assert_eq!(field.str("size"), Some("128"));
        let element = field.node("element").unwrap();
        if input == code {
            assert_eq!(element.str("name"), Some("T"));
        } else {
            assert_eq!(element.str("name"), Some("std::slot::Slot"));
            assert_eq!(
                element.nodes("arguments")[0].nodes("arguments")[1].str("name"),
                Some("U")
            );
        }
        assert_eq!(
            t.from_meta(&tree, "rattle", None, universal_translator::Mode::default())
                .unwrap(),
            input
        );
    }
    for invalid in [
        "[T; ]",
        "[T; 12 8]",
        "[T; 8",
        "Slot<>",
        "Pair<T U>",
        "Slot<T",
    ] {
        assert!(
            t.to_meta(&code.replace("[T; 128]", invalid), "rattle")
                .is_err()
        );
    }
    assert!(
        t.to_meta(&code.replace("Block<T>", "Block<T, T>"), "rattle")
            .is_err()
    );
}

#[test]
fn verified_runtime_cfg_attributes_are_not_proof_metadata() {
    let t = Translator::new();
    let input = "console.log(Math.floor(Math.random() * 20));";
    let output = t
        .translate_with(input, "javascript", "rattle", Options::default())
        .unwrap();
    assert!(output.contains("#[cfg(ut_replay_random)]"));
    let tree = t.to_meta(&output, "rattle").unwrap();
    assert!(tree.node("rattle").is_none());
    assert!(
        t.from_meta(
            &tree,
            "javascript",
            None,
            universal_translator::Mode::default()
        )
        .unwrap()
        .contains("Math.random()")
    );
    let changed = output.replace("word >> 30", "word >> 29");
    assert_ne!(changed, output);
    let edited = t.to_meta(&changed, "rattle").unwrap();
    assert!(edited.node("rattle").is_some());
    assert!(
        t.from_meta(
            &edited,
            "rattle",
            Some("rattle"),
            universal_translator::Mode::default()
        )
        .unwrap()
        .contains("word >> 29")
    );
    assert!(
        t.from_meta(
            &edited,
            "javascript",
            None,
            universal_translator::Mode::default()
        )
        .is_err()
    );
}

#[test]
fn associated_ghost_and_constructor_contracts() {
    let t = Translator::new();
    let code = include_str!("../../examples/rattle/model/src/lib.rt");
    let tree = t.to_meta(code, "rattle").unwrap();
    let items = tree.node("rattle").unwrap().nodes("structures");
    assert_eq!(items[0].nodes("members")[0].str("term"), Some("Self → ℕ"));
    assert_eq!(items[1].nodes("fields")[1].str("name"), Some("bounded"));
    assert_eq!(
        items[2].node("traitType").unwrap().str("name"),
        Some("Score")
    );
    assert_eq!(
        items[2].nodes("members")[0].str("term"),
        Some("λ counter. counter.count")
    );
    let start = items[3].nodes("members")[0];
    assert_eq!(start.str("attributes"), Some("#[total] pub"));
    assert_eq!(
        start.nodes("conditions")[0].str("term"),
        Some("result.count ≡ 1")
    );
    assert_eq!(
        start.node("body").unwrap().nodes("fields")[0].str("value"),
        Some("1")
    );
    assert_eq!(
        t.from_meta(&tree, "rattle", None, universal_translator::Mode::default())
            .unwrap(),
        code
    );
    assert!(
        t.from_meta(&tree, "rust", None, universal_translator::Mode::default())
            .is_err()
    );
    for invalid in [
        code.replace("ghost value:", "ghost value ="),
        code.replace("ghost value =", "ghost value: ="),
        code.replace("ℕ };", "ℕ }"),
        code.replace("ℕ };", "ℕ }; ghost value: { ℕ };"),
        code.replace("count: 1", "count: 1, count: 2"),
        code.replace("count: 1", "count: 1 +"),
        code.replace("Counter { count: 1 }", "self.count"),
    ] {
        assert!(t.to_meta(&invalid, "rattle").is_err(), "{invalid}");
    }
}

#[test]
fn trait_signatures_and_generic_impl_projections() {
    let t = Translator::new();
    let code = "trait Score {
    ghost value: { Self → ℕ };
    fn score(&self) -> u8
        ensures { result ≡ value self.now };
}
impl<T> Score for Card<T> {
    ghost value = { λ card. card.rank };
    fn score(&self) -> u8 {
        self.rank
    }
}
";
    let tree = t.to_meta(code, "rattle").unwrap();
    let items = tree.node("rattle").unwrap().nodes("structures");
    assert!(items[0].nodes("members")[1].node("body").is_none());
    assert_eq!(items[1].nodes("parameters")[0].str("name"), Some("T"));
    assert_eq!(
        items[1].nodes("members")[1]
            .node("body")
            .unwrap()
            .str("name"),
        Some("rank")
    );
    assert_eq!(
        t.from_meta(&tree, "rattle", None, universal_translator::Mode::default())
            .unwrap(),
        code
    );
}

#[test]
fn typed_ghost_is_not_a_runtime_argument() {
    let t = Translator::new();
    let code = include_str!("../../examples/rattle/limit/src/lib.rt");
    let tree = t.to_meta(code, "rattle").unwrap();
    let routine = tree.node("rattle").unwrap().nodes("routines")[0];
    assert_eq!(routine.texts("integerTypes"), ["u8", "u8"]);
    assert_eq!(routine.nodes("conditions")[0].str("binder"), Some("limit"));
    assert_eq!(
        t.from_meta(&tree, "rattle", None, universal_translator::Mode::default())
            .unwrap(),
        code.replace("    x\n", "    return x;\n")
    );
    for invalid in ["ghost limit", "ghost", "ghost* limit:", "always* limit"] {
        assert!(
            t.to_meta(&code.replace("ghost limit:", invalid), "rattle")
                .is_err()
        );
    }
}

#[test]
fn starred_memory_and_quoted_clauses() {
    let t = Translator::new();
    let clauses = "requires* before { region x }\n    ensures* { region result }\n    for \"entry\" { x ≡ x }";
    let code = SOURCE.replace("ensures { result ≡ x }", clauses);
    let tree = t.to_meta(&code, "rattle").unwrap();
    let items = tree.node("rattle").unwrap().nodes("routines")[0].nodes("conditions");
    assert_eq!(items[0].flag("starred"), Some(true));
    assert_eq!(items[1].flag("starred"), Some(true));
    assert_eq!(items[2].flag("starred"), Some(false));
    assert_eq!(items[2].str("binder"), Some("\"entry\""));
    assert_eq!(
        t.from_meta(&tree, "rattle", None, universal_translator::Mode::default())
            .unwrap(),
        code.replace("    x\n", "    return x;\n")
    );
}

#[test]
fn executable_imports_and_reexports() {
    let t = Translator::new();
    let model =
        include_str!("../../examples/rattle/model/src/lib.rt").replace("impl Score", "impl Points");
    let input = format!("use crate::Score as Points;\n{model}");
    let meta = t.to_meta(&input, "rattle").unwrap();
    assert_eq!(meta.texts("imports"), ["use crate::Score as Points"]);
    assert_eq!(
        t.from_meta_with(&meta, "rattle", Some("rattle"), Options::default())
            .unwrap(),
        input
    );
    let paths =
        "use std::marker::Model;\npub use crate::{\n  Score as Points, sub::{self, *},\n};\n";
    let actual = t
        .translate_with(
            &format!("{paths}{SOURCE}"),
            "rattle",
            "rattle",
            Options::default(),
        )
        .unwrap();
    assert_eq!(
        actual,
        format!(
            "use std::marker::Model;\npub use crate::{{Score as Points, sub::{{self, *}}}};\n{}",
            SOURCE.replace("    x\n", "    return x;\n")
        )
    );
    for bad in [
        "use crate::;",
        "use crate::{x y};",
        "pub use crate::A as ;",
        "use A",
    ] {
        assert!(t.to_meta(&format!("{bad}\n{SOURCE}"), "rattle").is_err());
    }
}

#[test]
fn borrowed_slice_and_counter_width() {
    let t = Translator::new();
    let readings = include_str!("../../examples/rattle/readings/src/lib.rt");
    for width in ["", ": usize"] {
        let input = readings.replace("let mut count", &format!("let mut count{width}"));
        let meta = t.to_meta(&input, "rattle").unwrap();
        assert_eq!(
            meta.node("rattle").unwrap().nodes("routines")[0].nodes("locals")[0].str("width"),
            Some(if width.is_empty() { "infer" } else { "usize" })
        );
        assert_eq!(
            t.from_meta_with(&meta, "rattle", Some("rattle"), Options::default())
                .unwrap(),
            input
                .replace("#[total]\n", "#[total] ")
                .replace("    count\n", "    return count;\n")
        );
    }
}

#[test]
fn mutable_receiver_and_indexed_call() {
    let t = Translator::new();
    let code = include_str!("../../examples/rattle/stack/src/lib.rt");
    let tree = t.to_meta(code, "rattle").unwrap();
    let pop = tree.node("rattle").unwrap().nodes("structures")[2].nodes("members")[0];
    assert_eq!(pop.str("receiver"), Some("&mut self"));
    let update = pop.nodes("updates")[0];
    assert_eq!(update.str("operator"), Some("-="));
    assert_eq!(update.node("value").unwrap().str("value"), Some("1"));
    let call = pop.node("body").unwrap();
    assert_eq!(call.str("name"), Some("take"));
    let object = call.node("object").unwrap();
    assert_eq!(object.node("array").unwrap().str("name"), Some("slots"));
    assert_eq!(object.node("index").unwrap().str("name"), Some("len"));
    let swap = code
        .replace("pop(&mut self)", "swap(&mut self, next: usize, item: T)")
        .replace("self.len -= 1;", "self.len = next;\n        self.len += 1;")
        .replace("take()", "replace(item, self.len)");
    let counter = include_str!("../../examples/rattle/counter/src/lib.rt");
    for input in [
        code,
        &swap,
        counter,
        &counter.replace("{ count }", "{ count: count }"),
    ] {
        let tree = t.to_meta(input, "rattle").unwrap();
        assert_eq!(
            t.from_meta_with(&tree, "rattle", Some("rattle"), Options::default())
                .unwrap(),
            input
        );
    }
    for bad in [
        code.replace("&mut self", "&self"),
        code.replace("1;", "1"),
        code.replace("[self.len]", "[self.len"),
        code.replace("take()", "take(other)"),
        code.replace("take()", "take(1 2)"),
        code.replace("take()", &format!("take(){}", ".next()".repeat(65))),
        swap.replace("item: T", "next: T"),
        counter.replace("count: u8)", "size: u8)"),
    ] {
        assert!(t.to_meta(&bad, "rattle").is_err());
    }
}

#[test]
fn unit_consuming_and_indexed_methods() {
    let t = Translator::new();
    let counter = include_str!("../../examples/rattle/counter/src/lib.rt");
    let stack = include_str!("../../examples/rattle/stack/src/lib.rt").replace(
        "self.len -= 1;",
        "self.slots[self.len].check();\n        self.slots[self.len] = self.slots[0];\n        self.len -= 1;",
    );
    let signature =
        "pub trait Reset {\n    fn reset(&mut self)\n        ensures { self.new.count ≡ 0 };\n}\n";
    for input in [counter, &stack, signature] {
        let tree = t.to_meta(input, "rattle").unwrap();
        assert_eq!(
            t.from_meta_with(&tree, "rattle", Some("rattle"), Options::default())
                .unwrap(),
            input
        );
    }
    let tree = t.to_meta(counter, "rattle").unwrap();
    let methods = tree.node("rattle").unwrap().nodes("structures")[1].nodes("members");
    assert!(methods[2].node("result").is_none());
    assert!(methods[2].node("body").unwrap().is("RattleUnit"));
    assert_eq!(methods[3].str("receiver"), Some("self"));
    assert_eq!(methods[3].node("body").unwrap().str("name"), Some("self"));
    let tree = t.to_meta(&stack, "rattle").unwrap();
    let updates =
        tree.node("rattle").unwrap().nodes("structures")[2].nodes("members")[0].nodes("updates");
    assert!(updates[0].is("Evaluate"));
    assert_eq!(
        updates[0].node("expression").unwrap().str("name"),
        Some("check")
    );
    let target = updates[1].node("target").unwrap();
    assert!(target.is("Index"));
    assert_eq!(target.node("array").unwrap().str("name"), Some("slots"));
    assert_eq!(target.node("index").unwrap().str("name"), Some("len"));
    assert_eq!(
        updates[1]
            .node("value")
            .unwrap()
            .node("index")
            .unwrap()
            .str("value"),
        Some("0")
    );
    assert_eq!(updates[2].node("target").unwrap().str("name"), Some("len"));
    for bad in [
        stack.replace("&mut self", "&self"),
        stack.replace("self.slots[self.len] =", "self.get().item ="),
        stack.replace("self.slots[self.len].take()", ""),
        counter.replace("reset(&mut self)", "reset(&mut self) -> u8"),
        counter.replace("self.count = 0;", "self.count"),
    ] {
        assert!(t.to_meta(&bad, "rattle").is_err());
    }
}

#[test]
fn shared_mutable_and_pinned_borrows() {
    let t = Translator::new();
    let counter = include_str!("../../examples/rattle/counter/src/lib.rt");
    let pinned = counter
        .replace("&mut", "&pin mut")
        .replace("&self", "&pin const self")
        .replace("&u8", "&pin const u8");
    let slices = counter
        .replace("get(&self) -> &u8", "get(&self, data: &[u8]) -> &u8")
        .replace("&self.count", "&data[0]");
    for (input, shared, mutable) in [
        (counter, "&", "&mut"),
        (pinned.as_str(), "&pin const", "&pin mut"),
        (slices.as_str(), "&", "&mut"),
    ] {
        let tree = t.to_meta(input, "rattle").unwrap();
        let methods = tree.node("rattle").unwrap().nodes("structures")[1].nodes("members");
        let result = methods[4].node("result").unwrap();
        assert!(result.is("RattleReferenceType"));
        assert_eq!(result.node("element").unwrap().str("name"), Some("u8"));
        let body = methods[4].node("body").unwrap();
        assert!(body.is("RattleBorrow"));
        assert_eq!(body.str("mode"), Some(shared));
        assert_eq!(
            methods[5].node("result").unwrap().str("mode"),
            Some(mutable)
        );
        if input == slices {
            assert!(
                methods[4].nodes("parameters")[0]
                    .node("fieldType")
                    .unwrap()
                    .node("element")
                    .unwrap()
                    .is("RattleSliceType")
            );
            assert_eq!(
                body.node("target")
                    .unwrap()
                    .node("array")
                    .unwrap()
                    .str("name"),
                Some("data")
            );
        }
        assert_eq!(
            t.from_meta_with(&tree, "rattle", Some("rattle"), Options::default())
                .unwrap(),
            input
        );
    }
    for bad in [
        pinned.replace("&pin mut self", "&pin self"),
        slices.replace("&[u8]", "&[u8"),
        counter.replace("&self.count", "&unknown.count"),
        counter.replace("&mut self.count", &format!("{}self.count", "&".repeat(65))),
    ] {
        assert!(t.to_meta(&bad, "rattle").is_err());
    }
}

#[test]
fn plain_declarations_without_proof_clauses() {
    let t = Translator::new();
    let code = include_str!("../../examples/rattle/score/src/lib.rt");
    let tree = t.to_meta(code, "rattle").unwrap();
    let items = tree.node("rattle").unwrap().nodes("structures");
    assert_eq!(items[0].nodes("members")[0].str("name"), Some("score"));
    assert_eq!(items[1].nodes("fields")[0].str("name"), Some("rank"));
    assert_eq!(
        items[2].nodes("members")[0]
            .node("body")
            .unwrap()
            .str("name"),
        Some("rank")
    );
    assert_eq!(
        t.from_meta(&tree, "rattle", None, universal_translator::Mode::default())
            .unwrap(),
        code
    );
}

#[test]
fn crate_defaults_precede_imports_and_item_overrides() {
    let t = Translator::new();
    let prefix = "#![dialect(Rust)]\n#![total(derives)]\n";
    let item =
        "use std::marker::Model;\n#[partial] fn identity(x: i64) -> i64 {\n    return x;\n}\n";
    let code = format!("{prefix}{item}");
    let tree = t.to_meta(&code, "rattle").unwrap();
    let attributes = tree.node("rattle").unwrap().nodes("crateAttributes");
    assert_eq!(attributes[0].str("name"), Some("dialect"));
    assert_eq!(attributes[1].texts("arguments"), ["derives"]);
    assert_eq!(
        t.translate_with(&code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    let bare = "#![total]\nfn main() {\n}\n";
    assert_eq!(
        t.translate_with(bare, "rattle", "rattle", Options::default())
            .unwrap(),
        bare
    );
    assert!(
        t.translate_with(bare, "rattle", "rust", Options::default())
            .is_err()
    );
    for invalid in [
        "#![total(,)]",
        "#![targets(\\\"x\\\")",
        "#![dialect(Rust))]",
        "use std::marker::Model;\n#![total]",
    ] {
        assert!(
            t.to_meta(&format!("{invalid}\nfn main() {{}}"), "rattle")
                .is_err()
        );
    }
}

#[test]
fn modules_reexports_and_explicit_main_survive_translation() {
    let t = Translator::new();
    for code in [
        include_str!("../../examples/rattle/metrics/src/lib.rt"),
        include_str!("../../examples/rattle/metrics/src/sample.rt"),
        "pub mod sample;\n",
        "//! Library\npub mod sample;\n",
        "// License\n//! Entry point\nmod sample;\nfn main() {\n}\n",
        "mod sample;\npub use sample::Sample;\n",
        "mod sample;\nfn main() {\n}\n",
    ] {
        assert_eq!(
            t.translate_with(code, "rattle", "rattle", Options::default())
                .unwrap(),
            code
        );
    }
    for broken in ["pub mod ;", "mod sample", "mod sample::Child;"] {
        assert!(t.to_meta(broken, "rattle").is_err());
    }
}

#[test]
fn private_modules_and_entry_points() {
    let t = Translator::new();
    let helper = "fn local(x: i64) -> i64 {\n    return x;\n}\n";
    for code in [
        helper,
        "use sample::Sample;\n",
        &format!("{helper}\nfn main() {{\n}}\n"),
    ] {
        let tree = t.to_meta(code, "rattle").unwrap();
        assert_eq!(
            t.from_meta(&tree, "rattle", None, universal_translator::Mode::default())
                .unwrap(),
            code
        );
        assert_eq!(
            t.translate_with(code, "rattle", "rattle", Options::default())
                .unwrap(),
            code
        );
    }
    assert!(
        t.translate_with(helper, "rattle", "rust", Options::default())
            .unwrap()
            .contains("fn local(")
    );
}

#[test]
fn method_generics_and_trait_bounds() {
    let t = Translator::new();
    let code = include_str!("../../examples/rattle/relay/src/lib.rt");
    let tree = t.to_meta(code, "rattle").unwrap();
    let items = tree.node("rattle").unwrap().nodes("structures");
    for item in [items[0], items[2], items[3]] {
        let method = item.nodes("members")[0];
        assert_eq!(method.nodes("typeParameters")[0].str("name"), Some("T"));
        assert_eq!(method.nodes("parameters")[0].str("name"), Some("value"));
        assert_eq!(method.node("result").unwrap().str("name"), Some("T"));
    }
    let bound = items[3].nodes("members")[0].nodes("typeParameters")[0].nodes("bounds")[0];
    assert_eq!(bound.node("traitType").unwrap().str("name"), Some("Keep"));
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );

    let code = "pub struct Slot<T: a::View<u8> + ?Sized> {
    value: T,
}
impl<T: a::View<u8> + ?Sized> Slot<T> {
    pub fn pass<U: From<T> + Copy>(&self, value: U) -> U {
        value
    }
}
";
    let tree = t.to_meta(code, "rattle").unwrap();
    let items = tree.node("rattle").unwrap().nodes("structures");
    assert_eq!(
        items[0].nodes("parameters")[0].nodes("bounds")[1].str("mode"),
        Some("relaxed")
    );
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    for invalid in [
        "U, U",
        "U:",
        "U: + Copy",
        "U: From<T> +",
        "U: &Copy",
        "U: ?",
    ] {
        assert!(
            t.to_meta(&code.replace("U: From<T> + Copy", invalid), "rattle")
                .is_err()
        );
    }
}

#[test]
fn tuple_structs_and_positional_fields() {
    let t = Translator::new();
    let code = include_str!("../../examples/rattle/pair/src/lib.rt");
    let tree = t.to_meta(code, "rattle").unwrap();
    let items = tree.node("rattle").unwrap().nodes("structures");
    assert_eq!(items[0].str("shape"), Some("unit"));
    assert_eq!(items[1].str("shape"), Some("tuple"));
    let fields = items[1].nodes("fields");
    assert_eq!(fields[0].str("visibility"), Some("pub"));
    assert_eq!(fields[1].str("name"), Some("1"));
    let methods = items[2].nodes("members");
    let constructor = methods[0].node("body").unwrap();
    assert_eq!(constructor.str("name"), Some("Self"));
    assert_eq!(constructor.nodes("arguments")[1].str("name"), Some("right"));
    assert_eq!(methods[1].node("body").unwrap().str("name"), Some("0"));
    for example in [
        code,
        "struct Unit;
struct Empty();
struct Named {
}
pub struct Shelf<T>(pub Box<T>);
impl<T> Shelf<T> {
    pub fn new(value: T) -> Self {
        Self(Box::new(value))
    }
}
",
    ] {
        assert_eq!(
            t.translate_with(example, "rattle", "rattle", Options::default())
                .unwrap(),
            example
        );
    }
    for bad in [
        "struct Broken(u8)",
        "struct Broken(pub);",
        "struct Broken(u8 u8);",
        "struct Broken(u8,,);",
        "impl Pair { fn get(&self) -> u8 { self.00 } }",
        "impl Pair { fn get(&self) -> u8 { self.0() } }",
        "impl Pair { fn get(&self) -> Self { Self(unknown) } }",
    ] {
        assert!(t.to_meta(bad, "rattle").is_err(), "{bad}");
    }
}

#[test]
fn file_and_doc_comments_stay_on_native_declarations() {
    let code = "// License
//! File docs
#![dialect(Rust)]
/* Logical symbols */
ghost { from A use B };
/// Unit marker
pub struct Mark;
/** Type
 * description */
struct Id(u16);
";
    let t = Translator::new();
    let meta = t.to_meta(code, "rattle").unwrap();
    let contracts = meta.node("rattle").unwrap();
    assert_eq!(
        contracts.nodes("crateAttributes")[0].nodes("leadingComments")[1].str("text"),
        Some("! File docs")
    );
    assert_eq!(
        contracts.nodes("ghosts")[0].nodes("leadingComments")[0].flag("block"),
        Some(true)
    );
    for src in [code, "// License\nstruct Tag;\n"] {
        assert_eq!(
            t.translate_with(src, "rattle", "rattle", Options::default())
                .unwrap(),
            src
        );
    }
}

#[test]
fn preserves_u8_main_result_and_explicit_zero() {
    let code = include_str!("../../examples/rattle/status/src/main.rt");
    let t = Translator::new();
    let meta = t.to_meta(code, "rattle").unwrap();
    let main = meta.node("main").unwrap();
    assert_eq!(main.str("returnType"), Some("integer"));
    assert!(main.nodes("statements")[0].is("Return"));
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code.replace("    status()", "    return status();")
    );
    for prefix in ["", "#![dialect(Rust)]\n"] {
        let src = format!("{prefix}fn main() -> u8 {{\n    return 0;\n}}\n");
        assert_eq!(
            t.translate_with(&src, "rattle", "rattle", Options::default())
                .unwrap(),
            src
        );
        assert!(
            t.to_meta(&src.replace("-> u8", "-> i64"), "rattle")
                .is_err()
        );
    }
}

#[test]
fn numeric_casts_bind_between_unary_and_product_and_retain_each_target() {
    let t = Translator::new();
    let src = "#![dialect(Rust)]\nfn main() -> u8 { 2 * -1 as u32 as u8 }";
    let meta = t.to_meta(src, "rattle").unwrap();
    let product = meta.node("main").unwrap().nodes("statements")[0]
        .node("value")
        .unwrap();
    assert_eq!(product.str("operator"), Some("multiply"));
    let cast = product.node("right").unwrap();
    assert_eq!(cast.str("castType"), Some("u8"));
    assert_eq!(cast.node("operand").unwrap().str("castType"), Some("u32"));
    assert_eq!(
        t.translate_with(src, "rattle", "rattle", Options::default())
            .unwrap(),
        "#![dialect(Rust)]\nfn main() -> u8 {\n    return 2 * (((-1) as u32) as u8);\n}\n"
    );
    for target in ["u8", "f64", "f32"] {
        let code = format!(
            "#![dialect(Rust)]\nfn narrow(x: i16) -> {target} {{\n    return ((x + 1) as {target});\n}}\n"
        );
        assert_eq!(
            t.translate_with(&code, "rattle", "rattle", Options::default())
                .unwrap(),
            code
        );
    }
    assert!(
        t.to_meta(&src.replace("as u8", "as Unknown"), "rattle")
            .is_err()
    );
}

#[test]
fn integer_shifts_are_distinct_from_streams_and_preserve_precedence() {
    let t = Translator::new();
    let src = r#"fn main() { println!("{}", 1 << 2 + 3 >> (4 << 1)); }"#;
    let expected = "fn main() {\n    println!(\"{}\", 1 << (2 + 3) >> (4 << 1));\n}\n";
    for language in ["rust", "rattle"] {
        let meta = t.to_meta(src, language).unwrap();
        let shift = meta.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap();
        assert_eq!(shift.str("operator"), Some("bitShiftRight"));
        let left = shift.node("left").unwrap();
        assert_eq!(left.str("operator"), Some("bitShiftLeft"));
        assert_eq!(left.node("right").unwrap().str("operator"), Some("add"));
        assert_eq!(
            shift.node("right").unwrap().str("operator"),
            Some("bitShiftLeft")
        );
        assert_eq!(
            t.translate_with(src, language, language, Options::default())
                .unwrap(),
            expected
        );
        assert!(
            t.translate_with(src, language, "cpp", Options::default())
                .is_err()
        );
    }
}

#[test]
fn slice_arguments_preserve_borrows_and_element_types() {
    let t = Translator::new();
    for (ty, literal, result) in [
        ("&[u8]", "&[1, 2]", "u8"),
        ("&mut [i64]", "&mut [0; 3]", "i64"),
        ("&[i64]", "&[]", "i64"),
        ("&[f64]", "&[1.5]", "f64"),
    ] {
        let src = format!(
            "#![dialect(Rust)]\nfn get(data: {ty}, pos: usize) -> {result} {{ data[pos] }}\nfn main() -> u8 {{ get({literal}, 2) as u8 }}"
        );
        let meta = t.to_meta(&src, "rattle").unwrap();
        let borrow = meta.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap()
            .node("operand")
            .unwrap()
            .nodes("arguments")[0];
        assert!(borrow.is("RustBorrow"));
        assert_eq!(
            borrow.flag("mutable").unwrap_or(false),
            ty.starts_with("&mut")
        );
        let translate = |source: &str| {
            t.translate_with(source, "rattle", "rattle", Options::default())
                .unwrap()
        };
        let output = translate(&src);
        assert!(
            output.contains(&format!("get(data: {ty}, pos: usize)")),
            "{output}"
        );
        assert!(output.contains(&format!("get({literal}, 2)")), "{output}");
        assert_eq!(translate(&output), output);
    }
}

#[test]
fn portable_slice_calls_can_still_target_go() {
    let input = "fn first(items: &[i64]) -> i64 { items[0] } fn main() { first(&[1, 2]); }";
    let go = Translator::new()
        .translate_with(input, "rattle", "go", Options::default())
        .unwrap();
    assert!(go.contains("func first(items []int) int"), "{go}");
    assert!(go.contains("first([]int{1, 2})"), "{go}");
}

#[test]
fn borrowed_slice_ranges_round_trip_with_optional_and_inclusive_bounds() {
    let t = Translator::new();
    for range in [
        "start..",
        "..",
        "..start",
        "..=start",
        "0..=start",
        "0..start",
    ] {
        let source = format!(
            "#![dialect(Rust)]\nfn rest(bytes: &[u8], start: usize) -> &[u8] {{ &bytes[{range}] }}\nfn main() -> u8 {{ rest(&[1, 2], 3).len() as u8 }}"
        );
        let translate = |src: &str| {
            t.translate_with(src, "rattle", "rattle", Options::default())
                .unwrap()
        };
        let output = translate(&source);
        assert!(
            output.contains(&format!("-> &[u8] {{\n    return &bytes[{range}];")),
            "{output}"
        );
        assert!(output.contains("rest(&[1, 2], 3).len() as u8"), "{output}");
        assert_eq!(translate(&output), output);
    }
    assert!(
        t.to_meta("fn rest(x: &[u8]) -> &[u8] { &x[..=] }", "rattle")
            .is_err()
    );
}

#[test]
fn free_function_type_parameters_keep_associated_bindings_and_scope() {
    let t = Translator::new();
    let prefix = "//! Arithmetic\nuse core::ops::Mul;\n";
    let header = "fn square<T: Copy + Mul<Output = T>>(value: T) -> T";
    let src = format!("{prefix}{header} {{ value * value }} fn main() -> u8 {{ square(16) }}");
    let meta = t.to_meta(&src, "rattle").unwrap();
    let ty = meta.node("rattle").unwrap().nodes("routines")[0].nodes("typeParameters")[0];
    let arg = ty.nodes("bounds")[1]
        .node("traitType")
        .unwrap()
        .nodes("arguments")[0];
    assert!(arg.is("RattleTypeBinding"));
    assert_eq!(arg.str("name"), Some("Output"));
    assert_eq!(arg.node("value").unwrap().str("name"), Some("T"));
    let translate = |src: &str| t.translate_with(src, "rattle", "rattle", Options::default());
    let output = translate(&src).unwrap();
    assert!(output.starts_with(&format!("{prefix}{header}")), "{output}");
    assert!(output.contains("return value * value;"), "{output}");
    assert_eq!(translate(&output).unwrap(), output);
    let other = t
        .to_meta(&format!("{src} fn other(x: T) -> T {{ x }}"), "rattle")
        .unwrap();
    // A native source hint permits opaque type names from the source.
    // Without it, T must be declared on the function that uses it.
    assert!(
        t.from_meta_with(&other, "rattle", None, Options::default())
            .unwrap_err()
            .to_string()
            .contains("non-scalar-or-array-program")
    );
    let native = t
        .from_meta_with(&other, "rattle", Some("rattle"), Options::default())
        .unwrap();
    assert!(native.contains("fn other(x: T) -> T"), "{native}");
}

#[test]
fn qualified_slice_calls_keep_both_dereference_and_store() {
    let t = Translator::new();
    let input = "use core::ops::{Index, IndexMut};
fn get(b: &[u8], i: usize) -> u8 { *<[u8]>::index(b, i) }
fn clear(b: &mut [u8], i: usize) { *<[u8]>::index_mut(b, i) = 0; }
fn main() -> u8 { clear(&mut [1, 2], 0); get(&[1, 2], 1) }";
    let translate = |src: &str| {
        t.translate_with(src, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let output = translate(input);
    assert!(output.contains("return *<[u8]>::index(b, i);"), "{output}");
    assert!(output.contains("*<[u8]>::index_mut(b, i) = 0;"), "{output}");
    assert_eq!(translate(&output), output);
}

#[test]
fn qualified_slice_spelling_in_comment_and_string_remains_portable() {
    let t = Translator::new();
    let input = "// <[u8]>::index(b, i)\nfn main() { println!(\"<[u8]>::index_mut(b, i)\"); }";
    assert!(t.to_meta(input, "rattle").unwrap().node("rattle").is_none());
    let go = t
        .translate_with(input, "rattle", "go", Options::default())
        .unwrap();
    assert!(go.contains("// <[u8]>::index(b, i)"));
    assert!(go.contains("fmt.Println(\"<[u8]>::index_mut(b, i)\")"));
}

#[test]
fn discarded_poll_keeps_unit_mutability_and_borrow() {
    let t = Translator::new();
    let input = "#![dialect(Rust)]
fn main() -> u8 {
  let mut future = ready(());
  let mut context = Context::from_waker(Waker::noop());
  let _ = future.poll(&mut context);
  let _ = future.poll(&mut context);
  let _ = future.inspect(&context);
  0
}";
    let translate = |src: &str| {
        t.translate_with(src, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let output = translate(input);
    assert!(
        output.contains("let _ = future.inspect(&context);"),
        "{output}"
    );
    assert!(output.contains("let mut future = ready(());"), "{output}");
    assert!(
        output.contains("let mut context = Context::from_waker(Waker::noop());"),
        "{output}"
    );
    assert_eq!(
        output.matches("let _ = future.poll(&mut context);").count(),
        2,
        "{output}"
    );
    assert_eq!(translate(&output), output);
}

#[test]
fn macro_rules_preserve_token_spacing_and_module_dialect() {
    let t = Translator::new();
    let source = r#"/// A macro with a second, unused arm
macro_rules! next {
  ($value:expr) => { $value + 1 };
  ($a:ident, $($b:expr),*) => { call!("]", $a, $($b),*) }
}
mod ported {
  #![dialect(Rust)]
  writers::discarder!(discard);
  pub fn next(value: u8) -> u8 { next!(value) }
}
fn main() -> u8 { ported::next(255) }"#;
    let translate = |src: &str| t.translate_with(src, "rattle", "rattle", Options::default());
    let output = translate(source).unwrap();
    for part in [
        "/// A macro",
        "($value:expr) => { $value + 1 };",
        r#"call!("]", $a, $($b),*)"#,
        "mod ported {\n#![dialect(Rust)]",
        "writers::discarder!(discard);",
        "next!(value)",
        "ported::next(255)",
    ] {
        assert!(output.contains(part), "{output}");
    }
    assert_eq!(translate(&output).unwrap(), output);
    for bad in [
        "(a] => {}",
        "(a) => { [ }",
        "(a) { 1 }",
        "(a) => { 1 } (b) => { 2 }",
    ] {
        assert!(translate(&format!("macro_rules! next {{ {bad} }}")).is_err());
    }
}

#[test]
fn standalone_macro_items_do_not_gain_a_main_or_escape_to_go() {
    let t = Translator::new();
    let translate =
        |src: &str, target: &str| t.translate_with(src, "rattle", target, Options::default());
    let items = r#"writers::hello!(foo);
items![1, [2, 3]];
thread_local!{ static TABLE: RefCell<Table> = RefCell::default(); }
macros::println!{ "x" };"#;
    assert_eq!(translate(items, "rattle").unwrap().trim(), items);
    for code in [
        items,
        "fn main() { assert!(true); }",
        "fn main() -> u8 { a::test!(3) }",
    ] {
        assert!(
            translate(code, "go")
                .unwrap_err()
                .to_string()
                .contains("cannot preserve")
        );
    }
    for code in ["m![x]", "m!(x)", "m![(x];"] {
        assert!(translate(code, "rattle").is_err());
    }
    let portable = r#"fn main() { /* assert!(false); */ println!("test!(3)"); }"#;
    assert!(
        translate(portable, "go")
            .unwrap()
            .contains(r#"fmt.Println("test!(3)")"#)
    );
}

#[test]
fn associated_types_and_supertrait_bindings() {
    let t = Translator::new();
    let code = include_str!("../../examples/rattle/source/src/lib.rt");
    let tree = t.to_meta(code, "rattle").unwrap();
    let items = tree.node("rattle").unwrap().nodes("structures");
    let item = items[2].nodes("members")[0];
    assert!(item.is("RattleAssociatedType"));
    assert_eq!(
        item.nodes("bounds")[0]
            .node("traitType")
            .unwrap()
            .str("name"),
        Some("Byte")
    );
    assert_eq!(
        item.nodes("leadingComments")[0].str("text"),
        Some("/ The type supplied by read.")
    );
    let binding = items[3].nodes("bounds")[0]
        .node("traitType")
        .unwrap()
        .nodes("arguments")[0];
    assert_eq!(binding.str("name"), Some("Item"));
    assert_eq!(
        items[5].nodes("members")[0]
            .node("value")
            .unwrap()
            .str("name"),
        Some("u8")
    );
    assert_eq!(
        t.from_meta_with(&tree, "rattle", Some("rattle"), Options::default())
            .unwrap(),
        code
    );
    for invalid in [
        "trait Source { type Item = u8; }",
        "trait Source { type Item: ; }",
        "trait Source: A + { type Item; }",
        "trait Source { type Item; type Item; }",
        "impl Source for Stream { type Item; }",
        "impl Source for Stream { type Item = u8 }",
    ] {
        assert!(t.to_meta(invalid, "rattle").is_err(), "{invalid}");
    }
}

#[test]
fn explicit_call_type_arguments() {
    let t = Translator::new();
    let code = |value: &str| {
        format!(
            "pub fn one(items: u8) -> u8\n    ensures {{ result ≡ 1 }}\n{{\n    return {value};\n}}\n"
        )
    };
    for value in [
        "convert::<>(items)",
        "Ok::<u8, u8>(1).unwrap()",
        "a::make::<a::Pair<u8, Vec<u8>>>(items)",
        "items.get::<&[u8], [u8; 3]>(2)",
    ] {
        let text = code(value);
        let tree = t.to_meta(&text, "rattle").unwrap();
        assert_eq!(
            t.from_meta_with(&tree, "rattle", Some("rattle"), Options::default())
                .unwrap(),
            text
        );
    }
    for args in ["<u8>>", "<\"u8\">", "<u8, ,u16>", "<u8"] {
        assert!(
            t.to_meta(&code(&format!("convert::{args}(items)")), "rattle")
                .is_err(),
            "{args}"
        );
    }
}

#[test]
fn module_and_free_function_docs() {
    let t = Translator::new();
    let prefix = "// License\n//! File docs\n/// Identity\n";
    let input = format!("{prefix}{SOURCE}");
    let meta = t.to_meta(&input, "rattle").unwrap();
    let contracts = meta.node("rattle").unwrap();
    assert_eq!(
        contracts.nodes("leadingComments")[1].str("text"),
        Some("! File docs")
    );
    assert_eq!(
        contracts.nodes("routines")[0].nodes("leadingComments")[0].str("text"),
        Some("/ Identity")
    );
    assert_eq!(
        t.from_meta_with(&meta, "rattle", Some("rattle"), Options::default())
            .unwrap(),
        input.replace("    x\n", "    return x;\n")
    );
    let plain = t.to_meta("// License\nfn main() {}\n", "rattle").unwrap();
    assert!(plain.node("rattle").is_none());
    assert!(
        t.from_meta_with(&plain, "rust", Some("rattle"), Options::default())
            .unwrap()
            .contains("// License")
    );
}

#[test]
fn indexes_array_returned_by_call() {
    let input = "#![dialect(Rust)]\nfn table() -> [u8; 2] { [3, 7] }\nfn main() { let changed = &mut table(); changed[0] = 9; println!(\"{}\", table()[1]); }\n";
    let t = Translator::new();
    let output = t
        .translate_with(input, "rattle", "rattle", Options::default())
        .unwrap();
    assert!(output.contains("return [3, 7];"), "{output}");
    assert!(output.contains("let changed = &mut table();"), "{output}");
    assert!(output.contains("table()[1]"), "{output}");
    assert!(output.contains("fn table() -> [u8; 2]"), "{output}");
    assert_eq!(
        t.translate_with(&output, "rattle", "rattle", Options::default())
            .unwrap(),
        output
    );
}

#[test]
fn fixed_array_and_vector() {
    let source = "#![dialect(Rust)]\nfn main() { let a = [1, 2]; let b = vec![3, 4]; println!(\"{} {}\", a[0], b[0]); }";
    let output = Translator::new()
        .translate_with(source, "rattle", "rattle", Options::default())
        .unwrap();
    assert!(output.contains("let a = [1, 2];"), "{output}");
    assert!(output.contains("= vec![3, 4];"), "{output}");
}

#[test]
fn boolean_trait_default_and_override() {
    let input = "trait Flag { fn on(&self) -> bool { false } }\nstruct Yes;\nimpl Flag for Yes { fn on(&self) -> bool { true } }\n";
    let t = Translator::new();
    let output = t
        .translate_with(input, "rattle", "rattle", Options::default())
        .unwrap();
    assert!(output.contains("bool {\n        false\n"), "{output}");
    assert!(output.contains("bool {\n        true\n"), "{output}");
    assert_eq!(
        t.translate_with(&output, "rattle", "rattle", Options::default())
            .unwrap(),
        output
    );
}

#[test]
fn rattle_integer_widths_without_attributes() {
    let t = Translator::new();
    let input = "fn main() -> u8 { let a = &1u32; let b = 0xffff_ffff_ffff_ffffu64; let c = 12_157_665_459_056_928_801u64; 0xffu8 }";
    let translate = |code: &str| {
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let output = translate(input);
    for part in [
        "&1u32",
        "12157665459056928801u64",
        "18446744073709551615u64",
        "return 255u8;",
    ] {
        assert!(output.contains(part), "{output}");
    }
    assert_eq!(translate(&output), output);
}

#[test]
fn rattle_lifetimes_and_tuples() {
    let t = Translator::new();
    let code = "struct Window<'a, 'b: 'a, T: Copy + 'b>(&'a mut (T, &'b T), (T,), ());\nimpl<'a, T: Copy + 'a> Window<'a, 'a, T> {\n}\n";
    let tree = t.to_meta(code, "rattle").unwrap();
    let window = tree.node("rattle").unwrap().nodes("structures")[0];
    assert_eq!(
        window.nodes("parameters")[1].nodes("bounds")[0].kind,
        "RattleLifetime"
    );
    let reference = window.nodes("fields")[0].node("fieldType").unwrap();
    assert_eq!(reference.node("lifetime").unwrap().str("name"), Some("a"));
    assert_eq!(
        reference.node("element").unwrap().nodes("elements")[1]
            .node("lifetime")
            .unwrap()
            .str("name"),
        Some("b")
    );
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    assert!(t.to_meta("struct A<'b, 'b>(&'b (u8,));", "rattle").is_err());
}

#[test]
fn free_function_lifetimes_and_slice_coercions() {
    let t = Translator::new();
    let input="fn nothing<'a, T>() -> &'a [T] { &[] }
fn take<'a>(slice: &mut &'a mut [u8]) -> &'a mut [u8] { std::mem::replace(slice, &mut []) }
fn main() { let mut bytes = [1, 2]; let mut slice: &mut [u8] = &mut bytes; let length = take(&mut slice).len(); let other = nothing::<u8>().len(); }
";
    let output = t
        .translate_with(input, "rattle", "rattle", Options::default())
        .unwrap();
    for text in [
        "&mut &'a mut [u8]",
        ": &mut [u8] = &mut bytes;",
        "nothing::<u8>()",
    ] {
        assert!(output.contains(text), "{output}");
    }
    assert_eq!(
        t.translate_with(&output, "rattle", "rattle", Options::default())
            .unwrap(),
        output
    );
}

#[test]
fn method_paths_and_format_text() {
    let code = r#"impl Example {
    fn next(&self) -> Option<u8> {
        None
    }
    fn limit(&self) -> u8 {
        u8::MAX
    }
    fn show(&self) {
        print!("{} \"ok\"\n", self.0);
    }
}
"#;
    let t = Translator::new();
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    assert!(
        t.to_meta(&code.replace("u8::MAX", "u8::"), "rattle")
            .is_err()
    );
}

#[test]
fn tuple_fields_bind_before_dereference_and_casts_in_standalone_routines() {
    let input = "fn get(shelf: &Shelf) -> u8 { *shelf.0.1 as u8 }\nfn other(shelf: &Shelf) -> u8 { (*shelf).0 }";
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let output = translate(input);
    assert!(output.contains("(*shelf.0.1 as u8)"), "{output}");
    assert!(output.contains("(*shelf).0"), "{output}");
    assert_eq!(translate(&output), output);
    for field in ["00", "0_1", "0u8", "0x10"] {
        assert!(
            t.to_meta(
                &input.replace("shelf.0.1", &format!("shelf.{field}")),
                "rattle"
            )
            .is_err()
        );
    }
}

#[test]
fn dereferenced_receiver_writes_and_fixed_arrays_in_associated_methods() {
    let code = "impl Counter {
    fn increment(&mut self) {
        *self.count += 1;
    }
    fn pair(&self) -> Pair {
        Pair([*self.count, 0])
    }
}
";
    let t = Translator::new();
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    for invalid in [
        code.replace("&mut self", "&self"),
        code.replace("*self.count +=", "*self.get() +="),
    ] {
        assert!(t.to_meta(&invalid, "rattle").is_err());
    }
}

#[test]
fn computed_subscript_receivers() {
    let t = Translator::new();
    for receiver in ["make(x).0", "make::<u8>(x)", "x.read(&y)"] {
        let code = format!(
            "#![dialect(Rust)]\nfn item(x: u8, y: u8) -> u8 {{\n    return {receiver}[0];\n}}\n"
        );
        assert_eq!(
            t.translate_with(&code, "rattle", "rattle", Options::default())
                .unwrap(),
            code
        );
    }
}
