/* SQLite extension for direct-only, closed POSIX worker pairs and loopback
 * exchanges. No SQL runs on a worker and no descriptor escapes the call. */
#define UT_SYSTEM_RAW
#include "common_library_system.h"
#include <sqlite3ext.h>

SQLITE_EXTENSION_INIT1

struct task {
    const char *operation;
    sqlite3_int64 left, right, result;
};

static void *calculate(void *data) {
    struct task *t = data;
    if (!strcmp(t->operation, "multiply")) t->result = t->left * t->right;
    else if (!strcmp(t->operation, "subtract")) t->result = t->left - t->right;
    else t->result = t->left + t->right;
    return NULL;
}

static int operand(sqlite3_value *value, sqlite3_int64 *out) {
    if (sqlite3_value_type(value) != SQLITE_INTEGER) return 0;
    *out = sqlite3_value_int64(value);
    return *out >= 0 && *out <= 1000000;
}

static void parallel(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    struct task work[2];
    pthread_t threads[2];
    for (int i = 0; i < 2; ++i) {
        const char *op = (const char *)sqlite3_value_text(args[3*i]);
        if (!op || (strcmp(op, "add") && strcmp(op, "subtract") && strcmp(op, "multiply"))
            || !operand(args[3*i+1], &work[i].left) || !operand(args[3*i+2], &work[i].right)) {
            sqlite3_result_error(ctx, "invalid arithmetic task", -1);
            return;
        }
        work[i].operation = op;
    }
    int started = 0, failed = 0;
    while (started < 2 && !pthread_create(&threads[started], NULL, calculate, &work[started]))
        ++started;
    for (int i = 0; i < started; ++i)
        if (pthread_join(threads[i], NULL)) failed = 1;
    if (started != 2 || failed) {
        sqlite3_result_error(ctx, "cannot run worker pair", -1);
        return;
    }
    char *json = sqlite3_mprintf("[%lld,%lld]", work[0].result, work[1].result);
    if (json) sqlite3_result_text(ctx, json, -1, sqlite3_free);
    else sqlite3_result_error_nomem(ctx);
}

static void exchange(sqlite3_context *ctx, int argc, sqlite3_value **args) {
    (void)argc;
    const char *request = (const char *)sqlite3_value_text(args[0]);
    const char *response = (const char *)sqlite3_value_text(args[1]);
    int m = sqlite3_value_bytes(args[0]), n = sqlite3_value_bytes(args[1]);
    char bytes[2048];
    if (!request || !response || m < 1 || n < 1 || m > 1024 || n > 1024) {
        sqlite3_result_error(ctx, "invalid loopback message", -1);
        return;
    }
    const char *host = "127.0.0.1";
    int listener = ut_tcp_open(host, 0, 1);
    int port = listener < 0 ? -1 : ut_tcp_port(listener);
    int client = port < 0 ? -1 : ut_tcp_open(host, port, 0);
    int server = client < 0 ? -1 : accept(listener, NULL, NULL);
    int failed = server < 0 || ut_tcp_send_bytes(client, request, (size_t)m)
        || ut_tcp_recv_bytes(server, bytes, (size_t)m)
        || ut_tcp_send_bytes(server, response, (size_t)n)
        || ut_tcp_recv_bytes(client, bytes + m, (size_t)n);
    if (server >= 0 && close(server)) failed = 1;
    if (client >= 0 && close(client)) failed = 1;
    if (listener >= 0 && close(listener)) failed = 1;
    if (failed) sqlite3_result_error(ctx, "loopback exchange failed", -1);
    else sqlite3_result_blob(ctx, bytes, m+n, SQLITE_TRANSIENT);
}

int sqlite3_utsystem_init(sqlite3 *db, char **error, const sqlite3_api_routines *api) {
    SQLITE_EXTENSION_INIT2(api)
    (void)error;
    int flags = SQLITE_UTF8 | SQLITE_DIRECTONLY;
    int rc = sqlite3_create_function(db, "ut_parallel", 6, flags, NULL, parallel, NULL, NULL);
    if (rc == SQLITE_OK) rc = sqlite3_create_function(db, "ut_exchange", 2, flags, NULL, exchange, NULL, NULL);
    return rc;
}
