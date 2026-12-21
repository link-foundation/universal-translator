#include <stdio.h>

static void report(const char *sample) {
    int bytes = 0;
    int scalars = 0;
    while ((unsigned char)sample[bytes] != 0) {
        int octet = (unsigned char)sample[bytes];
        if (octet < 128 || octet >= 192) {
            scalars += 1;
        }
        bytes += 1;
    }
    printf("%d\n", scalars);
    printf("%d\n", bytes);
}

int main(void) {
    report("møøse");
    report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
    report("J̲o̲s̲é̲");
    report("");
    return 0;
}
