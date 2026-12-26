/* gfortran internal procedures are valid until their defining scope exits.
 * The generated main program owns every callback through the matching join. */
#define UT_SYSTEM_RAW
#include "common_library_system.h"
#include <stdint.h>

typedef struct {
    pthread_t thread;
    int64_t (*callback)(void);
    int64_t result;
} ut_fortran_worker;

static void *run(void *data) {
    ut_fortran_worker *worker = data;
    worker->result = worker->callback();
    return NULL;
}

int64_t ut_fortran_start(int64_t (*callback)(void)) {
    ut_fortran_worker *worker = malloc(sizeof(*worker));
    if (!worker) exit(EXIT_FAILURE);
    worker->callback = callback;
    if (pthread_create(&worker->thread, NULL, run, worker)) exit(EXIT_FAILURE);
    return (intptr_t)worker;
}

int64_t ut_fortran_join(int64_t handle) {
    ut_fortran_worker *worker = (ut_fortran_worker *)(intptr_t)handle;
    if (pthread_join(worker->thread, NULL)) exit(EXIT_FAILURE);
    int64_t result = worker->result;
    free(worker);
    return result;
}

int64_t ut_fortran_open(const char *host, int64_t port, int listening) {
    if (port < 0 || port > 65535) exit(EXIT_FAILURE);
    int fd = ut_tcp_open(host, (int)port, listening);
    if (fd < 0) exit(EXIT_FAILURE);
    return fd;
}

int64_t ut_fortran_port(int64_t fd) {
    int port = ut_tcp_port((int)fd);
    if (port < 0) exit(EXIT_FAILURE);
    return port;
}

int64_t ut_fortran_accept(int64_t listener) {
    int fd;
    do { fd = accept((int)listener, NULL, NULL); } while (fd < 0 && errno == EINTR);
    if (fd < 0) exit(EXIT_FAILURE);
    return fd;
}

void ut_fortran_transfer(int64_t fd, char *bytes, int64_t count, int receive) {
    if (count < 0) exit(EXIT_FAILURE);
    int error = receive ? ut_tcp_recv_bytes((int)fd, bytes, (size_t)count)
                        : ut_tcp_send_bytes((int)fd, bytes, (size_t)count);
    if (error) exit(EXIT_FAILURE);
}

void ut_fortran_close(int64_t fd) {
    if (close((int)fd)) exit(EXIT_FAILURE);
}
