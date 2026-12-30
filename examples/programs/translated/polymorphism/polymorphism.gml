function ut_obj_new537175617265(side) {
    var ut_obj_self = ut_map_create();
    ut_map_set(ut_obj_self, "tag", 0);
    ut_map_set(ut_obj_self, ".side", side);
    return ut_obj_self;
}

function ut_obj_body0r61726561(ut_obj_self) {
    return ut_map_get(ut_obj_self, ".side") * ut_map_get(ut_obj_self, ".side");
}

function ut_obj_new52656374616e676c65(width, height) {
    var ut_obj_self = ut_map_create();
    ut_map_set(ut_obj_self, "tag", 1);
    ut_map_set(ut_obj_self, ".width", width);
    ut_map_set(ut_obj_self, ".height", height);
    return ut_obj_self;
}

function ut_obj_body1r61726561(ut_obj_self) {
    return ut_map_get(ut_obj_self, ".width") * ut_map_get(ut_obj_self, ".height");
}

function ut_obj_call61726561(ut_obj_self) {
    if (ut_map_get(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r61726561(ut_obj_self);
    }
    if (ut_map_get(ut_obj_self, "tag") == 1) {
        return ut_obj_body1r61726561(ut_obj_self);
    }
    return ut_map_get(ut_obj_self, "missing method");
}

function show_area(shape) {
    show_debug_message(ut_obj_call61726561(shape));
}

show_area(ut_obj_new537175617265(4));
show_area(ut_obj_new52656374616e676c65(4, 5));
