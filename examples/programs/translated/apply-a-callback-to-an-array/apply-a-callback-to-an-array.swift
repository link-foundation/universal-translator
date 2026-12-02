func applyToEach(_ callback: @escaping (Int) -> Int) {
    let values = [1, 2, 3]
    for value in values {
        print(callback(value))
    }
}

applyToEach({ (value: Int) -> Int in
    return value * 3
})
