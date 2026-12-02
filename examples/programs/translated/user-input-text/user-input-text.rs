// Read and print one line supplied on standard input.

mod common_library;
use common_library::{read_line};

fn main() {
    let line = read_line();
    println!("{}", line);
}
