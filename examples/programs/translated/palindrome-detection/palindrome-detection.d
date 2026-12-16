// Check if a text reads the same in both directions

import std.stdio;

// Universal Translator Unicode scalar operation: ut_scalar_length
long ut_scalar_length(string text) {
    import std.utf;
    return cast(long) std.utf.count(text);
}

// Universal Translator Unicode scalar operation: ut_scalar_at
string ut_scalar_at(string text, long index) {
    import std.utf;
    long position = 0;
    foreach (dchar scalar; text) {
        if (position == index) return std.utf.toUTF8([scalar]);
        position++;
    }
    return "";
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
long ut_scalar_compare(string left, string right) {
    return left < right ? -1 : left > right ? 1 : 0;
}

string palindrome(string input) {
    long size = ut_scalar_length(input);
    for (long index = 0; index < size; index++) {
        string first = ut_scalar_at(input, index);
        string last = ut_scalar_at(input, size - index - 1);
        if (ut_scalar_compare(first, last) != 0) {
            return "no";
        }
    }
    return "yes";
}

void main() {
    writeln(palindrome("😀a😀"));
    writeln(palindrome("😀ab"));
    writeln(palindrome(""));
}
