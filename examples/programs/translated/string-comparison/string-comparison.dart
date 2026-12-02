// Compare texts in Unicode scalar order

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

void main() {
    print(ut_scalar_compare("😀", ""));
    print(ut_scalar_compare("cat", "catalog"));
    print(ut_scalar_compare("café", "café"));
    print(ut_scalar_compare("é", "é"));
}
