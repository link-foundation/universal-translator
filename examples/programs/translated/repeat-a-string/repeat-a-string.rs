// Repeat a text a given number of times
fn repeat(text: &str, count: i64) -> String {
    let mut result = String::new();
    for index in 0..count {
        result.push_str(text);
    }
    return result;
}

fn main() {
    println!("{}", repeat("ha", 5));
    println!("{}", repeat("*", 3));
}
