#include <stdio.h>
#include <objpak.h>

static void measure(const char *text) {
    int total = 0;
    int position = 0;
    int byte = (unsigned char)text[position];
    while (byte != 0) {
        if (byte < 128 || byte > 191) {
            total += 1;
        }
        position += 1;
        byte = (unsigned char)text[position];
    }
    printf("%d\n", total);
    printf("%d\n", position);
}

int main(void) {
    id plain = [String str:"æøxyz"];
    id supplementary = [String str:"😀😀😀😀😀😀😀"];
    id combining = [String str:"éé😀 abcd"];
    id empty = [String str:""];
    measure([plain str]);
    measure([supplementary str]);
    measure([combining str]);
    measure([empty str]);
    return 0;
}
