// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
function ut_scalar_characters(text) {
    var result = array_create(0);
    var size = string_byte_length(text);
    var start = 1;
    for (var i = 2; i <= size; i++) {
        var octet = ord(string_char_at(text, i));
        if (octet < 128 || octet >= 192) {
            result[array_length(result)] = string_copy(text, start, i - start);
            start = i;
        }
    }
    if (size > 0) {
        result[array_length(result)] = string_copy(text, start, size - start + 1);
    }
    return result;
}

var input = "a😀é";
var reversed = "";
var characters = ut_scalar_characters(input);
for (var index = 0; index < array_length(characters); index += 1) {
    var scalar = characters[index];
    reversed = scalar + reversed;
}
show_debug_message(reversed);
