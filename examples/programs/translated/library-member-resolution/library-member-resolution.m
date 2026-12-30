#import <stdio.h>
#import <stdlib.h>

// Universal Translator UTF-16 operation: ut_utf16_length
static int ut_utf16_length(const char *text) {
    int length = 0;
    for (const unsigned char *p = (const unsigned char *)text; *p; ++p) {
        if ((*p & 0xC0) != 0x80) ++length;
        if (*p >= 0xF0 && *p <= 0xF4) ++length;
    }
    return length;
}

int main(void) {
    /* Find an absolute value and count the elements of an array and a string. */
    int signedValue = -4;
    int items[] = {1, 2, 3};
    const char * text = "a😀";
    printf("%d\n", abs(signedValue));
    printf("%d\n", (int) (sizeof items / sizeof items[0]));
    printf("%d\n", ut_utf16_length(text));
    return 0;
}
