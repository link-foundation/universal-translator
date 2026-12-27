/* OpenGML external_define uses doubles and NUL-terminated UTF-8 strings.
 * The interpreter remains single threaded in each forked process. */
#define UT_SYSTEM_RAW
#include "common_library_system.h"
#include "common_library.h"
#include <sys/wait.h>
#include <limits.h>
#include <stdio.h>

/* Share stdio buffering between scalar and line input. Passing an octet as
 * a number keeps embedded NUL distinct from both an empty string and EOF. */
double ut_gml_read_byte(void) {
    int byte = getchar();
    if (byte == EOF && ferror(stdin)) exit(EXIT_FAILURE);
    return byte;
}

static int checked(int value) {
    if (value < 0) exit(EXIT_FAILURE);
    return value;
}

static int natural(double value) {
    if (!(value >= 0 && value <= INT_MAX) || (int)value != value)
        exit(EXIT_FAILURE);
    return (int)value;
}

/* Process status is an unsigned byte in the portable C entry subset. */
double ut_gml_exit(double status) {
    if (status > 255) exit(EXIT_FAILURE);
    exit(natural(status));
}

/* Binary reads, like C getchar, use a single sentinel for EOF and errors. */
double ut_gml_read_octet(void) {
    int byte = getchar();
    return byte == EOF ? -1 : byte;
}

double ut_gml_write_byte(double value) {
    if (value > 255) exit(EXIT_FAILURE);
    return putchar(natural(value));
}

/* The FFI passes a C string. Check the original byte count before any
 * operation so a path containing NUL cannot select a different file. */
static const char *gml_path(const char *path, double bytes) {
    if (!path || strlen(path) != (size_t)natural(bytes)) exit(EXIT_FAILURE);
    return path;
}

double ut_gml_is_file(const char *path, double bytes) {
    return is_file(gml_path(path, bytes));
}
double ut_gml_is_directory(const char *path, double bytes) {
    return is_directory(gml_path(path, bytes));
}
double ut_gml_is_symlink(const char *path, double bytes) {
    return is_symlink(gml_path(path, bytes));
}
double ut_gml_file_size(const char *path, double bytes) {
    long long size = file_size(gml_path(path, bytes));
    if (size > 9007199254740991LL) exit(EXIT_FAILURE);
    return (double)size;
}
const char *ut_gml_real_path(const char *path, double bytes) {
    return real_path(gml_path(path, bytes));
}
double ut_gml_make_directory(const char *path, double bytes) {
    make_directory(gml_path(path, bytes));
    return 0;
}
double ut_gml_remove_directory(const char *path, double bytes) {
    remove_directory(gml_path(path, bytes));
    return 0;
}
double ut_gml_remove_file(const char *path, double bytes) {
    remove_file(gml_path(path, bytes));
    return 0;
}
double ut_gml_rename_path(const char *path, double bytes, const char *dest, double length) {
    rename_path(gml_path(path, bytes), gml_path(dest, length));
    return 0;
}
double ut_gml_try_truncate_file(const char *path, double bytes, double size) {
    if (!(size >= 0 && size <= 9007199254740991.0) || (long long)size != size) return 0;
    return try_truncate_file(gml_path(path, bytes), (long long)size);
}

/* The single-threaded script copies a sorted snapshot before returning
 * control to its caller. No delimiter can collide with a file name. */
static ut_file_lines entries;
double ut_gml_list_directory(const char *path, double bytes) {
    entries = list_directory(gml_path(path, bytes));
    return ut_file_length(entries);
}
const char *ut_gml_entry(double index) {
    int i = natural(index);
    if (!entries || i >= ut_file_length(entries)) exit(EXIT_FAILURE);
    return entries[i];
}

typedef struct worker {
    pid_t pid;
    int input;
    struct worker *next;
} worker;
static worker *pending;
static int result_pipe = -1;

double ut_gml_start(void) {
    int pair[2];
    checked(pipe(pair));
    fflush(NULL);
    pid_t pid = checked(fork());
    if (!pid) {
        close(pair[0]);
        result_pipe = pair[1];
        return 0;
    }
    close(pair[1]);
    worker *child = malloc(sizeof(*child));
    if (!child) exit(EXIT_FAILURE);
    *child = (worker){pid, pair[0], pending};
    pending = child;
    return pid;
}

double ut_gml_finish(double result) {
    if (result_pipe < 0) exit(EXIT_FAILURE);
    ssize_t n;
    do {
        n = write(result_pipe, &result, sizeof(result));
    } while (n < 0 && errno == EINTR);
    _exit(n == sizeof(result) ? EXIT_SUCCESS : EXIT_FAILURE);
}

double ut_gml_join(double handle) {
    pid_t pid = natural(handle);
    worker **entry = &pending;
    while (*entry && (*entry)->pid != pid) entry = &(*entry)->next;
    if (!*entry) exit(EXIT_FAILURE);
    worker *child = *entry;
    *entry = child->next;
    double result;
    ssize_t n;
    do {
        n = read(child->input, &result, sizeof(result));
    } while (n < 0 && errno == EINTR);
    close(child->input);
    free(child);
    int status;
    pid_t done;
    do {
        done = waitpid(pid, &status, 0);
    } while (done < 0 && errno == EINTR);
    if (done != pid || !WIFEXITED(status) || WEXITSTATUS(status) || n != sizeof(result))
        exit(EXIT_FAILURE);
    return result;
}

double ut_gml_listen(const char *host, double port) {
    return checked(ut_tcp_open(host, natural(port), 1));
}
double ut_gml_connect(const char *host, double port) {
    return checked(ut_tcp_open(host, natural(port), 0));
}
double ut_gml_local_port(double fd) {
    return checked(ut_tcp_port(natural(fd)));
}
double ut_gml_accept(double fd) {
    int accepted;
    do {
        accepted = accept(natural(fd), NULL, NULL);
    } while (accepted < 0 && errno == EINTR);
    return checked(accepted);
}
double ut_gml_send(double fd, const char *text) {
    return checked(ut_tcp_send_bytes(natural(fd), text, strlen(text)));
}
const char *ut_gml_receive(double fd, double count) {
    static char *buffer;
    size_t n = natural(count);
    free(buffer);
    buffer = malloc(n + 1);
    if (!buffer) exit(EXIT_FAILURE);
    checked(ut_tcp_recv_bytes(natural(fd), buffer, n));
    if (memchr(buffer, 0, n)) exit(EXIT_FAILURE);
    buffer[n] = 0;
    return buffer;
}
double ut_gml_close(double fd) {
    return checked(close(natural(fd)));
}
