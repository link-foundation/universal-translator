/* POSIX filesystem operations for the SQLite stream extension. Only build
 * these for scripts that use them. Keep all callbacks SQLITE_DIRECTONLY. */
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>

enum path_operation {
    IS_FILE, IS_DIRECTORY, IS_SYMLINK, FILE_SIZE, LIST_DIRECTORY, READ_FILE_LINES,
    WRITE_FILE, APPEND_FILE, MAKE_DIRECTORY, REMOVE_FILE, REMOVE_DIRECTORY, RENAME_PATH, REAL_PATH,
    TRY_TRUNCATE_FILE, READ_FILE
};

static const char *path_argument(sqlite3_context *ctx, sqlite3_value *value) {
    const char *path = (const char *)sqlite3_value_text(value);
    if (!path || strlen(path) != (size_t)sqlite3_value_bytes(value)) {
        sqlite3_result_error(ctx, "expected a path without NUL", -1);
        return NULL;
    }
    return path;
}

static int include_entry(const struct dirent *entry) {
    return strcmp(entry->d_name, ".") && strcmp(entry->d_name, "..");
}

/* UTF-8 byte order agrees with Unicode scalar order, independently of locale. */
static int compare_entries(const struct dirent **a, const struct dirent **b) {
    return strcmp((*a)->d_name, (*b)->d_name);
}

static void append_scalar(sqlite3_str *json, const unsigned char *bytes, int width) {
    switch (*bytes) {
    case '"': sqlite3_str_appendall(json, "\\\""); break;
    case '\\': sqlite3_str_appendall(json, "\\\\"); break;
    case '\b': sqlite3_str_appendall(json, "\\b"); break;
    case '\f': sqlite3_str_appendall(json, "\\f"); break;
    case '\n': sqlite3_str_appendall(json, "\\n"); break;
    case '\r': sqlite3_str_appendall(json, "\\r"); break;
    case '\t': sqlite3_str_appendall(json, "\\t"); break;
    default:
        if (*bytes < 32) sqlite3_str_appendf(json, "\\u%04x", (unsigned)*bytes);
        else sqlite3_str_append(json, (const char *)bytes, width);
    }
}

static int path_scalar_width(const unsigned char *name) {
    int width = utf8_width(*name);
    for (int i = 1; i < width; ++i) {
        if (!valid_continuation(*name, i, name[i])) return 0;
    }
    return width;
}

static int append_name(sqlite3_str *json, const unsigned char *name) {
    sqlite3_str_appendchar(json, 1, '"');
    while (*name) {
        int width = path_scalar_width(name);
        if (!width) return 0;
        append_scalar(json, name, width);
        name += width;
    }
    sqlite3_str_appendchar(json, 1, '"');
    return 1;
}

static void finish_text(sqlite3_context *ctx, sqlite3_str *out, const char *error) {
    int length = sqlite3_str_length(out);
    int rc = sqlite3_str_errcode(out);
    char *result = sqlite3_str_finish(out);
    if (error || rc != SQLITE_OK) {
        sqlite3_free(result);
        if (error) sqlite3_result_error(ctx, error, -1);
        else sqlite3_result_error_code(ctx, rc);
    } else if (!result) sqlite3_result_text(ctx, "", 0, SQLITE_STATIC);
    else sqlite3_result_text(ctx, result, length, sqlite3_free);
}

/* Serialize one UTF-8 scalar at a time. Only consume a CR when followed
 * by LF. Opening a record on its first byte preserves blank lines without
 * inventing an extra record for a final newline or an empty file. */
static void read_text(sqlite3_context *ctx, const char *path, int lines) {
    FILE *file = fopen(path, "rb");
    if (!file) {
        sqlite3_result_error(ctx, strerror(errno), -1);
        return;
    }
    sqlite3_str *out = sqlite3_str_new(sqlite3_context_db_handle(ctx));
    if (lines) sqlite3_str_appendchar(out, 1, '[');
    const char *error = NULL;
    int line = 0, cr = 0, ch;
    while (sqlite3_str_errcode(out) == SQLITE_OK && (ch = fgetc(file)) != EOF) {
        unsigned char bytes[4] = {(unsigned char)ch};
        int width = utf8_width(ch);
        for (int i = 1; i < width; ++i) {
            int next = fgetc(file);
            if (!valid_continuation(ch, i, next)) {
                width = 0;
                break;
            }
            bytes[i] = (unsigned char)next;
        }
        if (!width) {
            error = "expected a UTF-8 file";
            break;
        }
        if (!lines) {
            sqlite3_str_append(out, (const char *)bytes, width);
            continue;
        }
        if (!line) {
            if (sqlite3_str_length(out) > 1) sqlite3_str_appendchar(out, 1, ',');
            sqlite3_str_appendchar(out, 1, '"');
            line = 1;
        }
        if (cr && ch != '\n') sqlite3_str_appendall(out, "\\r");
        cr = ch == '\r';
        if (cr) continue;
        if (ch == '\n') {
            sqlite3_str_appendchar(out, 1, '"');
            line = 0;
        } else append_scalar(out, bytes, width);
    }
    if (ferror(file)) error = "cannot read file";
    if (fclose(file)) error = "cannot close file";
    if (lines) {
        if (cr) sqlite3_str_appendall(out, "\\r");
        if (line) sqlite3_str_appendchar(out, 1, '"');
        sqlite3_str_appendchar(out, 1, ']');
    }
    finish_text(ctx, out, error);
}

static void directory_entries(sqlite3_context *ctx, const char *path) {
    struct dirent **entries;
    int count = scandir(path, &entries, include_entry, compare_entries);
    if (count < 0) {
        sqlite3_result_error(ctx, strerror(errno), -1);
        return;
    }
    sqlite3_str *json = sqlite3_str_new(sqlite3_context_db_handle(ctx));
    sqlite3_str_appendchar(json, 1, '[');
    int valid = 1;
    for (int i = 0; i < count; ++i) {
        if (i) sqlite3_str_appendchar(json, 1, ',');
        if (!append_name(json, (const unsigned char *)entries[i]->d_name)) valid = 0;
        free(entries[i]);
    }
    free(entries);
    sqlite3_str_appendchar(json, 1, ']');
    finish_text(ctx, json, valid ? NULL : "expected a UTF-8 path");
}

static int write_text(const char *path, sqlite3_value *value, const char *mode) {
    const unsigned char *text = sqlite3_value_text(value);
    if (!text) {
        errno = EINVAL;
        return -1;
    }
    size_t size = (size_t)sqlite3_value_bytes(value);
    FILE *file = fopen(path, mode);
    if (!file) return -1;
    size_t written = fwrite(text, 1, size, file);
    return fclose(file) || written != size ? -1 : 0;
}

/* Test and shorten the same open file. Never create a missing path or
 * wait for a reader when a path names a FIFO. */
static int try_truncate_file(const char *path, sqlite3_value *value) {
    if (sqlite3_value_type(value) != SQLITE_INTEGER) return 0;
    sqlite3_int64 size = sqlite3_value_int64(value);
    if (size < 0 || size > 9007199254740991LL) return 0;
    int fd = open(path, O_WRONLY | O_NONBLOCK | O_NOCTTY);
    if (fd < 0) return 0;
    struct stat info;
    int shortened = !fstat(fd, &info) && S_ISREG(info.st_mode) &&
        size < info.st_size && !ftruncate(fd, (off_t)size);
    close(fd);
    return shortened;
}

static void path_call(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    const char *path = path_argument(ctx, args[0]);
    if (!path) return;
    enum path_operation op = *(enum path_operation *)sqlite3_user_data(ctx);
    struct stat info;
    int rc;
    switch (op) {
    case TRY_TRUNCATE_FILE:
        sqlite3_result_int(ctx, try_truncate_file(path, args[1]));
        return;
    case REAL_PATH: {
        char *resolved = realpath(path, NULL);
        if (!resolved) {
            sqlite3_result_error(ctx, strerror(errno), -1);
            return;
        }
        /* A symlink may name a non-UTF-8 file even when its own name is valid. */
        const unsigned char *p = (const unsigned char *)resolved;
        while (*p) {
            int width = path_scalar_width(p);
            if (!width) {
                free(resolved);
                sqlite3_result_error(ctx, "expected a UTF-8 path", -1);
                return;
            }
            p += width;
        }
        sqlite3_result_text(ctx, resolved, -1, free);
        return;
    }
    case IS_FILE:
    case IS_DIRECTORY:
    case IS_SYMLINK:
    case FILE_SIZE:
        rc = op == IS_SYMLINK ? lstat(path, &info) : stat(path, &info);
        if (rc) {
            if (op != FILE_SIZE && (errno == ENOENT || errno == ENOTDIR))
                sqlite3_result_int(ctx, 0);
            else sqlite3_result_error(ctx, strerror(errno), -1);
        } else if (op == FILE_SIZE) sqlite3_result_int64(ctx, info.st_size);
        else sqlite3_result_int(ctx, op == IS_FILE ? S_ISREG(info.st_mode) :
            op == IS_DIRECTORY ? S_ISDIR(info.st_mode) : S_ISLNK(info.st_mode));
        return;
    case LIST_DIRECTORY:
        directory_entries(ctx, path);
        return;
    case READ_FILE:
    case READ_FILE_LINES:
        read_text(ctx, path, op == READ_FILE_LINES);
        return;
    case WRITE_FILE:
    case APPEND_FILE:
        rc = write_text(path, args[1], op == APPEND_FILE ? "ab" : "wb");
        break;
    case MAKE_DIRECTORY:
        rc = mkdir(path, 0777);
        if (rc && errno == EEXIST && !stat(path, &info) && S_ISDIR(info.st_mode)) rc = 0;
        break;
    case REMOVE_FILE:
        rc = unlink(path);
        break;
    case REMOVE_DIRECTORY:
        rc = rmdir(path);
        break;
    case RENAME_PATH: {
        const char *destination = path_argument(ctx, args[1]);
        if (!destination) return;
        rc = rename(path, destination);
        break;
    }
    default:
        sqlite3_result_error(ctx, "unknown path operation", -1);
        return;
    }
    if (rc) sqlite3_result_error(ctx, strerror(errno), -1);
    else sqlite3_result_text(ctx, "", 0, SQLITE_STATIC);
}

static int register_paths(sqlite3 *db) {
    static struct { const char *name; int argc; enum path_operation op; } functions[] = {
        {"ut_is_file", 1, IS_FILE}, {"ut_is_directory", 1, IS_DIRECTORY},
        {"ut_is_symlink", 1, IS_SYMLINK}, {"ut_file_size", 1, FILE_SIZE},
        {"ut_real_path", 1, REAL_PATH}, {"ut_read_file", 1, READ_FILE},
        {"ut_list_directory", 1, LIST_DIRECTORY}, {"ut_write_file", 2, WRITE_FILE},
        {"ut_read_file_lines", 1, READ_FILE_LINES}, {"ut_append_file", 2, APPEND_FILE},
        {"ut_try_truncate_file", 2, TRY_TRUNCATE_FILE},
        {"ut_make_directory", 1, MAKE_DIRECTORY}, {"ut_remove_file", 1, REMOVE_FILE},
        {"ut_remove_directory", 1, REMOVE_DIRECTORY}, {"ut_rename_path", 2, RENAME_PATH}
    };
    for (size_t i = 0; i < sizeof(functions) / sizeof(*functions); ++i) {
        int rc = sqlite3_create_function(db, functions[i].name, functions[i].argc,
            SQLITE_UTF8 | SQLITE_DIRECTONLY, &functions[i].op, path_call, NULL, NULL);
        if (rc != SQLITE_OK) return rc;
    }
    return SQLITE_OK;
}
