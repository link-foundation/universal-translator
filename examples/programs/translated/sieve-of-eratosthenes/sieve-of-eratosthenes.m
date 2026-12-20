/* Arrays carry their logical lengths. */
typedef int ut_array_length;
enum { ut_empty_array = 1 };

/* Checked storage for local arrays. */
#include <limits.h>
#include <stdint.h>
#include <stdlib.h>

struct ut_heap_buffer {
    void *data;
    long long length;
    long long capacity;
};

#if defined(__GNUC__) || defined(__clang__)
static void ut_heap_release(struct ut_heap_buffer *item) {
    free(item->data);
}
#define ut_heap_lifetime __attribute__((cleanup(ut_heap_release)))
#else
/* On compilers without scoped cleanup, release retained buffers at exit. */
static struct ut_heap_entry {
    struct ut_heap_entry *next;
    void *data;
} *ut_heap_head;
static void ut_heap_release(void) {
    while (ut_heap_head != NULL) {
        struct ut_heap_entry *item = ut_heap_head;
        ut_heap_head = item->next;
        free(item->data);
        free(item);
    }
}
#define ut_heap_lifetime
#endif

static struct ut_heap_buffer ut_heap_allocate(long long length, int padding, size_t width) {
    if (length < 0 || length > INT_MAX - padding) abort();
    size_t count = (size_t)length + padding;
    if (count > SIZE_MAX / width) abort();
    void *data = malloc(count * width);
    if (!data) abort();
#if !defined(__GNUC__) && !defined(__clang__)
    struct ut_heap_entry *item = malloc(sizeof(*item));
    if (!item || (!ut_heap_head && atexit(ut_heap_release) != 0)) abort();
    item->next = ut_heap_head;
    item->data = data;
    ut_heap_head = item;
#endif
    return (struct ut_heap_buffer){data, length, (long long)count};
}

#define ut_heap_declare(T, a, n, p) \
    ut_heap_lifetime struct ut_heap_buffer ut_heap_local_##a = ut_heap_allocate((n), (p), sizeof(T)); \
    T *a = ut_heap_local_##a.data
#define ut_heap_i32(a, n, p) ut_heap_declare(int, a, n, p)
#define ut_heap_i64(a, n, p) ut_heap_declare(long long, a, n, p)
#define ut_heap_real(a, n, p) ut_heap_declare(double, a, n, p)
#define ut_heap_text(a, n, p) ut_heap_declare(const char *, a, n, p)
#define ut_heap_size(a) ((int)ut_heap_local_##a.capacity)
#define ut_heap_write(path, a) ut_write_bytes((path), (a), (size_t)ut_heap_local_##a.length)

/* Sieve of Eratosthenes in Objective-C: the primes up to 100 */

#import <stdio.h>

int main(void) {
    int limit = 100;
    ut_heap_i32(isPrime, limit + 1, ut_empty_array);
    for (int index = 0; index < limit + 1; index++) {
        isPrime[index] = 1;
    }
    isPrime[0] = 0;
    isPrime[1] = 0;
    for (int number = 2; number < limit + 1; number++) {
        if (isPrime[number] == 1) {
            printf("%d\n", number);
            int multiple = number * number;
            while (multiple <= limit) {
                isPrime[multiple] = 0;
                multiple += number;
            }
        }
    }
    return 0;
}
