#import "CommonLibrary.h"
#import <stdio.h>

int main(void) {
    ut_collection colors = mapCreate();
    mapSet(colors, "red", 3);
    mapSet(colors, "blue", 2);
    mapSet(colors, "amber", 1);
    ut_file_lines keys = mapKeys(colors);
    for (int index = 0; index < ut_file_length(keys); index++) {
        const char * key = keys[index];
        printf("%s %d\n", key, mapGet(colors, key));
    }
    return 0;
}
