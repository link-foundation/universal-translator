mod common_library;
use common_library::{UtObject, object_map_create, object_map_set, object_map_get};

fn ut_obj_new537175617265(side: i64) -> UtObject {
    let ut_obj_self = object_map_create();
    object_map_set(&ut_obj_self, "tag", 0);
    object_map_set(&ut_obj_self, ".side", side);
    return ut_obj_self;
}

fn ut_obj_body0r61726561(ut_obj_self: UtObject) -> i64 {
    return object_map_get(&ut_obj_self, ".side") * object_map_get(&ut_obj_self, ".side");
}

fn ut_obj_new52656374616e676c65(width: i64, height: i64) -> UtObject {
    let ut_obj_self = object_map_create();
    object_map_set(&ut_obj_self, "tag", 1);
    object_map_set(&ut_obj_self, ".width", width);
    object_map_set(&ut_obj_self, ".height", height);
    return ut_obj_self;
}

fn ut_obj_body1r61726561(ut_obj_self: UtObject) -> i64 {
    return object_map_get(&ut_obj_self, ".width") * object_map_get(&ut_obj_self, ".height");
}

fn ut_obj_call61726561(ut_obj_self: UtObject) -> i64 {
    if object_map_get(&ut_obj_self, "tag") == 0 {
        return ut_obj_body0r61726561(ut_obj_self);
    }
    if object_map_get(&ut_obj_self, "tag") == 1 {
        return ut_obj_body1r61726561(ut_obj_self);
    }
    return object_map_get(&ut_obj_self, "missing method");
}

fn show_area(shape: UtObject) {
    println!("{}", ut_obj_call61726561(shape.clone()));
}

fn main() {
    show_area(ut_obj_new537175617265(4));
    show_area(ut_obj_new52656374616e676c65(4, 5));
}
