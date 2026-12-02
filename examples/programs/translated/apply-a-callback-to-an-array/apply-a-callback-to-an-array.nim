proc applyToEach(callback: (proc (arg0: int): int {.closure.})) =
    let values = @[1, 2, 3]
    for value in values:
        echo callback(value)

applyToEach((proc (value: int): int {.closure.} =
    return value * 3
))
