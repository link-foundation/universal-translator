#include <stdbool.h>
#include <stdio.h>

// Universal Translator bounded random operation: ut_random_below2
#include <stdint.h>
#include <stdlib.h>
#include <time.h>
#ifdef UT_REPLAY_RANDOM
#ifdef __cplusplus
extern "C"
#endif
uint64_t ut_host_random_below(uint64_t);
#endif
static int ut_random_below2(int limit) {
#ifdef UT_REPLAY_RANDOM
    return (int)ut_host_random_below((uint64_t)limit);
#else
    if (limit <= 0) abort();
    static int seeded;
    if (!seeded) {
        srand((unsigned)time(NULL));
        seeded = 1;
    }
    const uint64_t radix = (uint64_t)RAND_MAX + 1;
    const uint64_t bound = (uint64_t)limit;
    uint64_t space = radix;
    while (space < bound) space *= radix;
    const uint64_t accepted = space - space % bound;
    uint64_t sample;
    do {
        sample = 0;
        for (uint64_t weight = space; weight > 1; weight /= radix) {
            sample = sample * radix + (unsigned)rand();
        }
    } while (sample >= accepted);
    return (int)(sample % bound);
#endif
}

int main(void) {
  while (true) {
    int selected = ut_random_below2(20);
    printf("%d\n", selected);
    if (selected == 10) {
      break;
    }
    int second = ut_random_below2(20);
    printf("%d\n", second);
  }
  return 0;
}
