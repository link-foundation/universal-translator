// Repeat a text a given number of times
String repeat(String text, int count) {
    var result = "";
    for (var index = 0; index < count; index++) {
        result = "${result}${text}";
    }
    return result;
}

void main() {
    print(repeat("ha", 5));
    print(repeat("*", 3));
}
