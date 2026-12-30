import std.stdio;
import common_library;

UtMap ut_obj_new537175617265(long side) {
    auto ut_obj_self = mapCreate();
    mapSet(ut_obj_self, "tag", 0);
    mapSet(ut_obj_self, ".side", side);
    return ut_obj_self;
}

long ut_obj_body0r61726561(UtMap ut_obj_self) {
    return mapGet(ut_obj_self, ".side") * mapGet(ut_obj_self, ".side");
}

UtMap ut_obj_new52656374616e676c65(long width, long height) {
    auto ut_obj_self = mapCreate();
    mapSet(ut_obj_self, "tag", 1);
    mapSet(ut_obj_self, ".width", width);
    mapSet(ut_obj_self, ".height", height);
    return ut_obj_self;
}

long ut_obj_body1r61726561(UtMap ut_obj_self) {
    return mapGet(ut_obj_self, ".width") * mapGet(ut_obj_self, ".height");
}

long ut_obj_call61726561(UtMap ut_obj_self) {
    if (mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r61726561(ut_obj_self);
    }
    if (mapGet(ut_obj_self, "tag") == 1) {
        return ut_obj_body1r61726561(ut_obj_self);
    }
    return mapGet(ut_obj_self, "missing method");
}

void showArea(UtMap shape) {
    writeln(ut_obj_call61726561(shape));
}

void main() {
    showArea(ut_obj_new537175617265(4));
    showArea(ut_obj_new52656374616e676c65(4, 5));
}
