// Universal Translator UTF-16 operation: ut_utf16_length
fn ut_utf16_length(text: &str) -> i64 {
    text.encode_utf16().count() as i64
}

fn main() {
    // Find an absolute value and count the elements of an array and a string.
    let signed_value: i64 = -4;
    let items: Vec<i64> = vec![1, 2, 3];
    let text = "a😀";
    println!("{}", i64::abs(signed_value));
    println!("{}", items.len() as i64);
    println!("{}", ut_utf16_length(text));
}
