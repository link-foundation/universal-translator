// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
fn ut_scalar_characters(text: &str) -> Vec<String> {
    text.chars().map(|value| value.to_string()).collect()
}

fn main() {
    let input = "a😀é";
    let mut reversed = String::new();
    for scalar in &ut_scalar_characters(input) {
        reversed = format!("{}{}", scalar, reversed);
    }
    println!("{}", reversed);
}
