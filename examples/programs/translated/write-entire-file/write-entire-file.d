// Copy the entire input file to a new file without changing its bytes.

import std.stdio;
import common_library;

void main() {
    string contents = readFile("input.txt");
    writeFile("output.txt", contents);
}
