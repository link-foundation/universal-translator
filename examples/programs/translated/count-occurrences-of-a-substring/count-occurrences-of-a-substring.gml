// Count non-overlapping occurrences of a substring

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text) {
    return string_length(text);
}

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

function occurrences(haystack, needle) {
    var width = ut_scalar_length(needle);
    if (width == 0) {
        return 0;
    }
    var count = 0;
    var index = 0;
    var size = ut_scalar_length(haystack);
    while (index + width <= size) {
        if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0) {
            count += 1;
            index += width;
        } else {
            index += 1;
        }
    }
    return count;
}

show_debug_message(occurrences("😀a😀a😀", "😀a"));
show_debug_message(occurrences("aaaaa", "aa"));
show_debug_message(occurrences("😀", ""));
