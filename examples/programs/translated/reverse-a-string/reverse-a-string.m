/* Reverse the scalar values in a text */

#import "common_library.h"
#import <stdio.h>
#include <stdarg.h>
#import <stdint.h>
#import <stdlib.h>

// Runtime storage for constructed text.
static struct ut_text_allocation {
    struct ut_text_allocation *next;
    char value[];
} *ut_text_head;

static void ut_text_cleanup(void) {
    while (ut_text_head != NULL) {
        struct ut_text_allocation *item = ut_text_head;
        ut_text_head = item->next;
        free(item);
    }
}

static const char *ut_text(const char *format, ...) {
    va_list args, sizing;
    va_start(args, format);
    va_copy(sizing, args);
    int length = vsnprintf(NULL, 0, format, sizing);
    va_end(sizing);
    if (length < 0 || (uintmax_t)length >= SIZE_MAX - sizeof(struct ut_text_allocation)) {
        abort();
    }

    size_t capacity = (size_t)length + 1;
    struct ut_text_allocation *item = malloc(sizeof(*item) + capacity);
    if (item == NULL || (ut_text_head == NULL && atexit(ut_text_cleanup) != 0)) {
        abort();
    }
    int written = vsnprintf(item->value, capacity, format, args);
    va_end(args);
    if (written != length) {
        abort();
    }
    item->next = ut_text_head;
    ut_text_head = item;
    return item->value;
}
#define ut_text_bool(value) ((value) ? "true" : "false")

// Universal Translator Unicode scalar operation: ut_scalar_characters
static ut_file_lines ut_scalar_characters(const char *text) {
    size_t bytes = strlen(text);
    if (bytes > INT_MAX || bytes > (SIZE_MAX - 1) / (sizeof(const char *) + 2)) exit(EXIT_FAILURE);
    struct ut_file_storage *file = ut_file_allocate(0);
    /* Store the UTF-8 strings after the pointer table, with a single owner. */
    file->lines = malloc(bytes * (sizeof(const char *) + 2) + 1);
    if (!file->lines) exit(EXIT_FAILURE);
    char *destination = (char *)(file->lines + bytes);
    const unsigned char *p = (const unsigned char *)text;
    while (*p) {
        file->lines[file->length++] = destination;
        do {
            *destination++ = (char)*p++;
        } while ((*p & 0xC0) == 0x80);
        *destination++ = 0;
    }
    return file->lines;
}

int main(void) {
    const char * input = "a😀é";
    const char * reversed = "";
    ut_file_lines characters = ut_scalar_characters(input);
    for (int index = 0; index < ut_file_length(characters); index++) {
        const char * scalar = characters[index];
        reversed = ut_text("%s%s", scalar, reversed);
    }
    printf("%s\n", reversed);
    return 0;
}
