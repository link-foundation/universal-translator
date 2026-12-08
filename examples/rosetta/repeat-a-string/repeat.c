__attribute__((import_module("env"), import_name("print_text")))
void print_text(const char *, unsigned);
__attribute__((import_module("env"), import_name("print_newline")))
void print_newline(void);

static void print_repeated(const char *text, unsigned length, unsigned count) {
    if (length == 0 || count == 0) {
        print_newline();
        return;
    }
    char result[length * count];
    for (unsigned copy = 0; copy < count; ++copy) {
        for (unsigned index = 0; index < length; ++index) {
            result[copy * length + index] = text[index];
        }
    }
    print_text(result, length * count);
    print_newline();
}

__attribute__((export_name("main")))
void run(void) {
    print_repeated("ha", 2, 5);
    print_repeated("*", 1, 3);
}
