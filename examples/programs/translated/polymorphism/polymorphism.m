#import "CommonLibrary.h"
#import <stdio.h>

ut_collection ut_obj_new537175617265(int side) {
    ut_collection ut_obj_self = mapCreate();
    mapSet(ut_obj_self, "tag", 0);
    mapSet(ut_obj_self, ".side", side);
    return ut_obj_self;
}

int ut_obj_body0r61726561(ut_collection ut_obj_self) {
    return mapGet(ut_obj_self, ".side") * mapGet(ut_obj_self, ".side");
}

ut_collection ut_obj_new52656374616e676c65(int width, int height) {
    ut_collection ut_obj_self = mapCreate();
    mapSet(ut_obj_self, "tag", 1);
    mapSet(ut_obj_self, ".width", width);
    mapSet(ut_obj_self, ".height", height);
    return ut_obj_self;
}

int ut_obj_body1r61726561(ut_collection ut_obj_self) {
    return mapGet(ut_obj_self, ".width") * mapGet(ut_obj_self, ".height");
}

int ut_obj_call61726561(ut_collection ut_obj_self) {
    if (mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r61726561(ut_obj_self);
    }
    if (mapGet(ut_obj_self, "tag") == 1) {
        return ut_obj_body1r61726561(ut_obj_self);
    }
    return mapGet(ut_obj_self, "missing method");
}

void showArea(ut_collection shape) {
    printf("%d\n", ut_obj_call61726561(shape));
}

int main(void) {
    showArea(ut_obj_new537175617265(4));
    showArea(ut_obj_new52656374616e676c65(4, 5));
    return 0;
}
