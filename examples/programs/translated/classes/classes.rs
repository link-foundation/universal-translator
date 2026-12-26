mod common_library;
use common_library::{UtObject, object_map_create, object_map_set, object_map_get};

fn ut_obj_new436f756e746572(value: i64) -> UtObject {
    let ut_obj_self = object_map_create();
    object_map_set(&ut_obj_self, "tag", 0);
    object_map_set(&ut_obj_self, ".value", value);
    return ut_obj_self;
}

fn ut_obj_body0v696e637265617365(ut_obj_self: UtObject, amount: i64) -> i64 {
    let mut ut_obj_self = ut_obj_self.clone();
    object_map_set(&ut_obj_self, ".value", (object_map_get(&ut_obj_self, ".value") + amount));
    return 0;
}

fn ut_obj_body0r72656164(ut_obj_self: UtObject) -> i64 {
    return object_map_get(&ut_obj_self, ".value");
}

fn ut_obj_call696e637265617365(ut_obj_self: UtObject, ut_obj_arg1: i64) -> i64 {
    if object_map_get(&ut_obj_self, "tag") == 0 {
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1);
    }
    return object_map_get(&ut_obj_self, "missing method");
}

fn ut_obj_call72656164(ut_obj_self: UtObject) -> i64 {
    if object_map_get(&ut_obj_self, "tag") == 0 {
        return ut_obj_body0r72656164(ut_obj_self);
    }
    return object_map_get(&ut_obj_self, "missing method");
}

fn main() {
    let first = ut_obj_new436f756e746572(3);
    let second = ut_obj_new436f756e746572(7);
    ut_obj_call696e637265617365(first.clone(), 2);
    println!("{}", ut_obj_call72656164(first.clone()));
    println!("{}", ut_obj_call72656164(second.clone()));
}
