/* Print each command-line argument in order. */

#import <stdio.h>

#include <objpak.h>

id UtObjpakSet(int count, char **values, int includeProgram) {
    id arguments = [OrdCltn new];
    int index = 0;
    if (!includeProgram) index = 1;
    while (index < count) {
        [arguments add:[String str:values[index]]];
        index++;
    }
    return arguments;
}

int main(int utNativeCount, char **utNativeArgs) {
    id argumentsList = UtObjpakSet(utNativeCount, utNativeArgs, 0);
    [argumentsList do:{ :argument |
        printf("%s\n", [argument str]);
    }];
    return 0;
}
