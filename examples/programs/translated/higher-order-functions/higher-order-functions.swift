func double(_ value: Int) -> Int {
    return value * 2
}

func applyTwice(_ callback: @escaping (Int) -> Int, _ value: Int) -> Int {
    return callback(callback(value))
}

let operation = double
print(applyTwice(operation, 7))
print(applyTwice({ (value: Int) -> Int in
    return value + 3
}, 7))
