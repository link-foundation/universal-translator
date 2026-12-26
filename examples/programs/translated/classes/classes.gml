function ut_obj_new436f756e746572(value) {
    var ut_obj_self = ut_map_create();
    ut_map_set(ut_obj_self, "tag", 0);
    ut_map_set(ut_obj_self, ".value", value);
    return ut_obj_self;
}

function ut_obj_body0v696e637265617365(ut_obj_self, amount) {
    ut_map_set(ut_obj_self, ".value", (ut_map_get(ut_obj_self, ".value") + amount));
    return 0;
}

function ut_obj_body0r72656164(ut_obj_self) {
    return ut_map_get(ut_obj_self, ".value");
}

function ut_obj_call696e637265617365(ut_obj_self, ut_obj_arg1) {
    if (ut_map_get(ut_obj_self, "tag") == 0) {
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1);
    }
    return ut_map_get(ut_obj_self, "missing method");
}

function ut_obj_call72656164(ut_obj_self) {
    if (ut_map_get(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r72656164(ut_obj_self);
    }
    return ut_map_get(ut_obj_self, "missing method");
}

var first = ut_obj_new436f756e746572(3);
var second = ut_obj_new436f756e746572(7);
ut_obj_call696e637265617365(first, 2);
show_debug_message(ut_obj_call72656164(first));
show_debug_message(ut_obj_call72656164(second));
