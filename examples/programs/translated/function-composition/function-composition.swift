func square(_ value: Int) -> Int {
    return value * value
}

func addOne(_ value: Int) -> Int {
    return value + 1
}

func compose(_ outer: @escaping (Int) -> Int, _ inner: @escaping (Int) -> Int) -> (Int) -> Int {
    return { (value: Int) -> Int in
        return outer(inner(value))
    }
}

let squareAfterAdd = compose(square, addOne)
let addAfterSquare = compose(addOne, square)
print(squareAfterAdd(4))
print(addAfterSquare(4))
print(compose(squareAfterAdd, addAfterSquare)(2))
