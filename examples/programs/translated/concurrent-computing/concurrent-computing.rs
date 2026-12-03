mod common_library;
use common_library::{thread_start, thread_join};

fn count() -> i64 {
    return 6 * 7;
}

fn double() -> i64 {
    return 2 * 11;
}

fn main() {
    let first = thread_start(count);
    let second = thread_start(double);
    println!("{}", thread_join(first));
    println!("{}", thread_join(second));
}
