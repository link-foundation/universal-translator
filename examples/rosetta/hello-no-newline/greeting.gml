var destination = file_text_open_append("/dev/stdout");
if (destination >= 0) {
    file_text_write_string(destination, "Goodbye, World!");
    file_text_close(destination);
}
