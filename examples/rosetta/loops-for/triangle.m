#import <stdio.h>

int main(void) {
    for (int length = 1; length <= 5; ++length) {
        for (int position = 1; position <= length; ++position) {
            printf("*");
        }
        printf("\n");
    }
    return 0;
}
