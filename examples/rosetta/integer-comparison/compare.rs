mod common_library;
use common_library::read_line;

// Universal Translator Unicode scalar operation: ut_scalar_length
fn ut_scalar_length(text: &str) -> i64 {
    text.chars().count() as i64
}

// Universal Translator Unicode scalar operation: ut_scalar_at
fn ut_scalar_at(text: &str, index: i64) -> String {
    <usize as std::convert::TryFrom<i64>>::try_from(index).ok()
        .and_then(|index| text.chars().nth(index))
        .map_or_else(String::new, |value| value.to_string())
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
fn ut_scalar_compare(left: &str, right: &str) -> i64 {
    match left.cmp(right) {
        std::cmp::Ordering::Less => -1,
        std::cmp::Ordering::Equal => 0,
        std::cmp::Ordering::Greater => 1,
    }
}

fn signed_decimal(line: &str) -> i64 {
    let mut position: i64 = 0;
    let mut value: i64 = 0;
    let length: i64 = ut_scalar_length(line);
    while position < length {
        let character = ut_scalar_at(line, position);
        let mut digit: i64 = 9;
        while digit >= 0 {
            let symbol = ut_scalar_at("0123456789", digit);
            if ut_scalar_compare(&character, &symbol) == 0 {
                value = 10 * value + digit;
            }
            digit -= 1;
        }
        position += 1;
    }
    if ut_scalar_compare(&ut_scalar_at(line, 0), "-") == 0 {
        return -value;
    }
    return value;
}

fn main() {
    let left: i64 = signed_decimal(&read_line());
    let right: i64 = signed_decimal(&read_line());
    if left == right {
        println!("equal");
    } else if left > right {
        println!("greater");
    } else {
        println!("less");
    }
}
