proc square(value: int): int =
    return value * value

proc addOne(value: int): int =
    return value + 1

proc compose(outer: (proc (arg0: int): int {.closure.}), inner: (proc (arg0: int): int {.closure.})): (proc (arg0: int): int {.closure.}) =
    return (proc (value: int): int {.closure.} =
        return outer(inner(value))
    )

let squareAfterAdd: (proc (arg0: int): int {.closure.}) = compose(square, addOne)
let addAfterSquare: (proc (arg0: int): int {.closure.}) = compose(addOne, square)
echo squareAfterAdd(4)
echo addAfterSquare(4)
echo compose(squareAfterAdd, addAfterSquare)(2)
