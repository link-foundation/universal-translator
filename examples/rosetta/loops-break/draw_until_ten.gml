// Universal Translator bounded random operation: ut_random_below2
randomize();
function ut_random_below2(limit) {
    if (limit < 1 || limit > 2147483647 || floor(limit) != limit) {
        return real("invalid bounded random draw");
    }
    var progress = environment_get_variable("UT_NATIVE_RANDOM_PROGRESS");
    if (!is_string(progress) || progress == "") {
        return irandom(limit - 1);
    }
    var file = file_text_open_read(progress);
    var position = string_length(file_text_read_string(file)) * 10 + 1;
    file_text_close(file);
    var tape = environment_get_variable("UT_NATIVE_RANDOM_VALUES");
    file = file_text_open_append(progress);
    if (real(environment_get_variable("UT_NATIVE_RANDOM_BOUND")) != limit) {
        file_text_write_string(file, "B");
        file_text_close(file);
        return real("random draw bound differs from fixture");
    }
    if (position > string_length(tape)) {
        file_text_write_string(file, "E");
        file_text_close(file);
        return real("random draw after fixture exhaustion");
    }
    file_text_write_string(file, "+");
    file_text_close(file);
    return real(string_copy(tape, position, 10));
}

while (true) {
    var chosen = ut_random_below2(20);
    show_debug_message(chosen);
    if (chosen == 10) {
        break;
    }
    show_debug_message(ut_random_below2(20));
}
