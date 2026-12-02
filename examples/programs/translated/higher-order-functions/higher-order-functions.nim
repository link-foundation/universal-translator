proc double(value: int): int =
    return value * 2

proc applyTwice(callback: (proc (arg0: int): int {.closure.}), value: int): int =
    return callback(callback(value))

let operation: (proc (arg0: int): int {.closure.}) = double
echo applyTwice(operation, 7)
echo applyTwice((proc (value: int): int {.closure.} =
    return value + 3
), 7)
