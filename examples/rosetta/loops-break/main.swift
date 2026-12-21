// Universal Translator bounded random operation: ut_random_below2
func ut_random_below2(_ limit: Int) -> Int {
    #if UT_RANDOM_REPLAY
    return utHostRandomBelow(limit)
    #else
    return Swift.Int.random(in: 0..<limit)
    #endif
}

while true {
    let candidate = ut_random_below2(20)
    print(candidate)
    if candidate == 10 {
        break
    }
    print(ut_random_below2(20))
}
