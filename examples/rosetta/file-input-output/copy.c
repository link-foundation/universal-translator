__attribute__((import_module("env"), import_name("text_value")))
long long text_value(const char *text, int length);

__attribute__((import_module("env"), import_name("read_file_bytes")))
long long read_file_bytes(long long path);

__attribute__((import_module("env"), import_name("write_file_bytes")))
long long write_file_bytes(long long path, long long contents);

__attribute__((export_name("main")))
void copy_file(void) {
    const long long input = text_value("input.txt", 9);
    const long long contents = read_file_bytes(input);
    write_file_bytes(text_value("output.txt", 10), contents);
}
