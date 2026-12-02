/* Extract a range by scalar position */

#import <stdio.h>
#include <stdarg.h>
#import <stdint.h>
#import <stdlib.h>
#import <limits.h>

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

// Universal Translator Unicode scalar operation: ut_scalar_slice
static const char *ut_scalar_slice(const char *text, int start, int end) {
    if (start < 0) start = 0;
    if (end <= start) return "";
    const unsigned char *first = (const unsigned char *)text;
    while (*first && start > 0) {
        --start;
        --end;
        ++first;
        while ((*first & 0xC0) == 0x80) ++first;
    }
    const unsigned char *last = first;
    while (*last && end > 0) {
        --end;
        ++last;
        while ((*last & 0xC0) == 0x80) ++last;
    }
    if (last == first) return "";
    if ((size_t)(last - first) > INT_MAX) abort();
    return ut_text("%.*s", (int)(last - first), (const char *)first);
}

int main(void) {
    const char * input = "a😀éz";
    printf("%s\n", ut_scalar_slice(input, 1, 4));
    printf("%s\n", ut_scalar_slice(input, -2, 2));
    printf("%s\n", ut_scalar_slice(input, 4, 2));
    return 0;
}
