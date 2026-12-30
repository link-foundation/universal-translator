/* Print each line of a UTF-8 file. */

#import "CommonLibrary.h"

int main(void) {
    ut_file_lines lines = readFileLines("input.txt");
    for (int index = 0; index < ut_file_length(lines); index++) {
        const char * line = lines[index];
        printLine(line);
    }
    return 0;
}
