__attribute__((import_module("env"), import_name("print_integer")))
void print_integer(int);
__attribute__((import_module("env"), import_name("print_newline")))
void print_newline(void);

__attribute__((export_name("main")))
void run(void) {
    static int open[100];
    for (int pass = 1; pass <= 100; ++pass) {
        for (int door = pass - 1; door < 100; door += pass) {
            open[door] = !open[door];
        }
    }
    for (int door = 0; door < 100; ++door) {
        if (open[door]) {
            print_integer(door + 1);
            print_newline();
        }
    }
}
