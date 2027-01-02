use universal_translator::{Mode, Options, Translator, check_equivalence};

fn round_trip(source: &str) {
    let translator = Translator::new();
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    let sql = checked.translation;
    let read = check_equivalence(
        &translator,
        (&sql, "sql"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(read.equivalent);
}

fn rejected(source: &str) {
    assert!(
        Translator::new()
            .translate(source, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn fresh_scratch_storage_cannot_feed_back_across_iterations() {
    let source = "let cursor = 0; while (cursor < 3) { const scratch = [0]; scratch[0] = cursor + 1; cursor = scratch[0]; } console.log(cursor);";
    round_trip(source);
    let declaration = "const scratch = [0]; ";
    rejected(&format!("{declaration}{}", source.replace(declaration, "")));
}

#[test]
fn replacement_checks_current_text_vector_width_and_element_type() {
    let source = r#"let labels = [""]; for (let i = 0; i < 2; i++) { labels = ["a","b"]; console.log(labels[i]); labels = [""]; }"#;
    round_trip(source);
    rejected(&source.replace("[i]", "[i + 1]"));
    rejected(&source.replace(r#"["a","b"]"#, "[1,2]"));
}

#[test]
fn arithmetic_helper_stays_in_the_selected_branch() {
    let source = r#"function wrap(x, n) { return (x % n + n) % n; }
function show(k) {
  let out = "";
  for (let i = 0; i < k; i++) {
    if (i > 0) {
      const digit = wrap(i - k, i);
      out = `${out}${digit}`;
    }
  }
  return out;
}
console.log(show(5));"#;
    round_trip(source);
    rejected(&source.replace("i > 0", "i >= 0"));
}

#[test]
fn nested_vector_results_copy_scalar_arguments_at_each_call() {
    let source = r#"function next(seed) { return [seed + 1, seed]; }
function twice(seed) {
  const a = next(seed);
  const b = next(a[0]);
  return [b[0], a[1]];
}
function show(data) {
  const pair = twice(data[0]);
  return `${pair[1]} ${pair[0]}`;
}
console.log(show([5]));
console.log(show([8]));"#;
    round_trip(source);
    rejected(&source.replace("next(a[0])", "next(a[2])"));
}

#[test]
fn large_table_checks_the_original_length_on_each_call() {
    let table = (0..81)
        .map(|i| format!(r#""item{i}""#))
        .collect::<Vec<_>>()
        .join(",");
    let source = format!(
        r#"function lookup(words, k) {{
  let out = "";
  for (let i = 0; i < k; i++) out += words[i];
  return out;
}}
console.log(lookup([{table}], 2));
console.log(lookup([{table}], 81));"#
    );
    round_trip(&source);
    rejected(&source.replace(", 81)", ", 82)"));
}

#[test]
fn packs_graph_adjacency_lists_across_calls_and_bounds_the_empty_graph() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/21051.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    round_trip(source);
    rejected(&source.replace("0, 3));", "0, 13));"));
}

#[test]
fn reuses_immutable_word_storage_with_separate_traversal_buffers() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/10508.json")).unwrap();
    round_trip(task["source"].as_str().unwrap());
}

#[test]
fn preserves_integer_row_indices_alongside_ranked_text_keys() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/2208.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    round_trip(source);
    rejected(&source.replace("[2, 3, 0, 1]", "[2, 4, 0, 1]"));
}

#[test]
fn orders_unicode_words_across_alternating_predicates_and_bounds_every_row() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/10225.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    round_trip(source);
    rejected(&source.replace("strings[i - 1]", "strings[i + 1]"));
}

#[test]
fn keeps_selected_words_printable_and_validates_compound_floor_divisors() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/13300.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    round_trip(source);
    rejected(&source.replace("latest = dates[j]", "latest = dates[owners.length]"));
    rejected(&source.replace("(count * 2)", "(count - count)"));
}

#[test]
fn tracks_loop_cursors_from_checked_frequency_table_increments() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/18628.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    round_trip(source);
    rejected(&source.replace("counts[value] += 1", "counts[value] += 2"));
    rejected(&source.replace("counts[value] += 1", "counts[value] = counts[0] + 1"));
    rejected(&source.replacen("index = 0;", "index = limit + 1;", 1));
    rejected(&source.replace("limit + 1", "limit + 30"));
}

#[test]
fn checks_path_halving_before_following_a_mutable_parent_link() {
    let source = "const parent = [1, 2, 3, 3];
let cursor = 0;
while (parent[cursor] !== cursor) {
  parent[cursor] = parent[parent[cursor]];
  cursor = parent[cursor];
}
console.log(cursor);
console.log(parent[0]);";
    round_trip(source);
    rejected(&source.replace("parent[cursor] =", "parent[0] ="));
    rejected(&source.replace("parent[parent[cursor]]", "parent[parent[0]]"));
    rejected(&source.replace("1, 2", "1, 4"));
    rejected(&source.replace("parent[cursor] !== cursor", "cursor !== 1"));
}

#[test]
fn caps_cumulative_copies_even_for_a_compact_table() {
    rejected(
        "const table = new Array(1024).fill(123);
let i = 0;
let total = 0;
while (i < 40000) {
  total += table[0];
  i++;
}
console.log(total);",
    );
}

#[test]
fn sqlite_skips_only_unreachable_indexed_guard_operands() {
    let source = r#"let i = 2;
const values = [3, 5];
while (i > 0 && values[i - 1] > 0) {
  i--;
  console.log(values[i]);
}
if (i === 0 || values[i - 1] === 3) {
  console.log(i);
}"#;
    round_trip(source);
    rejected(&source.replace("i > 0", "i >= 0"));
    rejected(&source.replace("i === 0", "i === 1"));
    rejected(&source.replacen("i - 1", "i + 1", 1));
}
