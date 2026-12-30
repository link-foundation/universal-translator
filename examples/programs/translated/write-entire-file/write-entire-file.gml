// Copy the entire input file to a new file without changing its bytes.

// Universal Translator I/O operation: ut_read_file
function ut_read_file(path) {
    var handle = buffer_load(path);
    if (handle < 0) {
        return real("cannot read file");
    }
    var contents = buffer_read(handle, buffer_text);
    buffer_delete(handle);
    return contents;
}

// Universal Translator I/O operation: ut_write_file
function ut_write_file(path, contents) {
    var handle = buffer_create(1, buffer_grow, 1);
    buffer_write(handle, buffer_text, contents);
    buffer_save_ext(handle, path, 0, buffer_tell(handle));
    buffer_delete(handle);
}

var contents = ut_read_file("input.txt");
ut_write_file("output.txt", contents);
