void applyToEach(groovy.lang.Closure callback) {
    List<Long> values = [1, 2, 3]
    for (value in values) {
        println(callback.call(value))
    }
}

applyToEach({ value ->
    return value * 3
})
