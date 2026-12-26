#include "common_library.h"
#include <stdio.h>

int main(void) {
    ut_collection colors = map_create();
    map_set(colors, "red", 3);
    map_set(colors, "blue", 2);
    map_set(colors, "amber", 1);
    ut_file_lines keys = map_keys(colors);
    for (int index = 0; index < ut_file_length(keys); index++) {
        const char * key = keys[index];
        printf("%s %d\n", key, map_get(colors, key));
    }
}
