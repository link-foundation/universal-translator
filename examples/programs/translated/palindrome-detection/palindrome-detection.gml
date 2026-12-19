// Check if a text reads the same in both directions

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text) {
    return string_length(text);
}

// Universal Translator Unicode scalar operation: ut_scalar_at
function ut_scalar_at(text, index) {
    var start = 0;
    var size = string_byte_length(text);
    for (var i = 1; i <= size; i++) {
        var octet = ord(string_char_at(text, i));
        if (octet < 128 || octet >= 192) {
            if (start > 0) {
                return string_copy(text, start, i - start);
            }
            if (index == 0) {
                start = i;
            }
            index--;
        }
    }
    if (start > 0) {
        return string_copy(text, start, size + 1 - start);
    }
    return "";
}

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

function palindrome(input) {
    var size = ut_scalar_length(input);
    for (var index = 0; index < size; index += 1) {
        var first = ut_scalar_at(input, index);
        var last = ut_scalar_at(input, size - index - 1);
        if (ut_scalar_compare(first, last) != 0) {
            return "no";
        }
    }
    return "yes";
}

show_debug_message(palindrome("😀a😀"));
show_debug_message(palindrome("😀ab"));
show_debug_message(palindrome(""));
