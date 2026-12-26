"""Common-library operations for Python."""

import errno
import os
import socket
import stat
import sys
from collections import deque
from threading import Thread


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


def _native_text(data):
    # Validate both editions. Generated Python 2 literals and scalar operations
    # use UTF-8 bytes, while Python 3 uses Unicode strings.
    decoded = data.decode("utf-8")
    return data if sys.version_info[0] == 2 else decoded


def _utf8_bytes(text):
    return text if isinstance(text, bytes) else text.encode("utf-8")


def _line_text(line):
    if line.endswith(b"\r\n"):
        line = line[:-2]
    elif line.endswith(b"\n"):
        line = line[:-1]
    return _native_text(line)


def read_character():
    # Keep CR, LF and NUL distinct. The text wrapper may normalize newlines.
    stream = sys.stdin if sys.version_info[0] == 2 else sys.stdin.buffer
    first = stream.read(1)
    if not first:
        return ""
    lead = ord(first)
    extra = 0 if lead < 128 else 1 if lead < 224 else 2 if lead < 240 else 3
    data = first + stream.read(extra)
    return _native_text(data)


def read_line():
    stream = sys.stdin if sys.version_info[0] == 2 else sys.stdin.buffer
    return _line_text(stream.readline())


def read_file(path):
    with open(path, "rb") as file:
        return _native_text(file.read())


def read_file_lines(path):
    with open(path, "rb") as file:
        return [_line_text(line) for line in file]


def write_file(path, contents):
    with open(path, "wb") as file:
        file.write(_utf8_bytes(contents))


def append_file(path, contents):
    with open(path, "ab") as file:
        file.write(_utf8_bytes(contents))


def is_file(path):
    return os.path.isfile(path)


def is_directory(path):
    return os.path.isdir(path)


def is_symlink(path):
    return os.path.islink(path)


def list_directory(path):
    directory = _utf8_bytes(path) if sys.version_info[0] == 2 else os.fsencode(path)
    return [_native_text(name) for name in sorted(os.listdir(directory))]


def real_path(path):
    if sys.version_info[0] == 2:
        # realpath alone accepts dangling symlinks and missing components.
        path = _utf8_bytes(path)
        os.stat(path)
        return _native_text(os.path.realpath(path))
    # Python 3.5 always resolves strictly and does not accept a strict argument.
    from pathlib import Path
    target = Path(path)
    resolved = target.resolve() if sys.version_info < (3, 6) else target.resolve(strict=True)
    return os.fsencode(str(resolved)).decode("utf-8")


def file_size(path):
    return os.path.getsize(path)


def make_directory(path):
    try:
        os.mkdir(path)
    except OSError as error:
        if error.errno != errno.EEXIST or not is_directory(path):
            raise


def remove_file(path):
    os.unlink(path)


def remove_directory(path):
    os.rmdir(path)


def rename_path(path, destination):
    os.rename(path, destination)


def try_truncate_file(path, size):
    if size < 0:
        return False
    try:
        with open(path, "r+b") as output:
            info = os.fstat(output.fileno())
            if not stat.S_ISREG(info.st_mode) or size >= info.st_size:
                return False
            output.truncate(size)
            return True
    except (IOError, OSError):
        return False


def read_file_bytes(path):
    with open(path, "rb") as file:
        return list(bytearray(file.read()))


def write_file_bytes(path, contents):
    data = bytearray(contents)
    with open(path, "wb") as file:
        file.write(data)


def process_arguments(include_program):
    return sys.argv[:] if include_program else sys.argv[1:]


def thread_start(worker):
    # Keep the result and exception together, including on Python 2 where
    # concurrent.futures is not part of the standard library.
    result = []

    def run():
        try:
            result.append((worker(), None))
        except BaseException as error:
            result.append((None, error))

    thread = Thread(target=run)
    thread.start()
    return thread, result


def thread_join(handle):
    thread, result = handle
    thread.join()
    value, error = result[0]
    if error is not None:
        raise error
    return value


def tcp_listen(host, port):
    addresses = socket.getaddrinfo(host, port, 0, socket.SOCK_STREAM)
    last_error = OSError("No address found for the TCP listener")
    for family, kind, protocol, _, address in addresses:
        listener = None
        try:
            listener = socket.socket(family, kind, protocol)
            listener.bind(address)
            listener.listen(socket.SOMAXCONN)
            return listener
        except OSError as error:
            if listener is not None:
                listener.close()
            last_error = error
    raise last_error


def tcp_local_port(listener):
    return listener.getsockname()[1]


def tcp_connect(host, port):
    return socket.create_connection((host, port))


def tcp_accept(listener):
    stream, _ = listener.accept()
    return stream


def tcp_send(stream, text):
    stream.sendall(text if isinstance(text, bytes) else text.encode("utf-8"))


def tcp_receive(stream, byte_count):
    if byte_count < 0:
        raise ValueError("TCP receive requires a nonnegative byte count")
    data = bytearray()
    while len(data) < byte_count:
        chunk = stream.recv(min(65536, byte_count - len(data)))
        if not chunk:
            raise EOFError("Socket closed before receiving the requested bytes")
        data.extend(chunk)
    decoded = data.decode("utf-8")
    return decoded if sys.version_info[0] >= 3 else decoded.encode("utf-8")


def tcp_close(socket_handle):
    socket_handle.close()
