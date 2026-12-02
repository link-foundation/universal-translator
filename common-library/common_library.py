"""Output and collection operations of the common library for Python."""

import sys
from collections import deque


def print_line(text):
    sys.stdout.write(text + "\n")


def write_text(text):
    sys.stdout.write(text)


def write_integer(integer):
    sys.stdout.write(str(integer))


def end_line():
    sys.stdout.write("\n")


def map_create():
    return {}


def map_set(values, key, value):
    values[key] = value


def map_get(values, key):
    return values[key]


def map_has(values, key):
    return key in values


def map_keys(values):
    return sorted(values)


map_size = len
stack_create = list


def stack_push(values, value):
    values.append(value)


def stack_pop(values):
    return values.pop()


def stack_peek(values):
    return values[-1]


stack_size = len
queue_create = deque
queue_enqueue = stack_push


def queue_dequeue(values):
    return values.popleft()


def queue_peek(values):
    return values[0]


queue_size = len
