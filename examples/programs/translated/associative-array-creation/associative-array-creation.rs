mod common_library;
use common_library::{map_create, map_set, map_size, map_get};

fn main() {
    let mut colors = map_create();
    map_set(&mut colors, "blue", 2);
    map_set(&mut colors, "red", 1);
    map_set(&mut colors, "blue", 3);
    println!("{}", map_size(&colors));
    println!("{}", map_get(&colors, "blue"));
}
