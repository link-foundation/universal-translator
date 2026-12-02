// Count non-overlapping occurrences of a substring

// Universal Translator Unicode scalar operation: ut_scalar_length
int ut_scalar_length(String text) => text.runes.length;

// Universal Translator Unicode scalar operation: ut_scalar_slice
String ut_scalar_slice(String text, int start, int end) {
    final first = start < 0 ? 0 : start;
    if (end <= first) return '';
    return String.fromCharCodes(text.runes.skip(first).take(end - first));
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
int ut_scalar_compare(String left, String right) {
    final a = left.runes.iterator;
    final b = right.runes.iterator;
    while (true) {
        final hasA = a.moveNext();
        final hasB = b.moveNext();
        if (!hasA || !hasB) return hasA == hasB ? 0 : hasA ? 1 : -1;
        final order = a.current.compareTo(b.current);
        if (order != 0) return order;
    }
}

int occurrences(String haystack, String needle) {
    final width = ut_scalar_length(needle);
    if (width == 0) {
        return 0;
    }
    var count = 0;
    var index = 0;
    final size = ut_scalar_length(haystack);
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
    print(occurrences("😀a😀a😀", "😀a"));
    print(occurrences("aaaaa", "aa"));
    print(occurrences("😀", ""));
}
