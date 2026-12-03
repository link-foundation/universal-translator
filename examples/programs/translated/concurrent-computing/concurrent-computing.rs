mod common_library;
use common_library::{thread_start, thread_join};

fn count() -> i64 {
    return 6 * 7;
}

fn double() -> i64 {
    return 2 * 11;
}

fn start_count() -> common_library::ThreadHandle {
    return thread_start(count);
}

fn collect(worker: common_library::ThreadHandle) -> i64 {
    return thread_join(worker);
}

fn main() {
    let first = start_count();
    let second = thread_start(double);
    println!("{}", collect(first));
    println!("{}", thread_join(second));
}
