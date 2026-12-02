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

/* Repeat a text a given number of times */
const char * repeat(const char * text, int count) {
    const char * result = "";
    for (int index = 0; index < count; index++) {
        result = ut_text("%s%s", result, text);
    }
    return result;
}

int main(void) {
    printf("%s\n", repeat("ha", 5));
    printf("%s\n", repeat("*", 3));
    return 0;
}
