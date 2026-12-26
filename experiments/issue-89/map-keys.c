#include "common_library.h"
#include <assert.h>

int main(void) {
    const char *zero = read_file("nul");
    ut_collection items = map_create();
    ut_file_lines keys;
    map_set(items, "a", 1);
    map_set(items, zero, 2);
    map_set(items, "", 3);
    map_set(items, "\xff" "a", 4);
    map_set(items, "á", 5);
    keys = map_keys(items);
    map_set(items, "0", 6);
    assert(strcmp(keys[0], "") == 0);
    assert(strcmp(keys[1], zero) == 0);
    assert(strcmp(keys[2], "\xff" "a") == 0);
    assert(strcmp(keys[3], "a") == 0);
    assert(strcmp(keys[4], "á") == 0);
}
