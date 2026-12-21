// Print each line of a UTF-8 file.

import 'common_library.dart';

void main() {
    final lines = readFileLines("input.txt");
    for (final line in lines) {
        print(line);
    }
}
