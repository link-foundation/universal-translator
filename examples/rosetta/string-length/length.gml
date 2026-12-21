function report(sample) {
    show_debug_message(string_length(sample));
    show_debug_message(string_byte_length(sample));
}

report("møøse");
report("😀😀😀😀😀😀😀");
report("J̲o̲s̲é̲");
report("");
