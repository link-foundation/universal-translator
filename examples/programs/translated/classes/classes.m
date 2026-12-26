#import "CommonLibrary.h"
#import <stdio.h>

ut_collection ut_obj_new436f756e746572(int value) {
    ut_collection ut_obj_self = mapCreate();
    mapSet(ut_obj_self, "tag", 0);
    mapSet(ut_obj_self, ".value", value);
    return ut_obj_self;
}

int ut_obj_body0v696e637265617365(ut_collection ut_obj_self, int amount) {
    mapSet(ut_obj_self, ".value", (mapGet(ut_obj_self, ".value") + amount));
    return 0;
}

int ut_obj_body0r72656164(ut_collection ut_obj_self) {
    return mapGet(ut_obj_self, ".value");
}

int ut_obj_call696e637265617365(ut_collection ut_obj_self, int ut_obj_arg1) {
    if (mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1);
    }
    return mapGet(ut_obj_self, "missing method");
}

int ut_obj_call72656164(ut_collection ut_obj_self) {
    if (mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r72656164(ut_obj_self);
    }
    return mapGet(ut_obj_self, "missing method");
}

int main(void) {
    ut_collection first = ut_obj_new436f756e746572(3);
    ut_collection second = ut_obj_new436f756e746572(7);
    ut_obj_call696e637265617365(first, 2);
    printf("%d\n", ut_obj_call72656164(first));
    printf("%d\n", ut_obj_call72656164(second));
    return 0;
}
