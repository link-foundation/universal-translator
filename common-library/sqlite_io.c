/* Line and Unicode scalar operations for SQLite scripts. Pass the script
 * via .read so the process input stream remains available to ut_read_line. */
#ifdef UT_SQLITE_PATHS
#ifndef _XOPEN_SOURCE
#define _XOPEN_SOURCE 700
#endif
#define _POSIX_C_SOURCE 200809L
#endif
#include <sqlite3ext.h>
#include <stdio.h>
#include <ctype.h>
#include <limits.h>
#include <stdlib.h>
#include <string.h>

SQLITE_EXTENSION_INIT1

static void read_line(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    (void)args;
    sqlite3_uint64 capacity = 256, used = 0;
    const sqlite3_uint64 limit = (sqlite3_uint64)sqlite3_limit(
        sqlite3_context_db_handle(ctx), SQLITE_LIMIT_LENGTH, -1);
    char *bytes = sqlite3_malloc64(capacity);
    if (!bytes) {
        sqlite3_result_error_nomem(ctx);
        return;
    }
    const int token = sqlite3_user_data(ctx) != NULL;
    int ch = getchar();
    if (token) while (ch != EOF && isspace(ch)) ch = getchar();
    for (; ch != EOF && !(token ? isspace(ch) : ch == '\n'); ch = getchar()) {
        if (used == limit) {
            sqlite3_free(bytes);
            sqlite3_result_error_toobig(ctx);
            return;
        }
        if (used == capacity) {
            capacity *= 2;
            char *grown = sqlite3_realloc64(bytes, capacity);
            if (!grown) {
                sqlite3_free(bytes);
                sqlite3_result_error_nomem(ctx);
                return;
            }
            bytes = grown;
        }
        bytes[used++] = (char)ch;
    }
    if (ferror(stdin)) {
        sqlite3_free(bytes);
        sqlite3_result_error(ctx, "cannot read stdin", -1);
        return;
    }
    if (ch == '\n' && used && bytes[used - 1] == '\r') --used;
    sqlite3_result_text64(ctx, bytes, used, sqlite3_free, SQLITE_UTF8);
}

/* Consume exactly one UTF-8 scalar. A zero byte is a character, while
 * the empty string marks EOF. Line reads share the same stdio cursor. */
static int utf8_width(int first) {
    if ((first >= 0x80 && first < 0xc2) || first > 0xf4) return 0;
    return first < 0x80 ? 1 : first < 0xe0 ? 2 : first < 0xf0 ? 3 : 4;
}

static int valid_continuation(int first, int index, int ch) {
    return ch >= 0x80 && ch <= 0xbf &&
        !(index == 1 && ((first == 0xe0 && ch < 0xa0) || (first == 0xed && ch >= 0xa0) ||
                         (first == 0xf0 && ch < 0x90) || (first == 0xf4 && ch >= 0x90)));
}

#ifdef UT_SQLITE_PATHS
#include "sqlite_paths.h"
#endif

static void read_character(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    (void)args;
    unsigned char bytes[4];
    int first = getchar();
    if (first == EOF) {
        if (ferror(stdin)) sqlite3_result_error(ctx, "cannot read stdin", -1);
        else sqlite3_result_text(ctx, "", 0, SQLITE_STATIC);
        return;
    }
    int width = utf8_width(first);
    if (!width) {
        sqlite3_result_error(ctx, "invalid UTF-8 character", -1);
        return;
    }
    bytes[0] = (unsigned char)first;
    for (int i = 1; i < width; ++i) {
        int ch = getchar();
        if (!valid_continuation(first, i, ch)) {
            sqlite3_result_error(ctx, "invalid or truncated UTF-8 character", -1);
            return;
        }
        bytes[i] = (unsigned char)ch;
    }
    sqlite3_result_text(ctx, (const char *)bytes, width, SQLITE_TRANSIENT);
}

/* Copy arbitrary bytes, including invalid UTF-8 and embedded zeroes. */
static void copy_stdin(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    (void)args;
    int ch;
    while ((ch = getchar()) != EOF && putchar(ch) != EOF) {}
    if (ferror(stdin) || ferror(stdout) || fflush(stdout))
        sqlite3_result_error(ctx, "stdio copy failed", -1);
}

/* Decimal formatted extraction saturates at the signed int bounds. */
static void read_integer(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    (void)args;
    int ch;
    do ch = getchar(); while (ch != EOF && isspace(ch));
    const int negative = ch == '-';
    if (negative || ch == '+') ch = getchar();
    sqlite3_int64 value = 0, limit = negative ? -(sqlite3_int64)INT_MIN : INT_MAX;
    while (ch >= '0' && ch <= '9') {
        value = value * 10 + ch - '0';
        if (value > limit) value = limit;
        ch = getchar();
    }
    if (ch != EOF) ungetc(ch, stdin);
    if (ferror(stdin)) sqlite3_result_error(ctx, "cannot read stdin", -1);
    else sqlite3_result_int64(ctx, negative ? -value : value);
}

/* Only the standalone process runner may terminate the SQLite shell. */
#ifdef UT_SQLITE_PROCESS
static void exit_process(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)ctx;
    (void)argc;
    exit(sqlite3_value_int(args[0]));
}
#endif

static void emit(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    const unsigned char *s = sqlite3_value_text(args[0]);
    size_t size = (size_t)sqlite3_value_bytes(args[0]);
    const int newline = sqlite3_user_data(ctx) == NULL;
    if (!s || fwrite(s, 1, size, stdout) != size ||
        (newline && putchar('\n') == EOF) || fflush(stdout)) {
        sqlite3_result_error(ctx, "cannot write stdout", -1);
        return;
    }
    sqlite3_result_null(ctx);
}

/* A format string or group_concat would lose embedded NULs or row order.
 * Append the byte-counted text of each typed interpolation part. */
static void join_parts(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    sqlite3_str *out = sqlite3_str_new(sqlite3_context_db_handle(ctx));
    for (int i = 0; i < argc; ++i) {
        const unsigned char *part = sqlite3_value_text(args[i]);
        if (!part) {
            sqlite3_free(sqlite3_str_finish(out));
            sqlite3_result_error(ctx, "invalid interpolation part", -1);
            return;
        }
        int size = sqlite3_value_bytes(args[i]);
        if (size) sqlite3_str_append(out, (const char *)part, size);
    }
    int error = sqlite3_str_errcode(out);
    int size = sqlite3_str_length(out);
    char *result = sqlite3_str_finish(out);
    if (error != SQLITE_OK) {
        sqlite3_free(result);
        sqlite3_result_error_code(ctx, error);
    } else if (!size) {
        sqlite3_free(result);
        sqlite3_result_text(ctx, "", 0, SQLITE_STATIC);
    } else {
        sqlite3_result_text(ctx, result, size, sqlite3_free);
    }
}

/* Division by a positive literal cannot overflow. C truncates toward zero,
 * so floor division needs one further step for a negative remainder. */
static void quotient(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    if (sqlite3_value_type(args[0]) != SQLITE_INTEGER ||
        sqlite3_value_type(args[1]) != SQLITE_INTEGER || sqlite3_value_int64(args[1]) <= 0) {
        sqlite3_result_error(ctx, "expected integers and a positive divisor", -1);
        return;
    }
    sqlite3_int64 n = sqlite3_value_int64(args[0]);
    sqlite3_int64 d = sqlite3_value_int64(args[1]);
    sqlite3_result_int64(ctx, n / d - (sqlite3_user_data(ctx) != NULL && n % d < 0));
}

/* SQLite length() and substr() stop at embedded zero. Use explicit UTF-8
 * lengths throughout. Scalar order is byte order for well-formed UTF-8. */
static void compare(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    const unsigned char *a = sqlite3_value_text(args[0]);
    const unsigned char *b = sqlite3_value_text(args[1]);
    if (!a || !b) {
        sqlite3_result_error(ctx, "invalid text comparison", -1);
        return;
    }
    int m = sqlite3_value_bytes(args[0]), n = sqlite3_value_bytes(args[1]);
    int order = memcmp(a, b, (size_t)(m < n ? m : n));
    if (!order) order = m - n;
    sqlite3_result_int(ctx, (order > 0) - (order < 0));
}

static void scalar(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    const unsigned char *s = sqlite3_value_text(args[0]);
    if (!s) {
        sqlite3_result_error(ctx, "invalid text", -1);
        return;
    }
    const int size = sqlite3_value_bytes(args[0]);
    if (argc == 3) {
        const sqlite3_int64 first = sqlite3_value_int64(args[1]);
        const sqlite3_int64 end = sqlite3_value_int64(args[2]);
        int start = 0, stop = 0;
        for (sqlite3_int64 n = 0; n < end && stop < size; ++n) {
            ++stop;
            while (stop < size && (s[stop] & 0xc0) == 0x80) ++stop;
            if (n < first) start = stop;
        }
        sqlite3_result_text(ctx, (const char *)s + start, stop - start, SQLITE_TRANSIENT);
        return;
    }
    const int utf16 = sqlite3_user_data(ctx) != NULL;
    const sqlite3_int64 at = argc == 2 ? sqlite3_value_int64(args[1]) : -1;
    sqlite3_int64 count = 0;
    for (int i = 0; i < size;) {
        int start = i++;
        while (i < size && (s[i] & 0xc0) == 0x80) ++i;
        if (count == at) {
            sqlite3_result_text(ctx, (const char *)s + start, i - start, SQLITE_TRANSIENT);
            return;
        }
        count += utf16 && i - start == 4 ? 2 : 1;
    }
    if (argc == 2) sqlite3_result_text(ctx, "", 0, SQLITE_STATIC);
    else sqlite3_result_int64(ctx, count);
}

#ifdef _WIN32
__declspec(dllexport)
#endif
int sqlite3_ut_io_init(sqlite3 *db, char **error, const sqlite3_api_routines *api) {
    SQLITE_EXTENSION_INIT2(api)
    (void)error;
    static int utf16, floor_mode;
    const int io = SQLITE_UTF8 | SQLITE_DIRECTONLY;
    const int pure = SQLITE_UTF8 | SQLITE_DETERMINISTIC | SQLITE_INNOCUOUS;
    int rc = sqlite3_create_function(db, "ut_read_line", 0, io, NULL, read_line, NULL, NULL);
#ifdef UT_SQLITE_PATHS
    if (rc == SQLITE_OK) rc = register_paths(db);
#endif
    static int token, fragment;
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_read_character", 0, io, NULL, read_character, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_copy_stdin", 0, io, NULL, copy_stdin, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_token", 0, io, &token, read_line, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_integer", 0, io, NULL, read_integer, NULL, NULL);
#ifdef UT_SQLITE_PROCESS
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_exit", 1, io, NULL, exit_process, NULL, NULL);
#endif
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_emit", 1, io, NULL, emit, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_write", 1, io, &fragment, emit, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_compare", 2, pure, NULL, compare, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_join", -1, pure, NULL, join_parts, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_integer_divide", 2, pure, NULL, quotient, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_floor_divide", 2, pure, &floor_mode, quotient, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_scalar_at", 2, pure, NULL, scalar, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_scalar_slice", 3, pure, NULL, scalar, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_scalar_length", 1, pure, NULL, scalar, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_utf16_length", 1, pure, &utf16, scalar, NULL, NULL);
    return rc;
}
