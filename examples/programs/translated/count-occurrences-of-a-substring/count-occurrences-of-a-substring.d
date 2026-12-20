// Count non-overlapping occurrences of a substring

import std.stdio;

// Universal Translator Unicode scalar operation: ut_scalar_length
long ut_scalar_length(string text) {
    import std.utf;
    return cast(long) std.utf.count(text);
}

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

// Universal Translator Unicode scalar operation: ut_scalar_compare
long ut_scalar_compare(string left, string right) {
    return left < right ? -1 : left > right ? 1 : 0;
}

long occurrences(string haystack, string needle) {
    long width = ut_scalar_length(needle);
    if (width == 0) {
        return 0;
    }
    long count = 0;
    long index = 0;
    long size = ut_scalar_length(haystack);
    while (index + width <= size) {
        if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0) {
            count += 1;
            index += width;
        } else {
            index += 1;
        }
    }
    return count;
}

void main() {
    writeln(occurrences("😀a😀a😀", "😀a"));
    writeln(occurrences("aaaaa", "aa"));
    writeln(occurrences("😀", ""));
}
