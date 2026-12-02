mod common_library;
use common_library::{map_create, map_set, map_keys, map_get};

fn main() {
    let mut colors = map_create();
    map_set(&mut colors, "red", 3);
    map_set(&mut colors, "blue", 2);
    map_set(&mut colors, "amber", 1);
    let keys = map_keys(&colors);
    for key in &keys {
        println!("{} {}", key, map_get(&colors, &key));
    }
}
