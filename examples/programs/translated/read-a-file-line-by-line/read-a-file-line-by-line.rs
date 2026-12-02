// Print each line of a UTF-8 file.

mod common_library;
use common_library::{read_file_lines};

fn main() {
    let lines = read_file_lines("input.txt");
    for line in &lines {
        println!("{}", line);
    }
}
