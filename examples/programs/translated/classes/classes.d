import std.stdio;
import common_library;

UtMap ut_obj_new436f756e746572(long value) {
    auto ut_obj_self = mapCreate();
    mapSet(ut_obj_self, "tag", 0);
    mapSet(ut_obj_self, ".value", value);
    return ut_obj_self;
}

long ut_obj_body0v696e637265617365(UtMap ut_obj_self, long amount) {
    mapSet(ut_obj_self, ".value", (mapGet(ut_obj_self, ".value") + amount));
    return 0;
}

long ut_obj_body0r72656164(UtMap ut_obj_self) {
    return mapGet(ut_obj_self, ".value");
}

long ut_obj_call696e637265617365(UtMap ut_obj_self, long ut_obj_arg1) {
    if (mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1);
    }
    return mapGet(ut_obj_self, "missing method");
}

long ut_obj_call72656164(UtMap ut_obj_self) {
    if (mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r72656164(ut_obj_self);
    }
    return mapGet(ut_obj_self, "missing method");
}

void main() {
    UtMap first = ut_obj_new436f756e746572(3);
    UtMap second = ut_obj_new436f756e746572(7);
    ut_obj_call696e637265617365(first, 2);
    writeln(ut_obj_call72656164(first));
    writeln(ut_obj_call72656164(second));
}
