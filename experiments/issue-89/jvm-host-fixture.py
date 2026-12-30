"""Write a minimal ordinary JVM class with no Jasmin type hints."""
from pathlib import Path
from struct import pack

pool = []
code = bytearray()


def add(tag, data):
    pool.append(bytes([tag]) + data)
    return len(pool)


def utf8(value):
    return add(1, pack(">H", len(value)) + value.encode("ascii"))


def class_ref(value):
    return add(7, pack(">H", utf8(value)))


owner = class_ref("JvmHostFiles")
parent = class_ref("java/lang/Object")
host = class_ref("MachineHostIO")
main = utf8("main")
signature = utf8("([Ljava/lang/String;)V")
attribute = utf8("Code")


def invoke(name, descriptor):
    entry = add(12, pack(">HH", utf8(name), utf8(descriptor)))
    code.extend(pack(">BH", 0xb8, add(10, pack(">HH", host, entry))))


def text(value):
    code.extend([0x12, add(8, pack(">H", utf8(value)))])
    invoke("text_value", "(Ljava/lang/String;)J")


def print_text():
    invoke("print_text_value", "(J)V")


def print_number():
    stream = class_ref("java/lang/System")
    field = add(12, pack(">HH", utf8("out"), utf8("Ljava/io/PrintStream;")))
    code.extend(pack(">BH", 0xb2, add(9, pack(">HH", stream, field))))
    code.extend([0x5b, 0x57])  # dup_x2, pop
    stream = class_ref("java/io/PrintStream")
    method = add(12, pack(">HH", utf8("println"), utf8("(J)V")))
    code.extend(pack(">BH", 0xb6, add(10, pack(">HH", stream, method))))


text("d")
invoke("make_directory", "(J)J")
code.append(0x58)  # pop2
for name, content in [("write_file", "a"), ("append_file", "b")]:
    text("d/f")
    text(content)
    invoke(name, "(JJ)J")
    print_number()

text("d/f")
invoke("read_file", "(J)J")
print_text()
for name in ["is_file", "is_symlink", "file_size", "is_directory", "real_path"]:
    text("d" if name == "is_directory" else "d/f")
    invoke(name, "(J)J")
    print_text() if name == "real_path" else print_number()

text("d/f")
code.append(0x0a)  # lconst_1
invoke("try_truncate_file", "(JJ)J")
print_number()
text("d")
invoke("list_directory", "(J)[J")
code.extend([0x4c, 0x2b, 0x03, 0x2f])  # astore_1, aload_1, iconst_0, laload
print_text()
text("d/f")
text("d/g")
invoke("rename_path", "(JJ)J")
code.append(0x58)
for name, path in [("remove_file", "d/g"), ("remove_directory", "d")]:
    text(path)
    invoke(name, "(J)J")
    code.append(0x58)
code.append(0x09)
invoke("write_byte", "(J)J")
print_number()
code.append(0xb1)
body = pack(">HHI", 4, 2, len(code)) + code + bytes(4)
fixture = (pack(">IIH", 0xcafebabe, 52, len(pool) + 1) + b"".join(pool)
           + pack(">6H", 0x21, owner, parent, 0, 0, 1)
           + pack(">5HI", 9, main, signature, 1, attribute, len(body))
           + body + bytes(2))
Path("examples/programs/binary/JvmHostFiles.class").write_bytes(fixture)
