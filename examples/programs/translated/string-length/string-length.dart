// Count the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_length
int ut_scalar_length(String text) => text.runes.length;

void main() {
    final input = "a😀é";
    print(ut_scalar_length(input));
    print(ut_scalar_length(""));
}
