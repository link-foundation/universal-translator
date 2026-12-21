// Extract a range by scalar position

import std.stdio;

// Universal Translator Unicode scalar operation: ut_scalar_slice
string ut_scalar_slice(string text, long first, long last) {
    long position = 0;
    size_t begin = text.length;
    foreach (i, octet; text) {
        if ((octet & 192) == 128) continue;
        if (position >= last) return begin < i ? text[begin .. i] : "";
        if (position >= first && begin == text.length) begin = i;
        position++;
    }
    return text[begin .. $];
}

void main() {
    string input = "a😀éz";
    writeln(ut_scalar_slice(input, 1, 4));
    writeln(ut_scalar_slice(input, -2, 2));
    writeln(ut_scalar_slice(input, 4, 2));
}
