/* Read and print one line supplied on standard input. */

#include "common_library.h"

int main(void) {
    const char * line = read_line();
    print_line(line);
}
