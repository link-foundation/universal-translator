/* Check if a text reads the same in both directions */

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

// Universal Translator Unicode scalar operation: ut_scalar_length
static int ut_scalar_length(const char *text) {
    int length = 0;
    for (const unsigned char *p = (const unsigned char *)text; *p; ++p) {
        if ((*p & 0xC0) != 0x80) ++length;
    }
    return length;
}

// Universal Translator Unicode scalar operation: ut_scalar_at
static const char *ut_scalar_at(const char *text, int index) {
    if (index < 0) return "";
    const unsigned char *first = (const unsigned char *)text;
    while (*first) {
        const unsigned char *last = first + 1;
        while ((*last & 0xC0) == 0x80) ++last;
        if (index-- == 0) return ut_text("%.*s", (int)(last - first), (const char *)first);
        first = last;
    }
    return "";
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

const char * palindrome(const char * input) {
    int size = ut_scalar_length(input);
    for (int index = 0; index < size; index++) {
        const char * first = ut_scalar_at(input, index);
        const char * last = ut_scalar_at(input, size - index - 1);
        if (ut_scalar_compare(first, last) != 0) {
            return "no";
        }
    }
    return "yes";
}

int main(void) {
    printf("%s\n", palindrome("😀a😀"));
    printf("%s\n", palindrome("😀ab"));
    printf("%s\n", palindrome(""));
    return 0;
}
