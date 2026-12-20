/* Copy the entire input file to a new file without changing its bytes. */

#include "common_library.h"

int main(void) {
    const char * contents = read_file("input.txt");
    write_file("output.txt", contents);
}
