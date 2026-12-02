func makeAdder(_ offset: Int) -> (Int) -> Int {
    let scale = 2
    let add = { (value: Int) -> Int in
        return value + offset * scale
    }
    return add
}

let addSix = makeAdder(3)
let addTen = makeAdder(5)
print(addSix(10))
print(addTen(10))
print(addSix(20))
