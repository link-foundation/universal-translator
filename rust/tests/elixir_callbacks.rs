use universal_translator::{Mode, Translator};

const SOURCE: &str = r"defmodule Main do
  def twice(f) do
    fn x -> f.(f.(x)) end
  end
  def main() do
    IO.puts twice(&inc/1).(5)
  end
  def inc(n) do
    n + 1
  end
end
Main.main()
";

#[test]
fn captures_a_callback_and_resolves_a_forward_reference() {
    let js = Translator::new()
        .translate(SOURCE, "elixir", "javascript", Mode::default())
        .unwrap();
    assert!(js.contains("f(f(x))"), "{js}");
    assert!(js.contains("twice(inc)(5)"), "{js}");
}

#[test]
fn rejects_unresolved_captures_and_parameter_patterns() {
    let reader = Translator::new();
    for invalid in [
        SOURCE.replace("&inc/1", "&inc/0"),
        SOURCE.replace("&inc/1", "&missing/1"),
        SOURCE.replace("fn x", "fn x, x"),
    ] {
        assert!(reader.to_meta(&invalid, "elixir").is_err(), "{invalid}");
    }
}
