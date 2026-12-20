/* Print each command-line argument in order. */

#include "common_library.h"
#include <stdbool.h>
#include <stdio.h>

int main(int utNativeCount, char **utNativeArgs) {
    ut_set_process_arguments(utNativeCount, utNativeArgs);
    ut_file_lines arguments_list = process_arguments(false);
    for (int index = 0; index < ut_file_length(arguments_list); index++) {
        const char * argument = arguments_list[index];
        printf("%s\n", argument);
    }
}
