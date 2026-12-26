/* Loaded by ut_filesystem.c with the interpreter's own Lua API. Only the
 * child interpreter touches its stack while the worker is running. */
#define UT_SYSTEM_RAW
#include "common_library_system.h"
#include <lualib.h>

typedef struct {
    pthread_t thread;
    lua_State *child;
    int failed;
} lua_worker;

static void *worker_main(void *data) {
    lua_worker *worker = data;
    worker->failed = lua_pcall(worker->child, 0, 1, 0);
    return NULL;
}

static int worker_finish(lua_State *state, int collect) {
    lua_worker *worker = luaL_checkudata(state, 1, "ut.worker");
    lua_State *child = worker->child;
    if (!child) return collect ? luaL_error(state, "Worker already joined") : 0;
    if (pthread_join(worker->thread, NULL)) return luaL_error(state, "Worker join failed");
    worker->child = NULL;
    int failed = worker->failed || lua_type(child, -1) != LUA_TNUMBER
        || lua_tonumber(child, -1) != (lua_Number)lua_tointeger(child, -1);
    if (failed) lua_pushstring(state, worker->failed ? lua_tostring(child, -1) : "Expected integer worker result");
    else lua_pushinteger(state, lua_tointeger(child, -1));
    lua_close(child);
    if (!collect) return 0;
    return failed ? lua_error(state) : 1;
}

static int worker_gc(lua_State *state) { return worker_finish(state, 0); }
static int lua_thread_join(lua_State *state) { return worker_finish(state, 1); }

typedef struct {
    char *bytes;
    size_t used;
    size_t capacity;
} worker_code;

static int copy_code(lua_State *state, const void *bytes, size_t length, void *data) {
    (void)state;
    worker_code *code = data;
    if (!length) return 0;
    if (length > (size_t)-1 - code->used) return 1;
    size_t size = code->used + length;
    if (size > code->capacity) {
        size_t capacity = size < (size_t)-1 / 2 ? size * 2 : size;
        char *buffer = realloc(code->bytes, capacity);
        if (!buffer) return 1;
        code->bytes = buffer;
        code->capacity = capacity;
    }
    memcpy(code->bytes + code->used, bytes, length);
    code->used = size;
    return 0;
}

static int lua_thread_start(lua_State *state) {
    luaL_checktype(state, 1, LUA_TFUNCTION);
    /* Dump a Lua function from this VM. Never load a caller-supplied string.
     * The new interpreter supplies _ENV, but cannot borrow captured locals. */
    const char *upvalue;
    for (int i = 1; (upvalue = lua_getupvalue(state, 1, i)) != NULL; i++) {
        if (strcmp(upvalue, "_ENV")) return luaL_error(state, "Worker captures a local");
        lua_pop(state, 1);
    }
    lua_worker *worker = lua_newuserdata(state, sizeof(*worker));
    worker->child = NULL;
    if (luaL_newmetatable(state, "ut.worker")) {
        lua_pushcfunction(state, worker_gc);
        lua_setfield(state, -2, "__gc");
    }
    lua_setmetatable(state, -2);
    lua_State *child = luaL_newstate();
    if (!child) return luaL_error(state, "Cannot create worker");
    luaL_openlibs(child);
    worker_code code = {0};
    lua_pushvalue(state, 1);
#if LUA_VERSION_NUM >= 503
    int error = lua_dump(state, copy_code, &code, 0);
#else
    int error = lua_dump(state, copy_code, &code);
#endif
    lua_pop(state, 1);
    if (!error) error = luaL_loadbuffer(child, code.bytes, code.used, "worker");
    free(code.bytes);
    worker->child = child;
    if (error || pthread_create(&worker->thread, NULL, worker_main, worker)) {
        worker->child = NULL;
        lua_close(child);
        return luaL_error(state, "Cannot start worker");
    }
    return 1;
}

static int lua_tcp_close(lua_State *state) {
    int *fd = luaL_checkudata(state, 1, "ut.socket");
    if (*fd >= 0) close(*fd);
    *fd = -1;
    return 0;
}

static int socket_handle(lua_State *state, int fd) {
    if (fd < 0) return luaL_error(state, "Cannot open TCP socket");
    int *handle = lua_newuserdata(state, sizeof(int));
    *handle = fd;
    if (luaL_newmetatable(state, "ut.socket")) {
        lua_pushcfunction(state, lua_tcp_close);
        lua_setfield(state, -2, "__gc");
    }
    lua_setmetatable(state, -2);
    return 1;
}

static int socket_fd(lua_State *state) {
    int fd = *(int *)luaL_checkudata(state, 1, "ut.socket");
    if (fd < 0) return luaL_error(state, "Socket already closed");
    return fd;
}

static int lua_tcp_listen(lua_State *state) {
    return socket_handle(state, ut_tcp_open(path_at(state, 1), luaL_checkinteger(state, 2), 1));
}

static int lua_tcp_connect(lua_State *state) {
    return socket_handle(state, ut_tcp_open(path_at(state, 1), luaL_checkinteger(state, 2), 0));
}

static int lua_tcp_local_port(lua_State *state) {
    int port = ut_tcp_port(socket_fd(state));
    if (port < 0) return luaL_error(state, "No assigned TCP port");
    lua_pushinteger(state, port);
    return 1;
}

static int lua_tcp_accept(lua_State *state) {
    int listener = socket_fd(state), fd;
    do { fd = accept(listener, NULL, NULL); } while (fd < 0 && errno == EINTR);
    return socket_handle(state, fd);
}

static int lua_tcp_send(lua_State *state) {
    size_t n;
    const char *text = luaL_checklstring(state, 2, &n);
    if (ut_tcp_send_bytes(socket_fd(state), text, n)) return luaL_error(state, "TCP write failed");
    return 0;
}

static int lua_tcp_receive(lua_State *state) {
    int fd = socket_fd(state);
    lua_Integer n = luaL_checkinteger(state, 2);
    luaL_argcheck(state, n >= 0, 2, "Negative TCP byte count");
    char *data = lua_newuserdata(state, n);
    if (ut_tcp_recv_bytes(fd, data, n)) return luaL_error(state, "Incomplete or invalid UTF-8 TCP text");
    lua_pushlstring(state, data, n);
    return 1;
}
