// Extract a range by scalar position

// Universal Translator Unicode scalar operation: ut_scalar_slice
String ut_scalar_slice(String text, int start, int end) {
    final first = start < 0 ? 0 : start;
    if (end <= first) return '';
    return String.fromCharCodes(text.runes.skip(first).take(end - first));
}

void main() {
    final input = "a😀éz";
    print(ut_scalar_slice(input, 1, 4));
    print(ut_scalar_slice(input, -2, 2));
    print(ut_scalar_slice(input, 4, 2));
}
