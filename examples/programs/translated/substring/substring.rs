// Extract a range by scalar position

// Universal Translator Unicode scalar operation: ut_scalar_slice
fn ut_scalar_slice(text: &str, start: i64, end: i64) -> String {
    let start = <usize as std::convert::TryFrom<i64>>::try_from(start.max(0)).unwrap_or(usize::MAX);
    let end = <usize as std::convert::TryFrom<i64>>::try_from(end.max(0)).unwrap_or(usize::MAX);
    text.chars().skip(start).take(end.saturating_sub(start)).collect()
}

fn main() {
    let input = "a😀éz";
    println!("{}", ut_scalar_slice(input, 1, 4));
    println!("{}", ut_scalar_slice(input, -2, 2));
    println!("{}", ut_scalar_slice(input, 4, 2));
}
