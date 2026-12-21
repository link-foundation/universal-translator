// Copy the entire input file to a new file without changing its bytes.

import 'common_library.dart';

void main() {
    final contents = readFile("input.txt");
    writeFile("output.txt", contents);
}
