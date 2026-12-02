// Count the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_length
fn ut_scalar_length(text: &str) -> i64 {
    text.chars().count() as i64
}

fn main() {
    let input = "a😀é";
    println!("{}", ut_scalar_length(input));
    println!("{}", ut_scalar_length(""));
}
