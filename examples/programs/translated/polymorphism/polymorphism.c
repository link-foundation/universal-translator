#include "common_library.h"
#include <stdio.h>

ut_collection ut_obj_new537175617265(int side) {
    ut_collection ut_obj_self = map_create();
    map_set(ut_obj_self, "tag", 0);
    map_set(ut_obj_self, ".side", side);
    return ut_obj_self;
}

int ut_obj_body0r61726561(ut_collection ut_obj_self) {
    return map_get(ut_obj_self, ".side") * map_get(ut_obj_self, ".side");
}

ut_collection ut_obj_new52656374616e676c65(int width, int height) {
    ut_collection ut_obj_self = map_create();
    map_set(ut_obj_self, "tag", 1);
    map_set(ut_obj_self, ".width", width);
    map_set(ut_obj_self, ".height", height);
    return ut_obj_self;
}

int ut_obj_body1r61726561(ut_collection ut_obj_self) {
    return map_get(ut_obj_self, ".width") * map_get(ut_obj_self, ".height");
}

int ut_obj_call61726561(ut_collection ut_obj_self) {
    if (map_get(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r61726561(ut_obj_self);
    }
    if (map_get(ut_obj_self, "tag") == 1) {
        return ut_obj_body1r61726561(ut_obj_self);
    }
    return map_get(ut_obj_self, "missing method");
}

void show_area(ut_collection shape) {
    printf("%d\n", ut_obj_call61726561(shape));
}

int main(void) {
    show_area(ut_obj_new537175617265(4));
    show_area(ut_obj_new52656374616e676c65(4, 5));
}
