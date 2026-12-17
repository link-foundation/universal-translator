// Compare texts in Unicode scalar order

// Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare(lhs, rhs) {
    var a = string_byte_length(lhs);
    var b = string_byte_length(rhs);
    for (var i = 1; i <= a && i <= b; i++) {
        var difference = ord(string_char_at(lhs, i)) - ord(string_char_at(rhs, i));
        if (difference != 0) {
            return sign(difference);
        }
    }
    return sign(a - b);
}

show_debug_message(ut_scalar_compare("😀", ""));
show_debug_message(ut_scalar_compare("cat", "catalog"));
show_debug_message(ut_scalar_compare("café", "café"));
show_debug_message(ut_scalar_compare("é", "é"));
