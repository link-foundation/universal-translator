/* Line and Unicode scalar operations for SQLite scripts. Pass the script
 * via .read so the process input stream remains available to ut_read_line. */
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
    if (!s || fwrite(s, 1, size, stdout) != size || putchar('\n') == EOF || fflush(stdout)) {
        sqlite3_result_error(ctx, "cannot write stdout", -1);
        return;
    }
    sqlite3_result_null(ctx);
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
    static int utf16;
    const int io = SQLITE_UTF8 | SQLITE_DIRECTONLY;
    const int pure = SQLITE_UTF8 | SQLITE_DETERMINISTIC | SQLITE_INNOCUOUS;
    int rc = sqlite3_create_function(db, "ut_read_line", 0, io, NULL, read_line, NULL, NULL);
    static int token;
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_copy_stdin", 0, io, NULL, copy_stdin, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_token", 0, io, &token, read_line, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_integer", 0, io, NULL, read_integer, NULL, NULL);
#ifdef UT_SQLITE_PROCESS
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_exit", 1, io, NULL, exit_process, NULL, NULL);
#endif
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_emit", 1, io, NULL, emit, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_compare", 2, pure, NULL, compare, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_scalar_at", 2, pure, NULL, scalar, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_scalar_slice", 3, pure, NULL, scalar, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_scalar_length", 1, pure, NULL, scalar, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_utf16_length", 1, pure, &utf16, scalar, NULL, NULL);
    return rc;
}
