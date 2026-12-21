/* Print each line of a UTF-8 file. */

#include "common_library.h"

int main(void) {
    ut_file_lines lines = read_file_lines("input.txt");
    for (int index = 0; index < ut_file_length(lines); index++) {
        const char * line = lines[index];
        print_line(line);
    }
}
