// Universal Translator UTF-16 operation: ut_utf16_length
function ut_utf16_length(text) {
    var units = string_length(text);
    for (var i = 1; i <= string_byte_length(text); i++) {
        if (ord(string_char_at(text, i)) >= 240) {
            units++;
        }
    }
    return units;
}

// Find an absolute value and count the elements of an array and a string.
var signed_value = -4;
var items = [1, 2, 3];
var text = "a😀";
show_debug_message(abs(signed_value));
show_debug_message(array_length(items));
show_debug_message(ut_utf16_length(text));
