// Extract a range by scalar position

// Universal Translator Unicode scalar operation: ut_scalar_slice
function ut_scalar_slice(text, first, last) {
    var start = 0;
    var position = 0;
    var size = string_byte_length(text);
    for (var i = 1; i <= size; i++) {
        var octet = ord(string_char_at(text, i));
        if (octet < 128 || octet >= 192) {
            if (position >= last) {
                if (start > 0) return string_copy(text, start, i - start);
                return "";
            }
            if (position >= first && start == 0) start = i;
            position++;
        }
    }
    if (start > 0) return string_copy(text, start, size + 1 - start);
    return "";
}

var input = "a😀éz";
show_debug_message(ut_scalar_slice(input, 1, 4));
show_debug_message(ut_scalar_slice(input, -2, 2));
show_debug_message(ut_scalar_slice(input, 4, 2));
