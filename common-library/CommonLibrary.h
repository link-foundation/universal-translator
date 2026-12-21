/* Standard output and binary files for Objective-C. */
#import "common_library.h"

static inline ut_file_bytes readFileBytes(const char *path) {
    return read_file_bytes(path);
}

static inline void writeFileBytes(const char *path, const ut_file_element *values) {
    write_file_bytes(path, values);
}

static inline const char *readLine(void) { return read_line(); }

static inline void printLine(const char *text) { print_line(text); }

static inline void writeText(const char *text) { write_text(text); }

static inline void writeInteger(long long integer) { printf("%lld", integer); }

static inline void endLine(void) { printf("\n"); }
