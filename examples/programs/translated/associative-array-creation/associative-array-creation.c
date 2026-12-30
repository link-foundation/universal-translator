#include "common_library.h"
#include <stdio.h>

int main(void) {
    ut_collection colors = map_create();
    map_set(colors, "blue", 2);
    map_set(colors, "red", 1);
    map_set(colors, "blue", 3);
    printf("%d\n", map_size(colors));
    printf("%d\n", map_get(colors, "blue"));
}
