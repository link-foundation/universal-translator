// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
fn ut_scalar_characters(text: &str) -> Vec<String> {
    text.chars().map(|value| value.to_string()).collect()
}

fn main() {
    let input = "a😀é";
    let mut reversed = String::new();
    let characters = ut_scalar_characters(input);
    for scalar in &characters {
        reversed = format!("{}{}", scalar, reversed);
    }
    println!("{}", reversed);
}
