// Print each line of a UTF-8 file.

// Universal Translator I/O operation: ut_read_file_lines
function ut_read_file_lines(path) {
    var handle = buffer_load(path);
    if (handle < 0) {
        return real("cannot read file");
    }
    var size = buffer_get_size(handle);
    var lines = array_create(0);
    var row = 0;
    var current = "";
    for (var i = 0; i < size; i++) {
        var octet = buffer_peek(handle, i, buffer_u8);
        if (octet == 10) {
            lines[row] = current;
            row++;
            current = "";
        } else if (octet == 13 && i + 1 < size) {
            if (buffer_peek(handle, i + 1, buffer_u8) != 10) current += chr(octet);
        } else {
            current += chr(octet);
        }
    }
    if (current != "") lines[row] = current;
    buffer_delete(handle);
    return lines;
}

var lines = ut_read_file_lines("input.txt");
for (var index = 0; index < array_length(lines); index += 1) {
    var line = lines[index];
    show_debug_message(line);
}
