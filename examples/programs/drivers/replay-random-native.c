#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

static uint64_t replay_bound;
static const char *next_draw;

static void fail(const char *message) {
    fprintf(stderr, "%s\n", message);
    fflush(stderr);
    _Exit(EXIT_FAILURE);
}

static void check_consumed(void) {
    if (*next_draw != '\0') fail("program stopped with unused random draws");
}

__attribute__((constructor))
static void prepare_replay(void) {
    const char *bound = getenv("UT_NATIVE_RANDOM_BOUND");
    next_draw = getenv("UT_NATIVE_RANDOM_VALUES");
    if (!bound || !next_draw || !*next_draw) fail("missing native random fixture");

    char *end;
    errno = 0;
    replay_bound = strtoull(bound, &end, 10);
    if (errno || end == bound || *end || !replay_bound || replay_bound > INT32_MAX) {
        fail("invalid native random fixture bound");
    }
    if (atexit(check_consumed) != 0) fail("could not register native random fixture");
}

#ifdef __cplusplus
extern "C"
#endif
uint64_t ut_host_random_below(uint64_t limit) {
    if (limit != replay_bound) fail("random draw bound differs from fixture");
    if (!*next_draw) fail("random draw after fixture exhaustion");

    char *end;
    errno = 0;
    const uint64_t draw = strtoull(next_draw, &end, 10);
    if (errno || end == next_draw || (*end && *end != ',') || draw >= limit) {
        fail("invalid native random fixture value");
    }
    next_draw = *end == ',' ? end + 1 : end;
    return draw;
}
