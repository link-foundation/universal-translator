#define _POSIX_C_SOURCE 200809L
#include "common_library.h"
#include <errno.h>
#include <inttypes.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

/* Text is an interned pointer. A text array shares the machine layout
   used for integers: a length word followed by 64-bit values. */
typedef uint64_t value;
typedef struct text {
    struct text *next;
    size_t length;
    char bytes[];
} text;

enum { bucket_count = 1024 };
static text *interned[bucket_count];
static int argument_count;
static char **argument_values;

static void fail(const char *operation) {
    perror(operation);
    exit(EXIT_FAILURE);
}

static void *allocate(size_t bytes) {
    void *result = malloc(bytes);
    if (!result) fail("allocate program data");
    return result;
}

static const text *as_text(value handle) {
    return (const text *)(uintptr_t)handle;
}

static const char *as_path(value handle) {
    const text *path = as_text(handle);
    if (memchr(path->bytes, '\0', path->length)) {
        errno = EINVAL;
        fail("file path contains NUL");
    }
    return path->bytes;
}

value ut_host_text_value(const char *bytes, size_t length) {
    uint64_t hash = UINT64_C(14695981039346656037);
    for (size_t i = 0; i < length; ++i) {
        hash ^= (unsigned char)bytes[i];
        hash *= UINT64_C(1099511628211);
    }
    text **bucket = &interned[hash % bucket_count];
    for (const text *saved = *bucket; saved; saved = saved->next) {
        if (saved->length == length && memcmp(saved->bytes, bytes, length) == 0) {
            return (value)(uintptr_t)saved;
        }
    }
    if (length > SIZE_MAX - sizeof(text) - 1) {
        errno = EOVERFLOW;
        fail("text length");
    }
    text *result = allocate(sizeof(text) + length + 1);
    result->length = length;
    memcpy(result->bytes, bytes, length);
    result->bytes[length] = '\0';
    result->next = *bucket;
    *bucket = result;
    return (value)(uintptr_t)result;
}

void ut_host_print_text_value(value handle) {
    const text *printed = as_text(handle);
    if (fwrite(printed->bytes, 1, printed->length, stdout) != printed->length) {
        fail("write standard output");
    }
}

void ut_host_print_error_text(const char *bytes, size_t length) {
    if (fwrite(bytes, 1, length, stderr) != length || fflush(stderr) == EOF) {
        fail("write standard error");
    }
}

value ut_host_join_text(value left, value right) {
    const text *a = as_text(left);
    const text *b = as_text(right);
    if (a->length > SIZE_MAX - b->length) {
        errno = EOVERFLOW;
        fail("text length");
    }
    const size_t length = a->length + b->length;
    char *bytes = allocate(length ? length : 1);
    memcpy(bytes, a->bytes, a->length);
    memcpy(bytes + a->length, b->bytes, b->length);
    value result = ut_host_text_value(bytes, length);
    free(bytes);
    return result;
}

value ut_host_show_integer(int64_t number) {
    char bytes[32];
    int length = snprintf(bytes, sizeof(bytes), "%" PRId64, number);
    return ut_host_text_value(bytes, (size_t)length);
}

#ifndef UT_REPLAY_RANDOM
value ut_host_random_below(value limit) {
    if (limit == 0 || limit > INT32_MAX) {
        errno = EINVAL;
        fail("machine random draw bound");
    }
    static int seeded;
    if (!seeded) {
        srand((unsigned)time(NULL) ^ (unsigned)getpid());
        seeded = 1;
    }

    const uint64_t radix = (uint64_t)RAND_MAX + 1;
    uint64_t space = radix;
    while (space < limit) space *= radix;
    const uint64_t accepted = space - space % limit;
    uint64_t sample;
    do {
        sample = 0;
        for (uint64_t weight = space; weight > 1; weight /= radix) {
            sample = sample * radix + (unsigned)rand();
        }
    } while (sample >= accepted);
    return sample % limit;
}
#endif

value ut_host_text_utf8_length(value handle) {
    return as_text(handle)->length;
}

value ut_host_text_scalar_length(value handle) {
    const text *input = as_text(handle);
    value count = 0;
    for (size_t i = 0; i < input->length; ++i) {
        unsigned char byte = (unsigned char)input->bytes[i];
        count += (byte & 0xc0) != 0x80;
    }
    return count;
}

value ut_host_text_utf16_length(value handle) {
    const text *input = as_text(handle);
    value count = 0;
    for (size_t i = 0; i < input->length; ++i) {
        unsigned char byte = (unsigned char)input->bytes[i];
        count += (byte & 0xc0) != 0x80;
        count += byte >= 0xf0;
    }
    return count;
}

value ut_host_text_scalar_at(value handle, int64_t index) {
    const text *input = as_text(handle);
    for (size_t start = 0; index >= 0 && start < input->length; --index) {
        size_t end = start + 1;
        while (end < input->length &&
               ((unsigned char)input->bytes[end] & 0xc0) == 0x80) {
            ++end;
        }
        if (index == 0) return ut_host_text_value(input->bytes + start, end - start);
        start = end;
    }
    return ut_host_text_value("", 0);
}

// A half-open scalar interval, clipped to the input. The byte offsets
// also cover embedded NULs without treating them as terminators.
value ut_host_text_scalar_slice(value handle, int64_t start, int64_t end) {
    const text *input = as_text(handle);
    if (start < 0) start = 0;
    if (end <= start) return ut_host_text_value("", 0);
    size_t first = input->length;
    int64_t position = 0;
    for (size_t i = 0; i < input->length; ++i) {
        if (((unsigned char)input->bytes[i] & 0xc0) == 0x80) continue;
        if (position == start) first = i;
        if (position == end) return ut_host_text_value(input->bytes + first, i - first);
        ++position;
    }
    return ut_host_text_value(input->bytes + first, input->length - first);
}

int64_t ut_host_text_scalar_compare(value left, value right) {
    const text *a = as_text(left);
    const text *b = as_text(right);
    const size_t common = a->length < b->length ? a->length : b->length;
    // UTF-8 byte order preserves scalar order, including across widths.
    const int order = memcmp(a->bytes, b->bytes, common);
    if (order != 0) return (order > 0) - (order < 0);
    return (a->length > b->length) - (a->length < b->length);
}

int64_t ut_host_read_byte(void) {
    if (fflush(stdout) == EOF) fail("flush standard output");
    int byte = fgetc(stdin);
    if (byte == EOF && ferror(stdin)) fail("read standard input");
    return byte == EOF ? -1 : byte;
}

value ut_host_write_byte(value byte) {
    if (fputc((unsigned char)byte, stdout) == EOF) fail("write standard output");
    return 0;
}

value ut_host_read_character(void) {
    if (fflush(stdout) == EOF) fail("flush standard output");
    int lead = fgetc(stdin);
    if (lead == EOF) {
        if (ferror(stdin)) fail("read standard input");
        return ut_host_text_value("", 0);
    }
    size_t width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4;
    char bytes[4] = {(char)lead};
    if (fread(bytes + 1, 1, width - 1, stdin) != width - 1) {
        if (feof(stdin)) errno = EILSEQ;
        fail("read UTF-8 character");
    }
    return ut_host_text_value(bytes, width);
}

value ut_host_read_line(void) {
    if (fflush(stdout) == EOF) fail("flush standard output");
    char *line = NULL;
    size_t capacity = 0;
    ssize_t count = getline(&line, &capacity, stdin);
    if (count < 0 && !feof(stdin)) fail("read standard input");
    if (count > 0 && line[count - 1] == '\n') {
        --count;
        if (count > 0 && line[count - 1] == '\r') --count;
    }
    value result = count > 0 ? ut_host_text_value(line, (size_t)count)
                             : ut_host_text_value("", 0);
    free(line);
    return result;
}

value ut_host_read_file(value path) {
    FILE *file = fopen(as_path(path), "rb");
    if (!file) fail("read file");
    char *bytes = NULL;
    size_t length = 0;
    size_t capacity = 0;
    char chunk[4096];
    for (;;) {
        size_t count = fread(chunk, 1, sizeof(chunk), file);
        if (!count) break;
        if (length > SIZE_MAX - count) {
            errno = EOVERFLOW;
            fail("file length");
        }
        if (length + count > capacity) {
            capacity = capacity <= SIZE_MAX / 2 ? capacity * 2 : SIZE_MAX;
            if (capacity < length + count) capacity = length + count;
            char *enlarged = realloc(bytes, capacity);
            if (!enlarged) fail("read file");
            bytes = enlarged;
        }
        memcpy(bytes + length, chunk, count);
        length += count;
    }
    if (ferror(file) || fclose(file) == EOF) fail("read file");
    value result = ut_host_text_value(bytes ? bytes : "", length);
    free(bytes);
    return result;
}

static value *make_array(size_t count) {
    if (count >= SIZE_MAX / sizeof(value)) {
        errno = EOVERFLOW;
        fail("array length");
    }
    value *words = allocate((count + 1) * sizeof(value));
    words[0] = count;
    return words + 1;
}

value *ut_host_text_scalar_characters(value handle) {
    const text *input = as_text(handle);
    value *items = make_array(ut_host_text_scalar_length(handle));
    size_t index = 0;
    for (size_t start = 0; start < input->length; ++start) {
        if (((unsigned char)input->bytes[start] & 0xc0) == 0x80) continue;
        size_t end = start + 1;
        while (end < input->length &&
               ((unsigned char)input->bytes[end] & 0xc0) == 0x80) {
            ++end;
        }
        items[index++] = ut_host_text_value(input->bytes + start, end - start);
    }
    return items;
}

value *ut_host_read_file_bytes(value path) {
    /* The host read retains the raw bytes and their explicit length. */
    const text *file = as_text(ut_host_read_file(path));
    value *items = make_array(file->length);
    for (size_t i = 0; i < file->length; ++i) {
        items[i] = (unsigned char)file->bytes[i];
    }
    return items;
}

value ut_host_write_file_bytes(value path, const value *items) {
    size_t count = items[-1];
    unsigned char *bytes = allocate(count ? count : 1);
    /* Check every item before opening (and possibly truncating) the file. */
    for (size_t i = 0; i < count; ++i) {
        if (items[i] > 255) {
            errno = ERANGE;
            fail("file byte");
        }
        bytes[i] = (unsigned char)items[i];
    }
    FILE *file = fopen(as_path(path), "wb");
    if (!file || fwrite(bytes, 1, count, file) != count || fclose(file) == EOF) {
        fail("write file bytes");
    }
    free(bytes);
    return 0;
}

value *ut_host_read_file_lines(value path) {
    const text *file = as_text(ut_host_read_file(path));
    const char *start = file->bytes;
    const char *end = start + file->length;
    size_t count = start < end && end[-1] != '\n';
    for (const char *p = start; p < end; ++p) {
        if (*p == '\n') ++count;
    }
    value *items = make_array(count);
    for (size_t i = 0; i < count; ++i) {
        const char *newline = memchr(start, '\n', (size_t)(end - start));
        const char *line_end = newline ? newline : end;
        if (newline && line_end > start && line_end[-1] == '\r') --line_end;
        items[i] = ut_host_text_value(start, (size_t)(line_end - start));
        if (newline) start = newline + 1;
    }
    return items;
}

/* Machine text carries its length, including embedded zero bytes. */
static value store_file(value path, value contents, const char *mode, const char *operation) {
    const text *data = as_text(contents);
    FILE *file = fopen(as_path(path), mode);
    if (!file || fwrite(data->bytes, 1, data->length, file) != data->length ||
        fclose(file) == EOF) {
        fail(operation);
    }
    return 0;
}

value ut_host_write_file(value path, value contents) {
    return store_file(path, contents, "wb", "write file");
}

value ut_host_append_file(value path, value contents) {
    return store_file(path, contents, "ab", "append file");
}

value ut_host_is_file(value path) {
    return is_file(as_path(path));
}

value ut_host_is_directory(value path) {
    return is_directory(as_path(path));
}

value ut_host_is_symlink(value path) {
    return is_symlink(as_path(path));
}

value *ut_host_list_directory(value path) {
    ut_file_lines entries = list_directory(as_path(path));
    size_t count = (size_t)ut_file_length(entries);
    value *items = make_array(count);
    for (size_t i = 0; i < count; ++i) {
        items[i] = ut_host_text_value(entries[i], strlen(entries[i]));
    }
    return items;
}

value ut_host_real_path(value path) {
    const char *resolved = real_path(as_path(path));
    return ut_host_text_value(resolved, strlen(resolved));
}

value ut_host_file_size(value path) {
    return file_size(as_path(path));
}

value ut_host_make_directory(value path) {
    make_directory(as_path(path));
    return 0;
}

value ut_host_remove_file(value path) {
    remove_file(as_path(path));
    return 0;
}

value ut_host_remove_directory(value path) {
    remove_directory(as_path(path));
    return 0;
}

value ut_host_rename_path(value path, value destination) {
    rename_path(as_path(path), as_path(destination));
    return 0;
}

value ut_host_try_truncate_file(value path, int64_t size) {
    return try_truncate_file(as_path(path), size);
}

void ut_host_start(int argc, char **argv) {
    argument_count = argc;
    argument_values = argv;
}

value *ut_host_process_arguments(value include_program) {
    int first = include_program || argument_count == 0 ? 0 : 1;
    size_t count = (size_t)(argument_count - first);
    value *items = make_array(count);
    for (size_t i = 0; i < count; ++i) {
        const char *argument = argument_values[i + (size_t)first];
        items[i] = ut_host_text_value(argument, strlen(argument));
    }
    return items;
}

value ut_host_show_boolean(value flag) {
    return flag ? ut_host_text_value("true", 4) : ut_host_text_value("false", 5);
}

value ut_host_absolute_integer(value input) {
    return input >> 63 ? 0 - input : input;
}

value ut_host_absolute_real(value bits) {
    return bits & UINT64_C(0x7fffffffffffffff);
}

/* Stack and queue operations both remove from the head. Map entries are
   kept in scalar key order so map_keys always returns a sorted snapshot. */
typedef struct entry {
    struct entry *next;
    value key, item;
} entry;

typedef struct {
    entry *head, *tail;
    size_t count;
} collection;

static value new_collection(void) {
    collection *items = allocate(sizeof(collection));
    *items = (collection){0};
    return (value)(uintptr_t)items;
}

static collection *items_of(value handle) {
    return (collection *)(uintptr_t)handle;
}

static void insert_item(collection *items, entry **slot, value key, value item) {
    entry *added = allocate(sizeof(entry));
    *added = (entry){*slot, key, item};
    *slot = added;
    if (!added->next) items->tail = added;
    items->count++;
}

static value first_item(value handle, int remove) {
    collection *items = items_of(handle);
    entry *first = items->head;
    if (!first) {
        errno = ENOENT;
        fail("collection is empty");
    }
    value item = first->item;
    if (remove) {
        items->head = first->next;
        if (--items->count == 0) items->tail = NULL;
        free(first);
    }
    return item;
}

value ut_host_stack_create(void) { return new_collection(); }
value ut_host_stack_size(value handle) { return items_of(handle)->count; }
value ut_host_stack_peek(value handle) { return first_item(handle, 0); }
value ut_host_stack_pop(value handle) { return first_item(handle, 1); }
value ut_host_stack_push(value handle, value item) {
    collection *items = items_of(handle);
    insert_item(items, &items->head, 0, item);
    return 0;
}

value ut_host_queue_create(void) { return new_collection(); }
value ut_host_queue_size(value handle) { return items_of(handle)->count; }
value ut_host_queue_peek(value handle) { return first_item(handle, 0); }
value ut_host_queue_dequeue(value handle) { return first_item(handle, 1); }
value ut_host_queue_enqueue(value handle, value item) {
    collection *items = items_of(handle);
    insert_item(items, items->tail ? &items->tail->next : &items->head, 0, item);
    return 0;
}

static entry **map_slot(collection *items, value key) {
    entry **slot = &items->head;
    while (*slot && ut_host_text_scalar_compare((*slot)->key, key) < 0) {
        slot = &(*slot)->next;
    }
    return slot;
}

value ut_host_map_create(void) { return new_collection(); }
value ut_host_map_size(value handle) { return items_of(handle)->count; }
value ut_host_map_has(value handle, value key) {
    entry *found = *map_slot(items_of(handle), key);
    return found && found->key == key;
}

value ut_host_map_get(value handle, value key) {
    entry *found = *map_slot(items_of(handle), key);
    if (!found || found->key != key) {
        errno = ENOENT;
        fail("map key is absent");
    }
    return found->item;
}

value ut_host_map_set(value handle, value key, value item) {
    collection *items = items_of(handle);
    entry **slot = map_slot(items, key);
    if (*slot && (*slot)->key == key) (*slot)->item = item;
    else insert_item(items, slot, key, item);
    return 0;
}

value *ut_host_map_keys(value handle) {
    collection *items = items_of(handle);
    value *keys = make_array(items->count);
    size_t i = 0;
    for (entry *e = items->head; e; e = e->next) keys[i++] = e->key;
    return keys;
}

/* LLVM passes doubles in floating-point registers. */
static value as_bits(double number) {
    value bits;
    memcpy(&bits, &number, sizeof(bits));
    return bits;
}

static double as_double(value bits) {
    double number;
    memcpy(&number, &bits, sizeof(bits));
    return number;
}

double ut_host_power_integer_real_f64(int64_t base, double exponent) {
    return pow((double)base, exponent);
}
double ut_host_power_real_f64(double base, double exponent) {
    return pow(base, exponent);
}
value ut_host_power_integer_real(int64_t base, value exponent) {
    return as_bits(ut_host_power_integer_real_f64(base, as_double(exponent)));
}
value ut_host_power_real(value base, value exponent) {
    return as_bits(ut_host_power_real_f64(as_double(base), as_double(exponent)));
}

double ut_host_absolute_real_f64(double x) { return as_double(ut_host_absolute_real(as_bits(x))); }
value ut_host_stack_push_f64(value h, double x) { return ut_host_stack_push(h, as_bits(x)); }
double ut_host_stack_pop_f64(value h) { return as_double(ut_host_stack_pop(h)); }
double ut_host_stack_peek_f64(value h) { return as_double(ut_host_stack_peek(h)); }
value ut_host_queue_enqueue_f64(value h, double x) { return ut_host_queue_enqueue(h, as_bits(x)); }
double ut_host_queue_dequeue_f64(value h) { return as_double(ut_host_queue_dequeue(h)); }
double ut_host_queue_peek_f64(value h) { return as_double(ut_host_queue_peek(h)); }
value ut_host_map_set_f64(value h, value key, double x) { return ut_host_map_set(h, key, as_bits(x)); }
double ut_host_map_get_f64(value h, value key) { return as_double(ut_host_map_get(h, key)); }

/* Keep descriptors private. An arbitrary machine integer must never allow
   a close operation on stdin, stdout or another host resource. */
#define UT_SYSTEM_RAW
#include "common_library_system.h"

typedef struct machine_socket {
    struct machine_socket *next;
    int fd;
    value handle;
} machine_socket;

static machine_socket *sockets;
static value last_socket;

static value store_socket(int fd) {
    if (fd < 0) fail("open TCP socket");
    machine_socket *entry = allocate(sizeof(*entry));
    entry->fd = fd;
    entry->handle = ++last_socket;
    entry->next = sockets;
    sockets = entry;
    return entry->handle;
}

static machine_socket **find_socket(value handle) {
    machine_socket **entry = &sockets;
    while (*entry && (*entry)->handle != handle) entry = &(*entry)->next;
    if (!*entry) {
        errno = EBADF;
        fail("invalid TCP handle");
    }
    return entry;
}

static int socket_fd(value handle) {
    return (*find_socket(handle))->fd;
}

static value open_socket(value host, value port, int listening) {
    if (port > 65535) {
        errno = EINVAL;
        fail("invalid TCP port");
    }
    return store_socket(ut_tcp_open(as_path(host), (int)port, listening));
}

value ut_host_tcp_listen(value host, value port) { return open_socket(host, port, 1); }
value ut_host_tcp_connect(value host, value port) { return open_socket(host, port, 0); }

value ut_host_tcp_local_port(value handle) {
    int port = ut_tcp_port(socket_fd(handle));
    if (port < 0) fail("read TCP port");
    return (value)port;
}

value ut_host_tcp_accept(value handle) {
    int fd;
    do { fd = accept(socket_fd(handle), NULL, NULL); } while (fd < 0 && errno == EINTR);
    return store_socket(fd);
}

value ut_host_tcp_send(value handle, value message) {
    const text *data = as_text(message);
    if (ut_tcp_send_bytes(socket_fd(handle), data->bytes, data->length)) fail("send TCP data");
    return 0;
}

value ut_host_tcp_receive(value handle, value count) {
    if (count > INT64_MAX) {
        errno = EINVAL;
        fail("invalid TCP length");
    }
    char *bytes = allocate(count ? count : 1);
    if (ut_tcp_recv_bytes(socket_fd(handle), bytes, count)) fail("receive TCP data");
    value result = ut_host_text_value(bytes, count);
    free(bytes);
    return result;
}

value ut_host_tcp_close(value handle) {
    machine_socket **link = find_socket(handle);
    machine_socket *entry = *link;
    if (close(entry->fd)) fail("close TCP socket");
    *link = entry->next;
    free(entry);
    return 0;
}

typedef struct machine_worker {
    struct machine_worker *next;
    pthread_t thread;
    value (*dispatch)(value);
    value handle, tag, result;
} machine_worker;

static machine_worker *workers;
static value last_worker;

static void *run_worker(void *arg) {
    machine_worker *job = arg;
    job->result = job->dispatch(job->tag);
    return NULL;
}

value ut_host_thread_start(value tag, value (*dispatch)(value)) {
    machine_worker *job = allocate(sizeof(*job));
    job->tag = tag;
    job->dispatch = dispatch;
    job->handle = ++last_worker;
    job->next = workers;
    workers = job;
    int error = pthread_create(&job->thread, NULL, run_worker, job);
    if (error) {
        errno = error;
        fail("start worker");
    }
    return job->handle;
}

value ut_host_thread_join(value handle) {
    machine_worker **link = &workers;
    while (*link && (*link)->handle != handle) link = &(*link)->next;
    machine_worker *job = *link;
    if (!job) {
        errno = EINVAL;
        fail("invalid worker handle");
    }
    int error = pthread_join(job->thread, NULL);
    if (error) {
        errno = error;
        fail("join worker");
    }
    value result = job->result;
    *link = job->next;
    free(job);
    return result;
}
