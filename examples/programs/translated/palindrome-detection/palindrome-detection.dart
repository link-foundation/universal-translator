// Check if a text reads the same in both directions

// Universal Translator Unicode scalar operation: ut_scalar_length
int ut_scalar_length(String text) => text.runes.length;

// Universal Translator Unicode scalar operation: ut_scalar_at
String ut_scalar_at(String text, int index) {
    if (index < 0) return '';
    final tail = text.runes.skip(index);
    return tail.isEmpty ? '' : String.fromCharCode(tail.first);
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

String palindrome(String input) {
    final size = ut_scalar_length(input);
    for (var index = 0; index < size; index++) {
        final first = ut_scalar_at(input, index);
        final last = ut_scalar_at(input, size - index - 1);
        if (ut_scalar_compare(first, last) != 0) {
            return "no";
        }
    }
    return "yes";
}

void main() {
    print(palindrome("😀a😀"));
    print(palindrome("😀ab"));
    print(palindrome(""));
}
