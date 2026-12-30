/* Copy the entire input file to a new file without changing its bytes. */

#import "CommonLibrary.h"

int main(void) {
    const char * contents = readFile("input.txt");
    writeFile("output.txt", contents);
    return 0;
}
