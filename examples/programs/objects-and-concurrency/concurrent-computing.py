from common_library import thread_start, thread_join


def count():
    return 6 * 7


def double():
    return 2 * 11


first = thread_start(count)
second = thread_start(double)
print(thread_join(first))
print(thread_join(second))
