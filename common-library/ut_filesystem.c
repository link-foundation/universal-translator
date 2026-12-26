/* POSIX path operations for Lua 5.1 and later. Share the C library's
 * predicates and regular-file truncation, but return owned Lua strings
 * and raise Lua errors for failed operations so callers can use pcall. */
#include "common_library.h"
#include <lua.h>
#include <lauxlib.h>

static const char *path_at(lua_State *state, int index) {
    size_t length;
    const char *path = luaL_checklstring(state, index, &length);
    luaL_argcheck(state, strlen(path) == length, index, "NUL in path");
    return path;
}

static int path_error(lua_State *state, const char *path) {
    return luaL_error(state, "%s: %s", path, strerror(errno));
}

static int lua_is_file(lua_State *state) {
    lua_pushboolean(state, is_file(path_at(state, 1)));
    return 1;
}

static int lua_is_directory(lua_State *state) {
    lua_pushboolean(state, is_directory(path_at(state, 1)));
    return 1;
}

static int lua_is_symlink(lua_State *state) {
    lua_pushboolean(state, is_symlink(path_at(state, 1)));
    return 1;
}

static int include_name(const struct dirent *entry) {
    return strcmp(entry->d_name, ".") && strcmp(entry->d_name, "..");
}

/* Valid UTF-8 byte order agrees with Unicode scalar order, independently
 * of the process locale and the collation used by Lua's table.sort. */
static int compare_names(const struct dirent **left, const struct dirent **right) {
    return strcmp((*left)->d_name, (*right)->d_name);
}

static int lua_list_directory(lua_State *state) {
    const char *path = path_at(state, 1);
    struct dirent **entries;
    int count = scandir(path, &entries, include_name, compare_names);
    if (count < 0) return path_error(state, path);
    lua_createtable(state, count, 0);
    for (int i = 0; i < count; ++i) {
        lua_pushstring(state, entries[i]->d_name);
        free(entries[i]);
        lua_rawseti(state, -2, i + 1);
    }
    free(entries);
    return 1;
}

static int lua_real_path(lua_State *state) {
    const char *path = path_at(state, 1);
    char *resolved = realpath(path, NULL);
    if (!resolved) return path_error(state, path);
    lua_pushstring(state, resolved);
    free(resolved);
    return 1;
}

static int lua_file_size(lua_State *state) {
    const char *path = path_at(state, 1);
    struct stat info;
    if (stat(path, &info) != 0) return path_error(state, path);
    if (info.st_size > 9007199254740991LL)
        return luaL_error(state, "File size exceeds the portable integer range");
    lua_pushinteger(state, (lua_Integer)info.st_size);
    return 1;
}

static int lua_make_directory(lua_State *state) {
    const char *path = path_at(state, 1);
    if (mkdir(path, 0777) != 0 && !(errno == EEXIST && is_directory(path)))
        return path_error(state, path);
    return 0;
}

static int lua_remove_file(lua_State *state) {
    const char *path = path_at(state, 1);
    return unlink(path) == 0 ? 0 : path_error(state, path);
}

static int lua_remove_directory(lua_State *state) {
    const char *path = path_at(state, 1);
    return rmdir(path) == 0 ? 0 : path_error(state, path);
}

static int lua_rename_path(lua_State *state) {
    const char *path = path_at(state, 1);
    return rename(path, path_at(state, 2)) == 0 ? 0 : path_error(state, path);
}

static int lua_try_truncate_file(lua_State *state) {
    const char *path = path_at(state, 1);
    lua_Number size = luaL_checknumber(state, 2);
    lua_pushboolean(state, size >= 0 && size <= 9007199254740991LL
        && (long long)size == size && try_truncate_file(path, (long long)size));
    return 1;
}

#include "lua_system.h"

int luaopen_ut_filesystem(lua_State *state) {
    static const luaL_Reg operations[] = {
        { "is_file", lua_is_file },
        { "is_directory", lua_is_directory },
        { "is_symlink", lua_is_symlink },
        { "list_directory", lua_list_directory },
        { "real_path", lua_real_path },
        { "file_size", lua_file_size },
        { "make_directory", lua_make_directory },
        { "remove_file", lua_remove_file },
        { "remove_directory", lua_remove_directory },
        { "rename_path", lua_rename_path },
        { "try_truncate_file", lua_try_truncate_file },
        { "thread_start", lua_thread_start },
        { "thread_join", lua_thread_join },
        { "tcp_listen", lua_tcp_listen },
        { "tcp_local_port", lua_tcp_local_port },
        { "tcp_accept", lua_tcp_accept },
        { "tcp_connect", lua_tcp_connect },
        { "tcp_send", lua_tcp_send },
        { "tcp_receive", lua_tcp_receive },
        { "tcp_close", lua_tcp_close },
        { NULL, NULL }
    };
    lua_newtable(state);
#if LUA_VERSION_NUM == 501
    luaL_register(state, NULL, operations);
#else
    luaL_setfuncs(state, operations, 0);
#endif
    return 1;
}
