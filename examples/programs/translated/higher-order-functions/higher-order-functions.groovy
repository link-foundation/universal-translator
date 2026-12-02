long double_(long value) {
    return value * 2
}

long applyTwice(groovy.lang.Closure callback, long value) {
    return callback.call(callback.call(value))
}

groovy.lang.Closure operation = this.&double_
println(applyTwice(operation, 7))
println(applyTwice({ value ->
    return value + 3
}, 7))
