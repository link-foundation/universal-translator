/* Count the scalar values in a text */

#import <stdio.h>

// Universal Translator Unicode scalar operation: ut_scalar_length
static int ut_scalar_length(const char *text) {
    int length = 0;
    for (const unsigned char *p = (const unsigned char *)text; *p; ++p) {
        if ((*p & 0xC0) != 0x80) ++length;
    }
    return length;
}

int main(void) {
    const char * input = "a😀é";
    printf("%d\n", ut_scalar_length(input));
    printf("%d\n", ut_scalar_length(""));
    return 0;
}
