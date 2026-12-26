/* POSIX threads and blocking TCP streams for C, Objective-C, C++ and SQLite.
 * Define UT_SYSTEM_RAW to let a host map errors to its own diagnostics. */
#ifndef UT_SYSTEM_H
#define UT_SYSTEM_H
#ifndef _XOPEN_SOURCE
#define _XOPEN_SOURCE 700
#endif

#include <errno.h>
#include <netdb.h>
#include <netinet/in.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

static inline int ut_tcp_open(const char *host, int port, int listening) {
    struct addrinfo hints, *addresses, *it;
    char service[6];
    int fd = -1;
    if (port < 0 || port > 65535) return -1;
    memset(&hints, 0, sizeof(hints));
    hints.ai_socktype = SOCK_STREAM;
    snprintf(service, sizeof(service), "%d", port);
    if (getaddrinfo(host, service, &hints, &addresses)) return -1;
    for (it = addresses; it; it = it->ai_next) {
        fd = socket(it->ai_family, it->ai_socktype, it->ai_protocol);
        if (fd == -1) continue;
        if (listening) {
            if (!bind(fd, it->ai_addr, it->ai_addrlen) && !listen(fd, SOMAXCONN)) break;
        } else if (!connect(fd, it->ai_addr, it->ai_addrlen)) break;
        close(fd);
        fd = -1;
    }
    freeaddrinfo(addresses);
    return fd;
}

static inline int ut_tcp_port(int fd) {
    struct sockaddr_storage addr;
    socklen_t length = sizeof(addr);
    if (getsockname(fd, (struct sockaddr *)&addr, &length)) return -1;
    if (addr.ss_family == AF_INET) return ntohs(((struct sockaddr_in *)&addr)->sin_port);
    if (addr.ss_family == AF_INET6) return ntohs(((struct sockaddr_in6 *)&addr)->sin6_port);
    return -1;
}

static inline int ut_tcp_send_bytes(int fd, const char *bytes, size_t len) {
    int flags = 0;
#ifdef MSG_NOSIGNAL
    flags = MSG_NOSIGNAL;
#endif
    while (len) {
        ssize_t n = send(fd, bytes, len, flags);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return -1;
        bytes += n;
        len -= (size_t)n;
    }
    return 0;
}

/* TCP byte counts may end in the middle of a character. Decode only after
 * the full read, rejecting overlong encodings, surrogates and non-scalars. */
static inline int ut_tcp_valid_text(const unsigned char *p, size_t len) {
    while (len) {
        unsigned char lead = *p++;
        --len;
        if (lead < 0x80) continue;
        if (lead < 0xc2 || lead > 0xf4) return 0;
        unsigned int rest = lead < 0xe0 ? 1 : lead < 0xf0 ? 2 : 3;
        if (len < rest || (lead == 0xe0 && *p < 0xa0)
            || (lead == 0xed && *p >= 0xa0)
            || (lead == 0xf0 && *p < 0x90)
            || (lead == 0xf4 && *p >= 0x90)) return 0;
        len -= rest;
        while (rest--) if ((*p++ & 0xc0) != 0x80) return 0;
    }
    return 1;
}

static inline int ut_tcp_recv_bytes(int fd, char *bytes, size_t len) {
    const unsigned char *start = (const unsigned char *)bytes;
    size_t count = len;
    while (len) {
        ssize_t n = recv(fd, bytes, len, 0);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return -1;
        bytes += n;
        len -= (size_t)n;
    }
    return ut_tcp_valid_text(start, count) ? 0 : -1;
}

#ifndef UT_SYSTEM_RAW
typedef int ut_tcp_stream;
typedef int ut_tcp_listener;
typedef struct ut_worker {
    pthread_t thread;
    int (*work)(void);
    int result;
} *ut_thread_handle;

static inline void *ut_run_worker(void *data) {
    ut_thread_handle handle = (ut_thread_handle)data;
    handle->result = handle->work();
    return NULL;
}

static inline ut_thread_handle thread_start(int (*work)(void)) {
    ut_thread_handle handle = (ut_thread_handle)malloc(sizeof(*handle));
    if (!handle) exit(EXIT_FAILURE);
    handle->work = work;
    if (pthread_create(&handle->thread, NULL, ut_run_worker, handle)) exit(EXIT_FAILURE);
    return handle;
}

static inline int thread_join(ut_thread_handle handle) {
    int result;
    if (pthread_join(handle->thread, NULL)) exit(EXIT_FAILURE);
    result = handle->result;
    free(handle);
    return result;
}

static inline int ut_tcp_checked(int value) {
    if (value < 0) exit(EXIT_FAILURE);
    return value;
}

static inline int tcp_local_port(ut_tcp_listener listener) {
    return ut_tcp_checked(ut_tcp_port(listener));
}

static inline ut_tcp_stream tcp_accept(ut_tcp_listener listener) {
    int fd;
    do {
        fd = accept(listener, NULL, NULL);
    } while (fd < 0 && errno == EINTR);
    return ut_tcp_checked(fd);
}

static inline void tcp_close(int fd) {
    ut_tcp_checked(close(fd));
}

#ifdef __cplusplus
#include <string>
inline ut_tcp_listener tcp_listen(const std::string &host, int port) {
    return ut_tcp_checked(ut_tcp_open(host.c_str(), port, 1));
}
inline ut_tcp_stream tcp_connect(const std::string &host, int port) {
    return ut_tcp_checked(ut_tcp_open(host.c_str(), port, 0));
}
inline void tcp_send(ut_tcp_stream fd, const std::string &text) {
    ut_tcp_checked(ut_tcp_send_bytes(fd, text.data(), text.size()));
}
inline std::string tcp_receive(ut_tcp_stream fd, int count) {
    std::string data(ut_tcp_checked(count), '\0');
    ut_tcp_checked(ut_tcp_recv_bytes(fd, data.data(), data.size()));
    return data;
}
#else
#include "common_library.h"
static inline ut_tcp_listener tcp_listen(const char *host, int port) {
    return ut_tcp_checked(ut_tcp_open(host, port, 1));
}
static inline ut_tcp_stream tcp_connect(const char *host, int port) {
    return ut_tcp_checked(ut_tcp_open(host, port, 0));
}
static inline void tcp_send(ut_tcp_stream fd, const char *text) {
    const char *start = text;
    while (*text) {
        if ((unsigned char)*text == 0xff) {
            ut_tcp_checked(ut_tcp_send_bytes(fd, start, (size_t)(text - start)));
            ut_tcp_checked(ut_tcp_send_bytes(fd, "", 1));
            start = text + 1;
        }
        ++text;
    }
    ut_tcp_checked(ut_tcp_send_bytes(fd, start, (size_t)(text - start)));
}
static inline const char *tcp_receive(ut_tcp_stream fd, int count) {
    int i;
    char *data = ut_manage_text(malloc((size_t)ut_tcp_checked(count) + 1))->text;
    ut_tcp_checked(ut_tcp_recv_bytes(fd, data, (size_t)count));
    for (i = 0; i < count; ++i) if (!data[i]) data[i] = (char)0xff;
    data[count] = 0;
    return data;
}
#ifdef __OBJC__
#define threadStart thread_start
#define threadJoin thread_join
#define tcpListen tcp_listen
#define tcpConnect tcp_connect
#define tcpLocalPort tcp_local_port
#define tcpAccept tcp_accept
#define tcpSend tcp_send
#define tcpReceive tcp_receive
#define tcpClose tcp_close
#endif
#endif
#endif
#endif
