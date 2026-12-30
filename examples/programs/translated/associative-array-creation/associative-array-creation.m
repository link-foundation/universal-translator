#import "CommonLibrary.h"
#import <stdio.h>

int main(void) {
    ut_collection colors = mapCreate();
    mapSet(colors, "blue", 2);
    mapSet(colors, "red", 1);
    mapSet(colors, "blue", 3);
    printf("%d\n", mapSize(colors));
    printf("%d\n", mapGet(colors, "blue"));
    return 0;
}
