/* Optional SQLite host operation. Load with the sqlite3_ut_random_init entry point. */
#include <sqlite3ext.h>
#include <stddef.h>
#include <stdint.h>

SQLITE_EXTENSION_INIT1

#ifdef UT_REPLAY_RANDOM
uint64_t ut_host_random_below(uint64_t limit);
#endif

static void random_below(sqlite3_context *context, int argc, sqlite3_value **args) {
    (void)argc;
    if (sqlite3_value_type(args[0]) != SQLITE_INTEGER) {
        sqlite3_result_error(context, "invalid bounded random draw", -1);
        return;
    }
    const sqlite3_int64 limit = sqlite3_value_int64(args[0]);
    if (limit < 1 || limit > INT32_MAX) {
        sqlite3_result_error(context, "invalid bounded random draw", -1);
        return;
    }

#ifdef UT_REPLAY_RANDOM
    sqlite3_result_int64(context, ut_host_random_below((uint64_t)limit));
#else
    const uint32_t bound = (uint32_t)limit;
    const uint32_t minimum = ((uint64_t)UINT32_MAX + 1) % bound;
    uint32_t sample;
    // Drop the short initial interval so every residue has the same number of inputs.
    do {
        sqlite3_randomness(sizeof(sample), &sample);
    } while (sample < minimum);
    sqlite3_result_int64(context, sample % bound);
#endif
}

#ifdef _WIN32
__declspec(dllexport)
#endif
int sqlite3_ut_random_init(sqlite3 *db, char **error, const sqlite3_api_routines *api) {
    SQLITE_EXTENSION_INIT2(api)
    (void)error;
    return sqlite3_create_function(db, "ut_random_below", 1, SQLITE_UTF8 | SQLITE_DIRECTONLY,
                                   NULL, random_below, NULL, NULL);
}
