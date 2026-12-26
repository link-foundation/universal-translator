#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <inttypes.h>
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

value ut_host_write_file(value path, value contents) {
    const text *data = as_text(contents);
    FILE *file = fopen(as_path(path), "wb");
    if (!file || fwrite(data->bytes, 1, data->length, file) != data->length ||
        fclose(file) == EOF) {
        fail("write file");
    }
    return 0;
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
