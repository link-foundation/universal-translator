#include "common_library.hpp"
#include <iostream>

UtMap ut_obj_new436f756e746572(int value) {
    auto ut_obj_self = map_create();
    map_set(ut_obj_self, "tag", 0);
    map_set(ut_obj_self, ".value", value);
    return ut_obj_self;
}

int ut_obj_body0v696e637265617365(UtMap ut_obj_self, int amount) {
    map_set(ut_obj_self, ".value", (map_get(ut_obj_self, ".value") + amount));
    return 0;
}

int ut_obj_body0r72656164(UtMap ut_obj_self) {
    return map_get(ut_obj_self, ".value");
}

int ut_obj_call696e637265617365(UtMap ut_obj_self, int ut_obj_arg1) {
    if (map_get(ut_obj_self, "tag") == 0) {
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1);
    }
    return map_get(ut_obj_self, "missing method");
}

int ut_obj_call72656164(UtMap ut_obj_self) {
    if (map_get(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r72656164(ut_obj_self);
    }
    return map_get(ut_obj_self, "missing method");
}

int main() {
    UtMap first = ut_obj_new436f756e746572(3);
    UtMap second = ut_obj_new436f756e746572(7);
    ut_obj_call696e637265617365(first, 2);
    std::cout << ut_obj_call72656164(first) << std::endl;
    std::cout << ut_obj_call72656164(second) << std::endl;
}
