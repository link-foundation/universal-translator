// Copy the entire input file to a new file without changing its bytes.

mod common_library;
use common_library::{read_file, write_file};

fn main() {
    let contents = read_file("input.txt");
    write_file("output.txt", &contents);
}
