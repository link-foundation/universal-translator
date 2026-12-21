#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

static uint64_t replay_bound;
static const char *next_draw;
static const char *progress_path;
static unsigned char replay_lock;

static void fail(const char *message) {
    fprintf(stderr, "%s\n", message);
    fflush(stderr);
    _Exit(EXIT_FAILURE);
}

static void record_draw(void) {
    FILE *progress = fopen(progress_path, "a");
    if (!progress) fail("could not open native random fixture progress");
    if (fputc('+', progress) == EOF || fclose(progress) != 0) {
        fail("could not write native random fixture progress");
    }
}

__attribute__((constructor))
static void prepare_replay(void) {
    const char *bound = getenv("UT_NATIVE_RANDOM_BOUND");
    next_draw = getenv("UT_NATIVE_RANDOM_VALUES");
    progress_path = getenv("UT_NATIVE_RANDOM_PROGRESS");
    if (!bound || !next_draw || !*next_draw || !progress_path) {
        fail("missing native random fixture");
    }

    char *end;
    errno = 0;
    replay_bound = strtoull(bound, &end, 10);
    if (errno || end == bound || *end || !replay_bound || replay_bound > INT32_MAX) {
        fail("invalid native random fixture bound");
    }
}

#ifdef __cplusplus
extern "C"
#endif
uint64_t ut_host_random_below(uint64_t limit) {
    while (__atomic_test_and_set(&replay_lock, __ATOMIC_ACQUIRE)) {}
    /* Free Pascal's static startup can skip C object constructors. */
    if (!next_draw) prepare_replay();
    if (limit != replay_bound) fail("random draw bound differs from fixture");
    if (!*next_draw) fail("random draw after fixture exhaustion");

    char *end;
    errno = 0;
    const uint64_t draw = strtoull(next_draw, &end, 10);
    if (errno || end == next_draw || (*end && *end != ',') || draw >= limit) {
        fail("invalid native random fixture value");
    }
    next_draw = *end == ',' ? end + 1 : end;
    record_draw();
    __atomic_clear(&replay_lock, __ATOMIC_RELEASE);
    return draw;
}
