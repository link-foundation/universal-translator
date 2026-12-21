/* Standard output and binary files for C and Objective-C. */
#ifndef COMMON_LIBRARY_H
#define COMMON_LIBRARY_H

#ifndef _XOPEN_SOURCE
#define _XOPEN_SOURCE 700
#endif

#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

/* A generated array or string helper can include stdlib.h before this
 * header. In strict C11 mode glibc has already selected the ISO API then. */
#if defined(__GLIBC__) && !defined(__USE_XOPEN2K8)
extern int lstat(const char *, struct stat *);
extern char *strdup(const char *);
extern char *realpath(const char *, char *);
extern int ftruncate(int, off_t);
#endif

/* Keep declarations at the start of blocks for the Portable Object Compiler.
 * Store one integer per byte, using the same width as local arrays so
 * callers can modify elements and pass buffers to numeric functions. */
#ifdef UT_WIDE_FILE_BYTES
typedef long long ut_file_element;
#else
typedef int ut_file_element;
#endif
typedef ut_file_element *ut_file_bytes;
typedef const char **ut_file_lines;

struct ut_file_storage {
    struct ut_file_storage *next;
    ut_file_bytes data;
    ut_file_lines lines;
    int length;
};

static struct ut_file_storage *ut_files;

static inline void ut_file_cleanup(void) {
    while (ut_files != NULL) {
        struct ut_file_storage *file = ut_files;
        ut_files = file->next;
        free(file->data);
        free(file->lines);
        free(file);
    }
}

static inline struct ut_file_storage *ut_file_allocate(size_t count) {
    struct ut_file_storage *file;
    if (count > INT_MAX || count > SIZE_MAX / sizeof(ut_file_element)) exit(EXIT_FAILURE);
    file = malloc(sizeof(*file));
    if (file == NULL || (ut_files == NULL && atexit(ut_file_cleanup) != 0)) exit(EXIT_FAILURE);
    file->data = malloc((count ? count : 1) * sizeof(ut_file_element));
    if (file->data == NULL) exit(EXIT_FAILURE);
    file->lines = NULL;
    file->length = (int)count;
    file->next = ut_files;
    ut_files = file;
    return file;
}

static inline int ut_file_length(const void *values) {
    /* A loop often measures the same few buffers after each new allocation.
     * Keep recently used entries near the head of the cleanup list. */
    struct ut_file_storage **entry = &ut_files;
    while (*entry) {
        struct ut_file_storage *file = *entry;
        if (file->data == values || (file->lines && file->lines == values)) {
            if (file != ut_files) {
                *entry = file->next;
                file->next = ut_files;
                ut_files = file;
            }
            return file->length;
        }
        entry = &file->next;
    }
    exit(EXIT_FAILURE);
}

static inline ut_file_bytes ut_empty_bytes(void) {
    return ut_file_allocate(0)->data;
}

static int ut_argument_count;
static char **ut_argument_values;

static inline void ut_set_process_arguments(int count, char **values) {
    ut_argument_count = count;
    ut_argument_values = values;
}

static inline ut_file_lines process_arguments(int include_program) {
    int start = include_program || !ut_argument_count ? 0 : 1;
    size_t count = (size_t)(ut_argument_count - start);
    struct ut_file_storage *file = ut_file_allocate(0);
    if (count > SIZE_MAX / sizeof(const char *)) exit(EXIT_FAILURE);
    file->lines = malloc((count ? count : 1) * sizeof(const char *));
    if (file->lines == NULL) exit(EXIT_FAILURE);
    while (start < ut_argument_count)
        file->lines[file->length++] = ut_argument_values[start++];
    return file->lines;
}

static inline ut_file_bytes read_file_bytes(const char *path) {
    FILE *stream = fopen(path, "rb");
    struct ut_file_storage *file;
    size_t capacity = 1;
    int byte;
    if (stream == NULL) exit(EXIT_FAILURE);
    file = ut_file_allocate(0);
    while ((byte = fgetc(stream)) != EOF) {
        if ((size_t)file->length == capacity) {
            ut_file_bytes grown;
            if (capacity >= INT_MAX) exit(EXIT_FAILURE);
            capacity = capacity > INT_MAX / 2 ? INT_MAX : capacity * 2;
            if (capacity > SIZE_MAX / sizeof(ut_file_element)) exit(EXIT_FAILURE);
            grown = realloc(file->data, capacity * sizeof(ut_file_element));
            if (grown == NULL) exit(EXIT_FAILURE);
            file->data = grown;
        }
        file->data[file->length++] = byte;
    }
    if (ferror(stream) || fclose(stream) != 0) exit(EXIT_FAILURE);
    return file->data;
}

static inline void ut_write_bytes(const char *path, const ut_file_element *values, size_t count) {
    FILE *stream;
    size_t i;
    for (i = 0; i < count; ++i)
        if (values[i] < 0 || values[i] > 255) exit(EXIT_FAILURE);
    stream = fopen(path, "wb");
    if (stream == NULL) exit(EXIT_FAILURE);
    for (i = 0; i < count; ++i)
        if (fputc((int)values[i], stream) == EOF) exit(EXIT_FAILURE);
    if (fclose(stream) != 0) exit(EXIT_FAILURE);
}

/* Used only for a local array or a numeric compound literal. */
#define ut_write_array(path, array) ut_write_bytes((path), (array), sizeof(array) / sizeof((array)[0]))

static inline void write_file_bytes(const char *path, const ut_file_element *values) {
    ut_write_bytes(path, values, (size_t)ut_file_length(values));
}

/* Retain each input line while it can be referenced by an earlier binding.
 * FF cannot occur in UTF-8. Use it internally for U+0000 so C operations
 * on NUL-terminated strings preserve each scalar and its byte width. */
static struct ut_input_line {
    struct ut_input_line *next;
    char *text;
} *ut_lines;

static inline void ut_line_cleanup(void) {
    while (ut_lines != NULL) {
        struct ut_input_line *line = ut_lines;
        ut_lines = line->next;
        free(line->text);
        free(line);
    }
}

static inline struct ut_input_line *ut_manage_text(char *text) {
    struct ut_input_line *line = malloc(sizeof(*line));
    if (text == NULL || line == NULL || (ut_lines == NULL && atexit(ut_line_cleanup) != 0))
        exit(EXIT_FAILURE);
    line->text = text;
    line->next = ut_lines;
    ut_lines = line;
    return line;
}

enum ut_text_mode { UT_FILE, UT_LINE, UT_CHARACTER };

static inline char *ut_read_text(FILE *stream, enum ut_text_mode mode) {
    size_t capacity = mode == UT_CHARACTER ? 5 : 128, length = 0, width = 0;
    int byte;
    struct ut_input_line *line = ut_manage_text(malloc(capacity));
    while ((byte = fgetc(stream)) != EOF && (mode != UT_LINE || byte != '\n')) {
        if (length == capacity - 1) {
            char *grown;
            if (capacity > SIZE_MAX / 2) exit(EXIT_FAILURE);
            capacity *= 2;
            grown = realloc(line->text, capacity);
            if (grown == NULL) exit(EXIT_FAILURE);
            line->text = grown;
        }
        line->text[length++] = (char)(byte == 0 ? 0xff : byte);
        if (mode == UT_CHARACTER) {
            if (length == 1) width = byte < 128 ? 1 : byte < 224 ? 2 : byte < 240 ? 3 : 4;
            if (length == width) break;
        }
    }
    if (ferror(stream) || length < width) exit(EXIT_FAILURE);
    if (mode == UT_LINE && byte == '\n' && length && line->text[length - 1] == '\r') --length;
    line->text[length] = 0;
    return line->text;
}

static inline const char *read_character(void) {
    return ut_read_text(stdin, UT_CHARACTER);
}

static inline const char *read_line(void) {
    return ut_read_text(stdin, UT_LINE);
}

static inline const char *read_file(const char *path) {
    FILE *stream = fopen(path, "rb");
    const char *text;
    if (stream == NULL) exit(EXIT_FAILURE);
    text = ut_read_text(stream, UT_FILE);
    if (fclose(stream) != 0) exit(EXIT_FAILURE);
    return text;
}

/* Keep the strings in one owned UTF-8 buffer, including embedded NULs
 * encoded by ut_read_text. An empty file has a distinct zero-length array. */
static inline ut_file_lines read_file_lines(const char *path) {
    FILE *stream = fopen(path, "rb");
    struct ut_file_storage *file;
    char *text, *cursor;
    size_t count = 0;
    if (stream == NULL) exit(EXIT_FAILURE);
    text = ut_read_text(stream, UT_FILE);
    if (fclose(stream) != 0) exit(EXIT_FAILURE);
    for (cursor = text; *cursor; ++cursor)
        if (*cursor == '\n' || !cursor[1]) ++count;
    if (count > INT_MAX || count > SIZE_MAX / sizeof(const char *)) exit(EXIT_FAILURE);
    file = ut_file_allocate(0);
    file->lines = malloc((count ? count : 1) * sizeof(const char *));
    if (file->lines == NULL) exit(EXIT_FAILURE);
    while (*text) {
        file->lines[file->length++] = text;
        for (cursor = text; *cursor && *cursor != '\n'; ++cursor) {}
        if (!*cursor) break;
        if (cursor > text && cursor[-1] == '\r') cursor[-1] = 0;
        *cursor = 0;
        text = cursor + 1;
    }
    return file->lines;
}

static inline void ut_write_text(FILE *stream, const char *text) {
    const unsigned char *p = (const unsigned char *)text;
    for (; *p; ++p)
        if (fputc(*p == 0xff ? 0 : *p, stream) == EOF) exit(EXIT_FAILURE);
}

static inline void write_text(const char *text) {
    ut_write_text(stdout, text);
}

static inline void ut_store_text(const char *path, const char *text, const char *mode) {
    FILE *stream = fopen(path, mode);
    if (stream == NULL) exit(EXIT_FAILURE);
    ut_write_text(stream, text);
    if (fclose(stream) != 0) exit(EXIT_FAILURE);
}

static inline void write_file(const char *path, const char *text) {
    ut_store_text(path, text, "wb");
}

static inline void append_file(const char *path, const char *text) {
    ut_store_text(path, text, "ab");
}

static inline int is_file(const char *path) {
    struct stat info;
    return stat(path, &info) == 0 && S_ISREG(info.st_mode);
}

static inline int is_directory(const char *path) {
    struct stat info;
    return stat(path, &info) == 0 && S_ISDIR(info.st_mode);
}

static inline int is_symlink(const char *path) {
    struct stat info;
    return lstat(path, &info) == 0 && S_ISLNK(info.st_mode);
}

static inline int ut_compare_names(const void *left, const void *right) {
    return strcmp(*(const char *const *)left, *(const char *const *)right);
}

static inline ut_file_lines list_directory(const char *path) {
    DIR *directory = opendir(path);
    struct ut_file_storage *file;
    size_t capacity = 8;
    if (directory == NULL) exit(EXIT_FAILURE);
    file = ut_file_allocate(0);
    file->lines = malloc(capacity * sizeof(*file->lines));
    if (file->lines == NULL) exit(EXIT_FAILURE);
    for (;;) {
        struct dirent *entry;
        errno = 0;
        entry = readdir(directory);
        if (entry == NULL) {
            if (errno != 0) exit(EXIT_FAILURE);
            break;
        }
        if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, "..")) continue;
        if ((size_t)file->length == capacity) {
            ut_file_lines grown;
            if (capacity >= INT_MAX) exit(EXIT_FAILURE);
            capacity = capacity > INT_MAX / 2 ? INT_MAX : capacity * 2;
            if (capacity > SIZE_MAX / sizeof(*file->lines)) exit(EXIT_FAILURE);
            grown = realloc(file->lines, capacity * sizeof(*file->lines));
            if (grown == NULL) exit(EXIT_FAILURE);
            file->lines = grown;
        }
        file->lines[file->length++] = ut_manage_text(strdup(entry->d_name))->text;
    }
    if (closedir(directory) != 0) exit(EXIT_FAILURE);
    qsort(file->lines, (size_t)file->length, sizeof(*file->lines), ut_compare_names);
    return file->lines;
}

static inline const char *real_path(const char *path) {
    return ut_manage_text(realpath(path, NULL))->text;
}

static inline long long file_size(const char *path) {
    struct stat info;
    if (stat(path, &info) != 0) exit(EXIT_FAILURE);
    return info.st_size;
}

static inline void make_directory(const char *path) {
    if (mkdir(path, 0777) != 0 && !(errno == EEXIST && is_directory(path))) exit(EXIT_FAILURE);
}

static inline void remove_file(const char *path) {
    if (unlink(path) != 0) exit(EXIT_FAILURE);
}

static inline void remove_directory(const char *path) {
    if (rmdir(path) != 0) exit(EXIT_FAILURE);
}

static inline void rename_path(const char *path, const char *destination) {
    if (rename(path, destination) != 0) exit(EXIT_FAILURE);
}

static inline int try_truncate_file(const char *path, long long size) {
    struct stat info;
    int fd, shortened;
    if (size < 0) return 0;
    fd = open(path, O_WRONLY | O_NONBLOCK);
    if (fd < 0) return 0;
    shortened = fstat(fd, &info) == 0 && S_ISREG(info.st_mode) && size < info.st_size
        && ftruncate(fd, (off_t)size) == 0;
    return close(fd) == 0 && shortened;
}

static inline void print_line(const char *text) {
    write_text(text);
    putchar('\n');
}

static inline void write_integer(long long integer) { printf("%lld", integer); }

static inline void end_line(void) { printf("\n"); }

#endif
