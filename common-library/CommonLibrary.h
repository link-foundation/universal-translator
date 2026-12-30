/* Standard streams and files for Objective-C. */
#import "common_library.h"

static inline ut_file_bytes readFileBytes(const char *path) {
    return read_file_bytes(path);
}

static inline void writeFileBytes(const char *path, const ut_file_element *values) {
    write_file_bytes(path, values);
}

static inline const char *readFile(const char *path) { return read_file(path); }

static inline ut_file_lines readFileLines(const char *path) { return read_file_lines(path); }

static inline void writeFile(const char *path, const char *text) { write_file(path, text); }

static inline const char *readLine(void) { return read_line(); }

static inline void printLine(const char *text) { print_line(text); }

static inline void writeText(const char *text) { write_text(text); }

static inline void writeInteger(long long integer) { printf("%lld", integer); }

static inline void endLine(void) { printf("\n"); }

/* Text and path operations share the underlying C implementation. */
static inline const char *readCharacter(void) { return read_character(); }
static inline void appendFile(const char *path, const char *text) { append_file(path, text); }
static inline int isFile(const char *path) { return is_file(path); }
static inline int isDirectory(const char *path) { return is_directory(path); }
static inline int isSymlink(const char *path) { return is_symlink(path); }
static inline ut_file_lines listDirectory(const char *path) { return list_directory(path); }
static inline const char *realPath(const char *path) { return real_path(path); }
static inline long long fileSize(const char *path) { return file_size(path); }
static inline void makeDirectory(const char *path) { make_directory(path); }
static inline void removeFile(const char *path) { remove_file(path); }
static inline void removeDirectory(const char *path) { remove_directory(path); }
static inline void renamePath(const char *path, const char *dest) { rename_path(path, dest); }
static inline int tryTruncateFile(const char *path, long long size) {
    return try_truncate_file(path, size);
}

/* Objective-C uses the C collection storage with camel-case names. */
#define mapCreate map_create
#define mapGet map_get
#define mapGetWide map_get_wide
#define mapGetBoolean map_get_boolean
#define mapGetReal map_get_real
#define mapGetText map_get_text
#define mapHas map_has
#define mapKeys map_keys
#define mapSet map_set
#define mapSetBoolean map_set_boolean
#define mapSetReal map_set_real
#define mapSetText map_set_text
#define mapSize map_size
#define queueCreate queue_create
#define queueDequeue queue_dequeue
#define queueDequeueWide queue_dequeue_wide
#define queueDequeueBoolean queue_dequeue_boolean
#define queueDequeueReal queue_dequeue_real
#define queueDequeueText queue_dequeue_text
#define queueEnqueue queue_enqueue
#define queueEnqueueBoolean queue_enqueue_boolean
#define queueEnqueueReal queue_enqueue_real
#define queueEnqueueText queue_enqueue_text
#define queuePeek queue_peek
#define queuePeekWide queue_peek_wide
#define queuePeekBoolean queue_peek_boolean
#define queuePeekReal queue_peek_real
#define queuePeekText queue_peek_text
#define queueSize queue_size
#define stackCreate stack_create
#define stackPeek stack_peek
#define stackPeekWide stack_peek_wide
#define stackPeekBoolean stack_peek_boolean
#define stackPeekReal stack_peek_real
#define stackPeekText stack_peek_text
#define stackPop stack_pop
#define stackPopWide stack_pop_wide
#define stackPopBoolean stack_pop_boolean
#define stackPopReal stack_pop_real
#define stackPopText stack_pop_text
#define stackPush stack_push
#define stackPushBoolean stack_push_boolean
#define stackPushReal stack_push_real
#define stackPushText stack_push_text
#define stackSize stack_size
