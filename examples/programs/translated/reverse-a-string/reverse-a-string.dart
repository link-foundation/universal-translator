// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
List<String> ut_scalar_characters(String text) {
    return text.runes.map((scalar) => String.fromCharCode(scalar)).toList();
}

void main() {
    final input = "a😀é";
    var reversed = "";
    final characters = ut_scalar_characters(input);
    for (final scalar in characters) {
        reversed = "${scalar}${reversed}";
    }
    print(reversed);
}
