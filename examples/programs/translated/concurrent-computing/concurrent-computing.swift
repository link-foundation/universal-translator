func count() -> Int {
    return 6 * 7
}

func double() -> Int {
    return 2 * 11
}

func startCount() -> UtThreadHandle {
    return utThreadStart(count)
}

func collect(_ worker: UtThreadHandle) -> Int {
    return utThreadJoin(worker)
}

let first = startCount()
let second = utThreadStart(double)
print(collect(first))
print(utThreadJoin(second))
