/* Standard output and binary files for Objective-C. */
#import "common_library.h"

static inline ut_file_bytes readFileBytes(const char *path) {
    return read_file_bytes(path);
}

static inline void writeFileBytes(const char *path, const int *values) {
    write_file_bytes(path, values);
}

static inline void printLine(const char *text) { printf("%s\n", text); }

static inline void writeText(const char *text) { printf("%s", text); }

static inline void writeInteger(long long integer) { printf("%lld", integer); }

static inline void endLine(void) { printf("\n"); }
