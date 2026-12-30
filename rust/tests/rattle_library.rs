//! Translation regressions from the pinned Rattle libraries.
use universal_translator::{Options, Translator};

#[test]
fn native_real_arithmetic() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub fn test(x: Double, y: Real) -> bool { let rough = x.high * y; rough >= 800.0 }"##,
    );
    assert!(out.contains("rough >= 800.0"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn method_step_comments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl Test {
    fn check(&self, n: usize) -> usize {
        // Keep the first bound.
        let low = self.0;
        // Check the bound.
        if n < low {
            /* Use the minimum. */
            return low;
        }
        // Already in bounds.
        n
    }
}"##,
    );
    assert!(
        out.contains("// Keep the first bound.\n        let low"),
        "{out}"
    );
    assert!(out.contains("// Check the bound.\n        if"), "{out}");
    assert!(
        out.contains("/* Use the minimum. */\n            return low;"),
        "{out}"
    );
    assert!(out.contains("// Already in bounds.\n        n"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn field_documentation() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub struct Slot {
    /// Cursor
    cursor: usize,
    /* Spec */
    ghost model: { Nat },
}
struct Size(/// Width
    pub usize);
enum Shapes {
    Pair(/// Left
        u8, u8),
    Named { /// Key
        key: usize },
}"##,
    );
    assert!(out.contains("/// Cursor\n    cursor:"), "{out}");
    assert!(out.contains("/* Spec */\n    ghost model:"), "{out}");
    assert!(out.contains("/// Width\n    pub usize"), "{out}");
    assert!(out.contains("/// Left\n        u8"), "{out}");
    assert!(out.contains("/// Key\n        key:"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn macro_and_array_comments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"macro_rules! dimension {
    // Select first
    () => { 1 };
    /* Keep selector. */
    ($i:expr) => { $i };
}
const TAB: &[u8; 3] = &[
    1, // two
    2, 3, // three
];"##,
    );
    assert!(out.contains("// Select first\n    ()"), "{out}");
    assert!(out.contains("/* Keep selector. */\n    ($i:expr)"), "{out}");
    assert!(out.contains("1, // two\n"), "{out}");
    assert!(out.contains("3, // three\n"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn native_library_operations() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub fn append(f: &mut Formatter, text: &str, mut pos: usize) {
    let label = text.clone();
    f.push_str(if pos == 0 { label } else { text });
    pos += 1;
    pos = pos + 2;
}"##,
    );
    assert!(out.contains("text.clone()"), "{out}");
    assert!(out.contains("f.push_str(if"), "{out}");
    assert!(out.contains("pos += 1;"), "{out}");
    assert!(out.contains("pos = pos + 2;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn multiline_antt_layout() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub fn test(x: usize) -> usize
    requires fits {
        let a = x in
        a ≡ x
    }
{
    prove! {
        let b = x in
        b ≡ x
    };
    x
}"##,
    );
    assert!(
        out.contains("requires fits {\n        let a = x in\n        a ≡ x\n    }"),
        "{out}"
    );
    assert!(
        out.contains("prove! {\n        let b = x in\n        b ≡ x\n    };"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn native_logic_clause() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub fn test<level l>(x: usize) -> usize
    logic l
    ensures { result ≡ x }
{ x }"##,
    );
    assert!(out.contains("-> usize\n    logic l\n    ensures"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn native_shadowing_pattern() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub fn test() -> usize { let work = || { let (mut lesser, i) = (0, 1); lesser += i; lesser }; let lesser = work(); lesser }"##,
    );
    assert!(out.contains("let lesser = work();"), "{out}");
    assert!(out.contains("(mut lesser, i)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn native_decimal_rounding() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub fn test() -> f32 { let bound = 1152921504606846976.0; if bound > 0.0 { 1.000000059604644775390624f32 } else { -1.000000059604644775390624 } }"##,
    );
    assert!(out.contains("1152921504606846976.0"), "{out}");
    assert!(out.contains("1.000000059604644775390624f32"), "{out}");
    assert!(out.contains("-1.000000059604644775390624"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn method_branch_results_and_statement_terminators() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"pub struct Choice { value: u32 }
impl Choice {
    pub fn pick(a: u32) -> Option<u32> {
        let (x, y) = (a, 3);
        if x > y {
            log(x); // side effect
        }
        if x == 0 { None } else if x == y { Some(y) } else { Some(x) }
    }
}"#,
    );
    assert!(out.contains("log(x);"), "{out}");
    for value in ["None", "Some(y)", "Some(x)"] {
        assert!(
            out.contains(value) && !out.contains(&format!("{value};")),
            "{out}"
        );
    }
    assert_eq!(translate(&out), out);
}

fn stable(code: &str, fragments: &[&str]) {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(code);
    for fragment in fragments {
        assert!(out.contains(fragment), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn mutable_call_storage() {
    stable(
        r#"impl Lanes {
        fn store(&mut self, lane: usize, x: u8) {
            self.0.as_mut_array()[lane] = x;
            *chunk_at_mut(&mut self.tokens, lane) = x;
        }
        fn dealloc(&self, _: *mut u8, _: Layout) {}
    }"#,
        &[
            "self.0.as_mut_array()[lane] = x;",
            "*chunk_at_mut(&mut self.tokens, lane) = x;",
            "dealloc(&self, _: *mut u8, _: Layout)",
        ],
    );
    let t = Translator::new();
    for body in [
        "fn store(&self) { self.0.as_mut_array()[0] = 0; }",
        "fn store(&self) { *chunk_at_mut(&mut self.tokens, 0) = 0; }",
        "fn store(&mut self) { *chunk_at_mut(&self.tokens, 0) = 0; }",
        "fn store(&self) { let own = Arc::make_mut(&mut self.shared); own.header.value = 1; }",
        "fn store(&mut self) { let own = Arc::make_mut(&self.shared); own.header.value = 1; }",
        "fn store(&self) { let item = self.map.entry(1).or_default(); *item = 1; }",
        "fn store(&self) { *self.latest.lock(1) = 1; }",
        "fn store(&self, Path(a): Path, a: u8) {}",
        "fn store(&mut self) { let item = self.map.entry(1).or_default(); item = 1; }",
        "fn store(&self, a: u8, a: u8) {}",
        "fn store(&self, (a, a): (u8, u8)) {}",
        "fn store(&self, (a, b): (u8, u8), b: u8) {}",
        "fn store(&self, (a, _): (u8, u8)) { a = 1; }",
    ] {
        let code = format!("impl Lanes {{ {body} }}");
        assert!(
            t.translate_with(&code, "rattle", "rattle", Options::default())
                .is_err(),
            "{code}"
        );
    }
}

#[test]
fn qualified_records_labelled_iterations_and_unit_guards() {
    stable(
        r#"impl Scene {
        fn add(&mut self, x: u8) {
            let None = self.hit(x) else { return };
            self.draw(x);
        }
        fn walk(&mut self) {
            'places: while self.more() { self.draw(0); }
        }
        fn draw(&mut self, x: u8) {
            self.push(Shape::Ball { x });
        }
    }"#,
        &[
            "let None = self.hit(x) else",
            "'places: while",
            "Shape::Ball { x }",
        ],
    );
}

#[test]
fn break_in_a_labelled_loop_expression() {
    stable(
        "fn run() { 'steps: loop { if done() { break; } } }",
        &["'steps: loop", "break;"],
    );
    assert!(
        Translator::new()
            .translate_with(
                "fn run() { 'steps: { break; } }",
                "rattle",
                "rattle",
                Options::default()
            )
            .is_err()
    );
}

#[test]
fn destructured_inputs() {
    stable(
        r#"fn camera(scene: Scene, point: Point, data: [u8; 2]) {
        let Scene {
            width,
            ..
        } = scene;
        let at = |Point { x, y }: Point| x + y;
        let pair = |[a, b]| a + b;
        draw(width, at(point), pair(data));
    }"#,
        &["Scene { width, .. }", "|Point { x, y }: Point|", "|[a, b]|"],
    );
    stable(
        "fn point([x, y, z]: [i16; 3]) -> Point { Point { x, y, z } }",
        &["fn point([x, y, z]: [i16; 3])", "Point { x, y, z }"],
    );
}

#[test]
fn foreign_definitions_and_declarations() {
    stable(
        r#"extern "C" { fn input() -> u8; }
#[no_mangle]
unsafe extern "C" fn get() -> u8 { input() }
extern fn send(x: u8) { save(x); }"#,
        &[
            "extern \"C\" {",
            "unsafe extern \"C\" fn get()",
            "extern fn send(",
        ],
    );
}

#[test]
fn vector_comments() {
    stable(
        "fn palette() {
        let mut colors = vec![
            red(),
            // Two blues
            blue(),
            /* and cyan */
            cyan(),
        ];
    }",
        &[
            "red(),",
            "// Two blues",
            "blue(),",
            "/* and cyan */",
            "cyan()",
        ],
    );
}

#[test]
fn nested_else_if() {
    stable(
        "impl View {
        fn update(&mut self, x: bool, y: bool) {
            if x { self.start(); if y { self.end(); } } else if y { self.end(); }
        }
    }",
        &["if x", "self.start()", "if y", "self.end()", "else"],
    );
}

#[test]
fn pinned_borrows() {
    stable(
        r##"pub fn tick(mut value: Task) {
    let mut done = false;
    done =
        poll(&pin mut value);
    show(&pin const value, done);
}"##,
        &["poll(&pin mut value)", "show(&pin const value, done)"],
    );
}

#[test]
fn associated_imports() {
    stable(
        r##"impl<const N: u8> Shelf<N> {
    ghost { from Room N use capacity, left };
    ghost { use Room N as current };
    fn spare(used: u8) -> u8
        requires { used ≤ capacity }
        ensures { result ≡ left used }
    { N - used }
}"##,
        &[
            "ghost { from Room N use capacity, left };",
            "ghost { use Room N as current };",
            "requires { used ≤ capacity }",
        ],
    );
}

#[test]
fn variant_obligations() {
    stable(
        r##"pub enum Small<K: Key> {
    Known { value: K, ghost small: { K-Key.key_of value < 10 } },
    Other,
}"##,
        &[
            "Known { value: K, ghost small: { K-Key.key_of value < 10 } }",
            "Other,",
        ],
    );
}

#[test]
fn standalone_pinned_borrow() {
    stable(
        r##"fn tick(mut task: Task) { poll(&pin mut task); }"##,
        &["poll(&pin mut task)"],
    );
}

#[test]
fn level_parameter_bounds() {
    stable(
        r##"pub struct Handler<level l, level m> where l >= m + 1, logic l { pub pointer: fn<m>(u8), }"##,
        &["l >= m + 1", "fn<m>(u8)"],
    );
}

#[test]
fn braced_level_bounds() {
    stable(
        r##"pub fn check<level l, level m>(value: u8) -> u8 where l >= { m + 1 }, logic l { value }"##,
        &["l >= {", "m + 1"],
    );
}

#[test]
fn leveled_callables() {
    stable(
        r##"pub fn apply<level m, F: FnOnce<m>(u8) -> u8>(step: F, x: u8) -> u8 { step(x) }"##,
        &["FnOnce<m>(u8) -> u8"],
    );
}

#[test]
fn generic_associated_bindings() {
    stable(
        r##"struct Reader(Box<dyn for<'a> Lend<Item<'a> = Held<'a>> + Drop>);"##,
        &["Lend<Item<'a> = Held<'a>>"],
    );
}

#[test]
fn computed_level_arguments() {
    stable(
        r##"pub fn at_either<level a, level b>(handler: &Handler<{ max(a, b) }>) { let pointer = handler.pointer; pointer(1); }"##,
        &["max(a, b)"],
    );
}

#[test]
fn level_names_are_local_to_the_declaration() {
    let code = "struct A<level l, level m> where l >= m, logic l {} struct B<level l> where l >= m, logic l {}";
    assert!(
        Translator::new()
            .translate_with(code, "rattle", "rattle", Options::default())
            .is_err()
    );
}

#[test]
fn async_method_blocks() {
    stable(
        r##"impl Byte { fn get(&self) -> impl Future<Output = u8> { async move { *self } } }"##,
        &["async move {", "*self"],
    );
}

#[test]
fn guarded_updates() {
    stable(
        r##"impl Sender { fn send(self, message: Message) { self.0.lock().message = Some(message); } }"##,
        &["self.0.lock().message = Some(message);"],
    );
}

#[test]
fn native_string_order() {
    stable(
        r##"#[inline(never)] fn is_less(left: &str, right: &str) -> bool { left < right }"##,
        &["left < right"],
    );
}

#[test]
fn closure_contracts_in_methods() {
    stable(
        r##"impl Worker { fn work(&self) { thread::join(|| requires { self.ready } ensures { self.done } panics_only_if { ⊥ } { self.run() }, || requires { self.ready } { self.run() }, ); } }"##,
        &["requires { self.ready }", "panics_only_if { ⊥ }"],
    );
}

#[test]
fn async_block_contracts() {
    stable(
        r##"#[partial] fn run_task(half: u8) -> u8 { run(async move
 requires { half + half < 2 ^ 8 }
 ensures { result ≡ half + half }
 { nothing().await; half + half }) }"##,
        &[
            "async move",
            "requires { half + half < 2 ^ 8 }",
            "ensures { result ≡ half + half }",
        ],
    );
}

#[test]
fn borrowing_async_contracts() {
    stable(
        r##"#[partial] fn run_task(half: u8) -> u8 { run(async ensures { result ≡ half } { half }) }"##,
        &["async", "ensures { result ≡ half }"],
    );
}

#[test]
fn rejects_writes_through_arbitrary_methods_on_an_immutable_receiver() {
    for call in ["get()", "lock(message)", "item_mut(1)", "get_mut(1)?"] {
        let code = format!(
            "impl Sender {{ fn send(self, message: Message) {{ self.0.{call}.message = Some(message); }} }}"
        );
        assert!(
            Translator::new()
                .translate_with(&code, "rattle", "rattle", Options::default())
                .is_err()
        );
    }
}

#[test]
fn reads_multiline_match_arms_and_let_else() {
    stable(
        r##"fn select(x: Option<u8>) -> u8 {
    let Some(n) = x
    else { return 0; };
    match n
    {
        1
        | 2
        | 3
        => 4,
        _ => n,
    }
}"##,
        &["let Some(n) = x else", "1 | 2 | 3 => 4"],
    );
}

#[test]
fn keeps_nested_tuple_and_borrowed_record_loop_patterns() {
    stable(
        r##"fn visit(items: Entries, pairs: Pairs) {
    for &Entry { name, value } in items { use_entry(name, value); }
    for (index, (_, part)) in pairs { save(index, part); }
}"##,
        &[
            "for &Entry { name, value } in items",
            "for (index, (_, part)) in pairs",
        ],
    );
}

#[test]
fn retains_integer_widths_after_digit_separators() {
    stable(
        r##"fn sizes(n: usize) -> Vec<usize> {
    let count = 1__2_3__usize;
    vec![0_usize; n + count]
}"##,
        &["123usize", "0usize"],
    );
}

#[test]
fn escapes_zero_separately_from_rust_format_braces() {
    stable(
        r##"pub fn head(prefix: String) -> Vec<u8> {
    (prefix + "\0").into_bytes()
}"##,
        &["\\u{0}"],
    );
}

#[test]
fn binds_destructured_method_parameters() {
    stable(
        r##"impl Mapper {
    fn add(&self, (a, b): (u32, u32)) -> u32 { a + b }
    fn first(&self, [a, _]: [u32; 2]) -> u32 { a }
}"##,
        &["(a, b): (u32, u32)", "[a, _]: [u32; 2]", "a + b"],
    );
}

#[test]
fn retains_record_and_rest_closure_patterns() {
    stable(
        r##"impl Mapper {
    fn visit(&self) {
        self.items().filter(|(first, ..)| first == self.key);
        self.entries().map(|Entry { id, .. }| id);
    }
}"##,
        &["|(first, ..)|", "|Entry { id, .. }|"],
    );
}

#[test]
fn read_import_as_a_rattle_receiver() {
    stable(
        r##"pub fn name_of(import: &Import) -> &str { import.function().name().as_str() }"##,
        &["import.function().name().as_str()"],
    );
}

#[test]
fn keep_borrowed_records_and_record_valued_closures_inside_methods() {
    stable(
        r##"impl Mapper {
  fn spawn(&mut self, x: u32) { stack::run(&mut Searching { value: x }, x); }
  fn start(&self, x: u32) -> Option<Listings> { self.ready().then(|| Listings { value: x }) }
}"##,
        &["&mut Searching", "|| Listings"],
    );
}

#[test]
fn keep_local_statics_and_discard_assignments_inside_methods() {
    stable(
        r##"impl Log {
  fn note(&self, name: &str) -> String { _ = self.changed.set(name.to_string()); has_changed(name) }
  fn missing(&self) -> &Term { static MISSING: Term = Term::Missing; &MISSING }
}"##,
        &["_ = self.changed.set", "static MISSING: Term", "&MISSING"],
    );
}

#[test]
fn preserve_continue_inside_an_ordinary_method_loop() {
    stable(
        r##"impl Index {
  fn insert(&mut self, n: u32) {
    let mut pos: u32 = 0;
    while pos < n {
      pos += 1;
      if pos % 2 == 0 { continue; }
      self.add(pos);
    }
  }
}"##,
        &["continue;", "self.add(pos)"],
    );
}

#[test]
fn keep_unlabelled_break_values_inside_loop_blocks() {
    stable(
        r##"fn next(values: &mut Values) -> u8 {
  let result = loop { match values.pop() {
    Some(v) => { tick(); break v; }
    None => break 0,
  } };
  result
}"##,
        &["break v;", "break 0"],
    );
}

#[test]
fn keep_statements_after_standalone_lexical_scopes() {
    stable(
        r##"fn apply(data: &mut Data) { { let value = data.first(); read(value); } data.clear(); }"##,
        &["let value = data.first();", "data.clear();"],
    );
}

#[test]
fn retain_aliases_in_let_patterns() {
    stable(
        r##"fn pair(data: (u8, u8)) { let both @ (a, b) = data; log(both, a, b); }"##,
        &["both @ (a, b)", "log(both, a, b)"],
    );
}

#[test]
fn keep_tuple_struct_patterns_in_method_and_closure_arguments() {
    stable(
        r##"impl Reader {
    fn names(&self, Path(names): &Path) -> String { names.join(".") }
    fn head(&self, paths: &[Path]) -> usize { paths.iter().map(|Path(parts)| parts.len()).sum() }
}"##,
        &[
            "Path(names): &Path",
            "names.join",
            "|Path(parts)| parts.len()",
        ],
    );
}

#[test]
fn retain_pattern_guards_inside_method_record_initializers() {
    stable(
        r##"impl Context {
    fn new(id: usize) -> Context {
      let local = find(id);
      Context { ready: matches!(local, Some(it) if it.ready()) }
    }
}"##,
        &["matches!", "Some(it) if it.ready()"],
    );
}

#[test]
fn trace_mutable_results_through_map_entries_and_shared_pointer_copies() {
    stable(
        r##"impl Map {
    fn note(&mut self, key: usize, value: usize) { let place = self.counts.entry(key).or_default(); *place = value.max(*place); }
    fn replace(&mut self, value: usize) { let own = Arc::make_mut(&mut self.shared); own.header.value = value; }
}"##,
        &["*place = value.max(*place);", "own.header.value = value;"],
    );
}

#[test]
fn allow_stores_through_a_freshly_locked_guard() {
    stable(
        r##"impl Log { fn mark(&self, value: usize) { *self.latest.kept.lock() = value; } }"##,
        &["*self.latest.kept.lock() = value;"],
    );
}

#[test]
fn preserve_comments_before_and_between_proof_clauses() {
    stable(
        r##"impl Queue {
    fn next(&mut self) -> usize
        // Pending
        requires { true }
        // Index
        ensures ok { result < 4 }
    { 1 }
}
fn first() -> usize
    /* total */
    requires { true }
    // Returned value
    ensures { result < 2 }
{ 1 }"##,
        &[
            "// Pending\n        requires",
            "// Index\n        ensures",
            "/* total */\n    requires",
            "// Returned value\n    ensures",
        ],
    );
}

#[test]
fn read_associated_generic_calls_after_explicit_type_arguments() {
    stable(
        r##"fn call<'a>(x: &'a u8) {
    Holder::<'a>::take::<'_>(Holder(x), x);
    Held::<3>::more::<4, _>(0u8);
}"##,
        &[
            "Holder::<'a>::take::<'_>(Holder(x), x)",
            "Held::<3>::more::<4, _>(0u8)",
        ],
    );
}

#[test]
fn read_projected_types_at_the_start_of_call_arguments() {
    stable(
        r##"fn check<T: Deep>() { lasts::<<Far<T> as Deep>::Kept>() }"##,
        &["lasts::<<Far<T> as Deep>::Kept>()"],
    );
}

#[test]
fn preserve_generic_path_segments_inside_methods() {
    stable(
        r##"impl Holder {
    fn check(&self) {
        Held::<3>::more::<4, _>(self, 0u8);
        Held::<3>::take(self);
    }
}"##,
        &[
            "Held::<3>::more::<4, _>(self, 0u8);",
            "Held::<3>::take(self);",
        ],
    );
}

#[test]
fn preserve_trailing_comments_in_associated_blocks() {
    stable(
        r##"impl Meter {
    fn read(&self) -> u8 { 1 } //
}
trait Empty { /* held */ }
fn next() {}"##,
        &["    //\n}", "    /* held */\n}"],
    );
}

#[test]
fn preserve_closing_comments_of_modules_and_foreign_declarations() {
    stable(
        r##"mod first {
    extern "C" { fn test(); // bound
    }
    /* end */
}"##,
        &["    // bound\n}", "/* end */\n}"],
    );
}

#[test]
fn keep_conjunctions_grouped_inside_disjunctions_on_method_readback() {
    stable(
        r##"impl Buffer {
    fn check(&self, bytes: &[Byte]) -> Result<(), Fault> {
        if !self.is_computing || bytes.len() == 8 && read_provenance(bytes) != Provenance::None {
            return Ok(());
        }
        self.check_numbers(bytes)
    }
}"##,
        &["!self.is_computing || (bytes.len() == 8 && read_provenance(bytes) != Provenance::None)"],
    );
}

#[test]
fn preserve_comments_on_fields_and_record_updates() {
    stable(
        r##"fn make(x: u8, old: Point) -> Point {
    Point {
        // Horizontal
        x,
        /* vertical */ y: 2,
        // Others
        ..old
    }
}
fn origin() -> Point {
    Point { x: 0, // Axis
        y: 0, // Complete
    }
}"##,
        &[
            "// Horizontal\nx,",
            "vertical",
            "// Others\n..old",
            "// Axis\ny: 0",
            "// Complete\n",
        ],
    );
}

#[test]
fn keep_comments_on_nested_conditional_values() {
    stable(
        r##"impl Select {
    fn read(&self) -> u8 {
        let x = if self.a { 1 } else if self.b {
            // Next
            self.next()
        } else { 3 };
        x
    }
}"##,
        &["// Next\n"],
    );
}

#[test]
fn retain_comments_around_logical_operators() {
    stable(
        r##"pub(super) fn check(a: bool, b: bool, c: bool) -> bool {
    if a
        // second condition
        && b || /* alternative */ c {
        return true;
    }
    // fallback
    false
}"##,
        &[
            "// second condition",
            "&& b",
            "||",
            "/* alternative */",
            "// fallback",
        ],
    );
}

#[test]
fn preserve_comments_across_operator_precedence_levels() {
    stable(
        r##"pub(super) fn change(x: i32, y: i32) -> i32 {
    let sum = x
        // add
        + y *
        // double
        2;
    // keep this separate
    sum
}"##,
        &["// add", "+ y *", "// double", "// keep this separate"],
    );
}

#[test]
fn retain_absolute_paths_to_external_calls_and_constants() {
    stable(
        r##"pub(super) fn bound(core: u8) -> u8 {
    let hi = ::core::u8::MAX;
    ::core::cmp::min(core, hi)
}"##,
        &["::core::u8::MAX", "::core::cmp::min(core, hi)"],
    );
}

#[test]
fn distinguish_path_punctuation_from_string_values() {
    stable(
        r##"pub(super) fn names() -> (&'static str, &'static str) {
    ("::", "<")
}"##,
        &["\"::\"", "\"<\""],
    );
}

#[test]
fn preserve_lifetime_and_reference_arguments_in_destructuring_patterns() {
    stable(
        r##"pub(super) fn first<'a>(t: Two<'a, 'a>, other: Option<&'a u8>) -> &'a u8 {
    let Two::<'a, 'a>(x, _) = t;
    match other {
        Some::<&u8>(y) => y,
        None => x,
    }
}"##,
        &["Two::<'a, 'a>(x, _)", "Some::<&u8>(y)"],
    );
}

#[test]
fn keep_type_arguments_on_record_patterns() {
    stable(
        r##"pub(super) fn item(t: Wrapped<u8>) -> u8 {
    let Wrapped::<u8> { item } = t;
    item
}"##,
        &["Wrapped::<u8> { item }"],
    );
}

#[test]
fn distinguish_generic_enum_paths_from_new_bindings() {
    stable(
        r##"pub(super) fn some(x: Option<u8>) -> u8 {
    match x {
        Option::<u8>::Some(value) => value,
        Option::<u8>::None => 0,
    }
}"##,
        &["Option::<u8>::Some(value)", "Option::<u8>::None"],
    );
}

#[test]
fn require_a_member_between_generic_argument_lists_in_a_pattern() {
    assert!(
        Translator::new()
            .translate_with(
                "pub(super) fn item(t: Wrapped<u8>) { let Wrapped::<u8>::<u8>(_) = t; }",
                "rattle",
                "rattle",
                Options::default()
            )
            .is_err()
    );
}

#[test]
fn retain_higher_ranked_lifetimes_on_function_pointers() {
    stable(
        r##"type Callback<'x> = for<'a, 'b> fn(&'a &'x u8, &'b u8) -> &'a u8;
struct Holder(for<'k> unsafe fn(&'k mut u8));
fn keep<'x>(f: Callback<'x>) -> for<'a, 'b> fn(&'a &'x u8, &'b u8) -> &'a u8 {
    let copy: for<'m> fn(&'m u8) -> &'m u8 = identity;
    f
}"##,
        &[
            "for<'a, 'b> fn(&'a &'x u8, &'b u8) -> &'a u8",
            "for<'k> unsafe fn(&'k mut u8)",
            "for<'m> fn(&'m u8) -> &'m u8",
        ],
    );
}

#[test]
fn retain_calling_conventions_on_foreign_function_pointer_types() {
    stable(
        r##"extern "C" fn double(x: u64) -> u64 { x + x }
pub static DOUBLE: extern "C" fn(u64) -> u64 = double;
type Release = unsafe extern "C-unwind" fn(*mut u8);
fn call(f: extern fn(u64) -> u64) -> u64 {
    let also: extern "C" fn(u64) -> u64 = f;
    also(1)
}"##,
        &[
            "extern \"C\" fn(u64) -> u64 = double",
            "unsafe extern \"C-unwind\" fn(*mut u8)",
            "f: extern fn(u64) -> u64",
            "also: extern \"C\" fn(u64) -> u64 = f",
        ],
    );
}

#[test]
fn preserve_pin_placement_on_named_and_positional_fields() {
    stable(
        r##"struct Holder<T> { pub pin contents: T, pin: u8 }
struct Wrapper<T>(pub pin T, pin);
enum Future<T> { Ready(pin T), Waiting { pin task: T } }"##,
        &[
            "pub pin contents: T",
            "pin: u8",
            "(pub pin T, pin)",
            "Ready(pin T)",
            "Waiting { pin task: T }",
        ],
    );
}

#[test]
fn preserve_trait_bounds_on_opaque_foreign_types() {
    stable(
        r##"unsafe extern "Rust" { pub type Parts: Send + Sync; type Empty; }"##,
        &["pub type Parts: Send + Sync;", "type Empty;"],
    );
}

#[test]
fn keep_qualified_variants_in_constant_initializers() {
    stable(
        r##"enum Head { Function { binds: u8, is_unsafe: bool } }
const ANY: Head = Head::Function { binds: 0, is_unsafe: false };"##,
        &["Head::Function { binds: 0, is_unsafe: false }"],
    );
}

#[test]
fn keep_unsafe_storage_initialization_blocks() {
    stable(
        r##"const VALUE: u8 = unsafe { dep::read() };"##,
        &["unsafe {", "dep::read()"],
    );
}

#[test]
fn retain_const_blocks_inside_repeated_static_arrays() {
    stable(
        r##"static FLAGS: [Cell; N] = [const { Cell::new(0) }; N];"##,
        &["[const {", "Cell::new(0)", "}; N]"],
    );
}

#[test]
fn keep_scoped_function_declarations_in_storage_closures() {
    stable(
        r##"const _: fn() = || { fn valid<T: Send>() {} valid::<Data>(); };"##,
        &["|| {", "fn valid<T: Send>()", "valid::<Data>();"],
    );
}

#[test]
fn keep_conditional_returns_inside_match_guards() {
    stable(
        r##"fn check(c: bool) -> u8 { match c { true if c || return 0 => 1, _ => 2 } }"##,
        &["c || (return 0) => 1"],
    );
}

#[test]
fn preserve_unit_conditionals_as_closure_bodies() {
    stable(
        r##"fn capture(p: (u8, u8)) { let _check = || if let (x, _) = p { use_it(x); }; }"##,
        &["|| if let (x, _) = p {", "use_it(x);"],
    );
}

#[test]
fn read_conditional_tests_with_nested_branch_expressions() {
    stable(
        r##"impl Control { fn check(&self, a: bool, b: bool) { if a && if b { a } else { !a } { self.visit(); } } }"##,
        &["if a && (if b {", "self.visit();"],
    );
}

#[test]
fn keep_quoted_control_tokens_in_match_arms() {
    stable(
        r##"fn choose(i: u8) -> &'static str { match i { 1 => return ")", 2 => "return", _ => "continue" } }"##,
        &["return \")\"", "2 => \"return\"", "_ => \"continue\""],
    );
}

#[test]
fn preserve_tuple_and_record_constructor_patterns_in_function_inputs() {
    stable(
        r##"struct Pair(u8, u8);
struct Point { x: u8, y: u8 }
fn first(Pair(a, _): Pair, Point { x, .. }: Point) -> u8 { a + x }"##,
        &["fn first(Pair(a, _): Pair, Point { x, .. }: Point)"],
    );
}

#[test]
fn preserve_casts_to_locally_declared_aliases_across_closures() {
    stable(
        r##"type Shown<'a> = Box<dyn Show + 'a>;
fn project(x: u8) -> Shown<'static> { (|| Box::new(x) as Shown)() }"##,
        &["Box::new(x) as Shown"],
    );
}

#[test]
fn keep_contextual_pin_bindings_distinct_from_parameters_named_pin() {
    stable(
        r##"fn hold(pin digit: u8, pin: u8) -> u8 { digit + pin }"##,
        &["fn hold(pin digit: u8, pin: u8)"],
    );
}

#[test]
fn parse_tuple_variants_without_local_item_declarations() {
    stable(
        r##"fn payload(Pair(x, _): Pair) -> u8 { x }"##,
        &["fn payload(Pair(x, _): Pair)"],
    );
}

#[test]
fn bare_break_stays_portable() {
    let out = Translator::new()
        .translate_with(
            "fn main() { loop { let first: i64 = 10; if first == 10 { break; } } }",
            "rattle",
            "javascript",
            Options::default(),
        )
        .unwrap();
    assert!(out.contains("break;"), "{out}");
}

#[test]
fn keep_a_match_statement_followed_by_another_call_on_the_same_line() {
    stable(
        r##"fn guard(flag: bool) { match flag { true => say(1), _ => {} } say(2); }"##,
        &["match flag", "say(2);"],
    );
}

#[test]
fn retain_identity_casts_of_fixed_length_arrays() {
    stable(
        r##"fn same(lock: fn() -> (u8, [u8; 1]), f: fn([u8; 1])) { f(lock().1 as [u8; 1]); }"##,
        &["lock().1 as [u8; 1]"],
    );
}

#[test]
fn keeps_record_literals_grouped_inside_conditions() {
    stable(
        r##"fn run(x: Flag) { if x == (Flag::Here { ready: true }) { note(); } }"##,
        &["(Flag::Here { ready: true })"],
    );
}

#[test]
fn keeps_a_parameter_list_after_multiline_generic_bounds() {
    stable(
        r##"fn run<
    T: Drop,
>(x: T) -> T requires { Valid x } { x }"##,
        &["fn run<T: Drop>(x: T)"],
    );
}

#[test]
fn preserves_the_case_of_mutable_pattern_names() {
    stable(
        r##"fn save(value: u8) requires { Valid value } { let mut VALUE = value; use_one(VALUE); }"##,
        &["let mut VALUE = value;", "use_one(VALUE)"],
    );
}

#[test]
fn retains_the_else_block_of_an_untyped_binding() {
    stable(
        r##"fn check() { let item = 0u8 else { return }; }"##,
        &["let item = 0u8 else"],
    );
}

#[test]
fn protects_proof_terms_in_a_nested_method_function() {
    stable(
        r##"impl Term { fn act(&mut self) { fn take(x: u8) ensures { result ≤ x } { finish(x); } take(2); } }"##,
        &["ensures { result ≤ x }"],
    );
}

#[test]
fn keeps_standalone_proof_terms_inside_methods() {
    stable(
        r##"impl Term { fn act(&self) { prove! { (count ≡ 1) × (count ≡ 1) }; finish(); } }"##,
        &["prove! { (count ≡ 1) × (count ≡ 1) };"],
    );
}

#[test]
fn checks_nested_proof_boundaries_in_method_bodies() {
    stable(
        "impl Term { fn act(&self) { if active() { prove! { valid { x } }; send(); } } }",
        &["prove! { valid { x } };", "send();"],
    );
    let translator = Translator::new();
    for proof in ["prove! {};", "prove! { x }", "let y = prove! { x };"] {
        let code = format!("impl Term {{ fn check(&self) {{ {proof} }} }}");
        assert!(
            translator
                .translate_with(&code, "rattle", "rattle", Options::default())
                .is_err(),
            "{code}"
        );
    }
}

#[test]
fn resolve_only_aliases_declared_in_the_current_unit() {
    let t = Translator::new();
    for alias in ["Listed", "Other"] {
        let code = format!("type {alias} = u8;\nfn project(x: u16) -> u8 {{ x as Listed }}");
        assert_eq!(t.to_meta(&code, "rattle").is_ok(), alias == "Listed");
    }
}

#[test]
fn updates_a_named_field_through_an_indexed_mutable_view() {
    stable(
        r##"impl Tables { fn set(&mut self, n: usize) { self.row(n).flag = true; let cell = self.cells.item_mut(n); cell.value += 2; } }"##,
        &["self.row(n).flag = true;", "cell.value += 2;"],
    );
}

#[test]
fn follows_a_fallible_mutable_lookup() {
    stable(
        r##"impl Tables { fn set(&mut self, n: usize) -> Option<()> { self.rows.get_mut(n)?.flag = true; Some(()) } }"##,
        &["self.rows.get_mut(n)?.flag = true;"],
    );
}

#[test]
fn projects_either_of_two_mutable_references() {
    stable(
        r##"impl Tables { fn choose(&mut self, first: bool) { let cell = if first { &mut self.left } else { &mut self.right }; cell.flag = true; } }"##,
        &["cell.flag = true;"],
    );
}

#[test]
fn accepts_an_awaited_call_as_a_statement() {
    stable(
        r##"impl Task { async fn turn(&mut self) { pause().await; self.done = true; } }"##,
        &["pause().await;"],
    );
}

#[test]
fn keeps_forward_function_pointers_in_constants() {
    stable(
        r##"const STEP: Option<fn()> = Some(step); fn step() {}"##,
        &["Some(step)"],
    );
}

#[test]
fn uses_grouped_and_renamed_function_imports_in_methods() {
    stable(
        r##"use crate::ops::{convert, reset as clear}; impl Table { fn setup(&mut self) { self.set(convert, clear); } }"##,
        &["self.set(convert, clear);"],
    );
}

#[test]
fn reads_borrowed_closures_in_static_arrays() {
    stable(
        r##"fn double(n: u8) -> u8 { n * 2 } static F: [&(dyn Fn(u8) -> u8 + Sync); 2] = [&|n| n + 1, &double];"##,
        &["&double"],
    );
}

#[test]
fn reads_inline_const_repeat_values_in_methods() {
    stable(
        r##"impl T { fn new() -> [u8; 4] { [const { 1 }; 4] } }"##,
        &["const {"],
    );
}

#[test]
fn reads_a_record_pattern_on_a_new_line_after_a_colon() {
    stable(
        r##"fn look(value: Entry) -> u8 { if let Entry { head:
 Item::Byte { n }, .. } = value { return n; } 0 }"##,
        &["head: Item::Byte"],
    );
}

#[test]
fn keeps_separators_in_array_type_lengths() {
    stable(
        r##"struct Page { data: [u8; 10_001] } static TABLE: [u8; 10_001] = [0; 10_001];"##,
        &["[u8; 10_001]"],
    );
}

#[test]
fn preserves_closing_comments_after_a_trailing_array_comma() {
    stable(
        r##"pub fn bytes() -> Vec<u8> { vec![1, // first
2, // last
] }"##,
        &["// first", "// last"],
    );
}

#[test]
fn keeps_comments_in_otherwise_empty_arrays() {
    stable(
        r##"pub fn empty() -> Vec<u8> { vec![ // empty
] }"##,
        &["// empty"],
    );
}

#[test]
fn retains_borrowed_vectors_in_contracts() {
    stable(
        r##"pub fn size(values: &Vec<i64>) -> usize ensures { result ≡ values.len } { values.len() }"##,
        &["& Vec<i64>"],
    );
}

#[test]
fn validates_recursive_main_despite_qualified_calls_and_quoted_names() {
    for body in ["other::main()", "task.main()", "\"main()\""] {
        let code = format!("fn f() {{ {body}; }} fn main() -> i64 {{ main() }}");
        assert!(Translator::new().to_meta(&code, "rattle").is_err());
    }
}

#[test]
fn preserves_module_calls_to_a_helper_named_main() {
    stable(
        r##"pub fn build() -> Job { main() }
fn main() -> Job { Job::new() }"##,
        &["fn main() -> Job", "main()"],
    );
}

#[test]
fn keeps_a_builder_named_main_with_inputs() {
    stable(
        r##"fn main(n: usize) -> Jobs { Jobs::new(n) }
pub fn build() -> Jobs { main(4) }"##,
        &["fn main(n: usize) -> Jobs", "main(4)"],
    );
}

#[test]
fn keeps_calls_before_the_final_value_of_a_conditional_branch() {
    stable(
        r##"impl Encoder {
 fn word(&mut self, n: u64) -> Source {
  if n < 10 { Imm(n) } else { self.emit(n); Reg(n) }
 }
}"##,
        &["self.emit(n);", "Reg(n)"],
    );
}

#[test]
fn preserves_nested_statements_inside_returning_branches() {
    stable(
        r##"impl Slots {
 fn next(self, bit: u32, end: &mut End) -> u32 {
  if bit < 32 {
   let n = self.start + bit;
   if n == end.idx { end.idx += 1; }
   n
  } else { 0 }
 }
}"##,
        &["end.idx += 1;"],
    );
}

#[test]
fn accepts_a_trailing_await_for_an_async_unit_method() {
    stable(
        r##"impl Sink { async fn flush(&self) { self.0.flush().await } }"##,
        &["self.0.flush().await"],
    );
}

#[path = "rattle/compiler.rs"]
mod compiler;

#[test]
fn long_rattle_decimals_read_back_through_javascript() {
    let source = "fn main() { let pi = 3.141592653589793; let tiny = 0.0000000000000001; let scaled = 31415926535897930e-16; }";
    let check = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "rattle"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(check.equivalent, "{}", check.translation);
}

#[test]
fn borrowed_source_types_do_not_become_foreign_handles() {
    let t = Translator::new();
    for ty in ["Socket", "Thread", "common_library::TcpStream"] {
        let src = format!("pub fn show(socket: &{ty}) -> bool {{ true }}");
        let out = t
            .translate_with(&src, "rattle", "rattle", Options::default())
            .unwrap();
        let expected = format!("socket:&{ty}");
        assert!(out.replace(' ', "").contains(&expected), "{out}");
    }
}
