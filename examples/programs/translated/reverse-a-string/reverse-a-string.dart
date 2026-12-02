// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
List<String> ut_scalar_characters(String text) {
    return text.runes.map((scalar) => String.fromCharCode(scalar)).toList();
}

void main() {
    final input = "a😀é";
    var reversed = "";
    for (final scalar in ut_scalar_characters(input)) {
        reversed = "${scalar}${reversed}";
    }
    print(reversed);
}
