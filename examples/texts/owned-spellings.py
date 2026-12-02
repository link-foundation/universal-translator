# The spellings of an owned text, read as the texts they hold.
def join(first, second):
    joined = ""
    joined = f"{joined}{first}"
    joined = f"{joined}-{second}"
    return joined

name = "Fox"
copy = name
line = f"{name}{copy}"
line = f"{line}{name}"
print(join(line, copy))
