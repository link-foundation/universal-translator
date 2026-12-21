// Count the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text) {
    return string_length(text);
}

var input = "a😀é";
show_debug_message(ut_scalar_length(input));
show_debug_message(ut_scalar_length(""));
