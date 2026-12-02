/* Count non-overlapping occurrences of a substring */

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

// Universal Translator Unicode scalar operation: ut_scalar_length
static int ut_scalar_length(const char *text) {
    int length = 0;
    for (const unsigned char *p = (const unsigned char *)text; *p; ++p) {
        if ((*p & 0xC0) != 0x80) ++length;
    }
    return length;
}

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

// Universal Translator Unicode scalar operation: ut_scalar_compare
static int ut_scalar_compare(const char *left, const char *right) {
    const unsigned char *a = (const unsigned char *)left;
    const unsigned char *b = (const unsigned char *)right;
    while (*a && *a == *b) {
        ++a;
        ++b;
    }
    return (*a > *b) - (*a < *b);
}

int occurrences(const char * haystack, const char * needle) {
    int width = ut_scalar_length(needle);
    if (width == 0) {
        return 0;
    }
    int count = 0;
    int index = 0;
    int size = ut_scalar_length(haystack);
    while (index + width <= size) {
        if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0) {
            count += 1;
            index += width;
        } else {
            index += 1;
        }
    }
    return count;
}

int main(void) {
    printf("%d\n", occurrences("😀a😀a😀", "😀a"));
    printf("%d\n", occurrences("aaaaa", "aa"));
    printf("%d\n", occurrences("😀", ""));
    return 0;
}
