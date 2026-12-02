proc makeAdder(offset: int): (proc (arg0: int): int {.closure.}) =
    let scale = 2
    let add: (proc (arg0: int): int {.closure.}) = (proc (value: int): int {.closure.} =
        return value + offset * scale
    )
    return add

let addSix: (proc (arg0: int): int {.closure.}) = makeAdder(3)
let addTen: (proc (arg0: int): int {.closure.}) = makeAdder(5)
echo addSix(10)
echo addTen(10)
echo addSix(20)
