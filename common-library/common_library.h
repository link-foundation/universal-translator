/* Standard output and binary files for C and Objective-C. */
#ifndef COMMON_LIBRARY_H
#define COMMON_LIBRARY_H

#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

/* Numeric arrays use int elements. Keep a file's logical extent even for
 * empty files, and retain every live buffer across subsequent reads. */
typedef int *ut_file_bytes;

struct ut_file_storage {
    struct ut_file_storage *next;
    int *data;
    int length;
};

static struct ut_file_storage *ut_files;

static inline void ut_file_cleanup(void) {
    while (ut_files != NULL) {
        struct ut_file_storage *file = ut_files;
        ut_files = file->next;
        free(file->data);
        free(file);
    }
}

static inline struct ut_file_storage *ut_file_allocate(size_t count) {
    if (count > INT_MAX || count > SIZE_MAX / sizeof(int)) exit(EXIT_FAILURE);
    struct ut_file_storage *file = malloc(sizeof(*file));
    if (file == NULL || (ut_files == NULL && atexit(ut_file_cleanup) != 0)) exit(EXIT_FAILURE);
    file->data = malloc((count ? count : 1) * sizeof(int));
    if (file->data == NULL) exit(EXIT_FAILURE);
    file->length = (int)count;
    file->next = ut_files;
    ut_files = file;
    return file;
}

static inline int ut_file_length(const int *values) {
    for (struct ut_file_storage *file = ut_files; file; file = file->next)
        if (file->data == values) return file->length;
    exit(EXIT_FAILURE);
}

static inline ut_file_bytes ut_empty_bytes(void) {
    return ut_file_allocate(0)->data;
}

static inline ut_file_bytes read_file_bytes(const char *path) {
    FILE *stream = fopen(path, "rb");
    if (stream == NULL) exit(EXIT_FAILURE);
    struct ut_file_storage *file = ut_file_allocate(0);
    size_t capacity = 1;
    int byte;
    while ((byte = fgetc(stream)) != EOF) {
        if ((size_t)file->length == capacity) {
            if (capacity >= INT_MAX) exit(EXIT_FAILURE);
            capacity = capacity > INT_MAX / 2 ? INT_MAX : capacity * 2;
            if (capacity > SIZE_MAX / sizeof(int)) exit(EXIT_FAILURE);
            int *grown = realloc(file->data, capacity * sizeof(int));
            if (grown == NULL) exit(EXIT_FAILURE);
            file->data = grown;
        }
        file->data[file->length++] = byte;
    }
    if (ferror(stream) || fclose(stream) != 0) exit(EXIT_FAILURE);
    return file->data;
}

static inline void ut_write_bytes(const char *path, const int *values, size_t count) {
    for (size_t i = 0; i < count; ++i)
        if (values[i] < 0 || values[i] > 255) exit(EXIT_FAILURE);
    FILE *stream = fopen(path, "wb");
    if (stream == NULL) exit(EXIT_FAILURE);
    for (size_t i = 0; i < count; ++i)
        if (fputc(values[i], stream) == EOF) exit(EXIT_FAILURE);
    if (fclose(stream) != 0) exit(EXIT_FAILURE);
}

/* Used only for a local array or an int[] compound literal. */
#define ut_write_array(path, array) ut_write_bytes((path), (array), sizeof(array) / sizeof((array)[0]))

static inline void write_file_bytes(const char *path, const int *values) {
    ut_write_bytes(path, values, (size_t)ut_file_length(values));
}

static inline void print_line(const char *text) { printf("%s\n", text); }

static inline void write_text(const char *text) { printf("%s", text); }

static inline void write_integer(long long integer) { printf("%lld", integer); }

static inline void end_line(void) { printf("\n"); }

#endif
