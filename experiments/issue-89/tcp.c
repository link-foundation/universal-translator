#define UT_SYSTEM_RAW
#include "common_library_system.h"
#include <assert.h>

int main(void) {
    int peers[2];
    char buffer[8];
    assert(socketpair(AF_UNIX, SOCK_STREAM, 0, peers) == 0);
    const char text[] = "a\0\xc3\xa9\xf0\x9f\x8d\x8e";
    assert(!ut_tcp_send_bytes(peers[0], text, sizeof(buffer)));
    assert(!ut_tcp_recv_bytes(peers[1], buffer, sizeof(buffer)));
    assert(!memcmp(buffer, text, sizeof(buffer)));
    const char *invalid[] = {"\xc3", "\xc0\xaf", "\xed\xa0\x80", "\xf4\x90\x80\x80"};
    for (size_t i = 0; i < sizeof(invalid) / sizeof(*invalid); i++) {
        size_t length = strlen(invalid[i]);
        assert(!ut_tcp_send_bytes(peers[0], invalid[i], length));
        assert(ut_tcp_recv_bytes(peers[1], buffer, length) == -1);
    }
    assert(close(peers[0]) == 0);
    assert(ut_tcp_recv_bytes(peers[1], buffer, 1) == -1);
    assert(close(peers[1]) == 0);
}
