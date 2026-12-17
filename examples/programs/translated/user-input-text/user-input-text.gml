// Read and print one line supplied on standard input.

// Universal Translator I/O operation: ut_read_line
global.ut_read_line_stream = file_text_open_read("/dev/stdin");
function ut_read_line() {
    var stream = global.ut_read_line_stream;
    if (stream < 0) {
        return real("cannot open stdin");
    }
    var row = file_text_readln(stream);
    var size = string_byte_length(row);
    if (!file_text_eof(stream) && size > 0 && ord(string_char_at(row, size)) == 13) {
        return string_copy(row, 1, size - 1);
    }
    return row;
}

var line = ut_read_line();
show_debug_message(line);
