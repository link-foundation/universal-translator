// Repeat a text a given number of times
function repeat_(text, count) {
    var result = "";
    for (var index = 0; index < count; index++) {
        result = $"{result}{text}";
    }
    return result;
}

show_debug_message(repeat_("ha", 5));
show_debug_message(repeat_("*", 3));
