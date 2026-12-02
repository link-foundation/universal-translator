/* Compare texts in Unicode scalar order */

#import <stdio.h>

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

int main(void) {
    printf("%d\n", ut_scalar_compare("😀", ""));
    printf("%d\n", ut_scalar_compare("cat", "catalog"));
    printf("%d\n", ut_scalar_compare("café", "café"));
    printf("%d\n", ut_scalar_compare("é", "é"));
    return 0;
}
