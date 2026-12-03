from common_library import thread_start, thread_join


def count():
    return 6 * 7


def double():
    return 2 * 11


def start_count():
    return thread_start(count)


def collect(worker):
    return thread_join(worker)


first = start_count()
second = thread_start(double)
print(collect(first))
print(thread_join(second))
