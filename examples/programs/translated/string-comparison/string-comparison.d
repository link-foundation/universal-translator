// Compare texts in Unicode scalar order

import std.stdio;

// Universal Translator Unicode scalar operation: ut_scalar_compare
long ut_scalar_compare(string left, string right) {
    return left < right ? -1 : left > right ? 1 : 0;
}

void main() {
    writeln(ut_scalar_compare("😀", ""));
    writeln(ut_scalar_compare("cat", "catalog"));
    writeln(ut_scalar_compare("café", "café"));
    writeln(ut_scalar_compare("é", "é"));
}
