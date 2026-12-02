// Print each command-line argument in order.

mod common_library;
use common_library::{process_arguments};

fn main() {
    let arguments_list = process_arguments(false);
    for argument in &arguments_list {
        println!("{}", argument);
    }
}
